import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository, type EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { DocumentFacade } from '../../document/facades/document.facade.js';
import { MasteryFacade } from '../../mastery/facades/mastery.facade.js';
import {
  DEFAULT_PRACTICE_QUESTIONS,
  MAX_PRACTICE_QUESTIONS,
  MIN_PRACTICE_QUESTIONS,
  RECENT_SESSIONS_LIMIT,
} from '../constants/quiz-session.constant.js';
import type { AnswerQuestionDto, StartQuizSessionDto, StartReviewSessionDto } from '../dto/quiz-session.dto.js';
import { QuizInstanceAnswer } from '../entities/quiz-instance-answer.entity.js';
import { QuizInstanceQuestion } from '../entities/quiz-instance-question.entity.js';
import { QuizInstance } from '../entities/quiz-instance.entity.js';
import { Question } from '../entities/question.entity.js';
import { QuestionStatus } from '../enums/question-status.enum.js';
import { QuizInstanceStatus } from '../enums/quiz-instance-status.enum.js';
import { QuizInstanceType } from '../enums/quiz-instance-type.enum.js';
import { shuffle } from '../utils/question-draft.util.js';
import {
  difficultyRankOf,
  selectPracticeQuestions,
  type CandidateQuestion,
  type PriorOutcome,
} from '../utils/question-selection.util.js';
import { scoreOutOfScale } from '../utils/quiz-session.util.js';
import { QuizFeedbackService } from './quiz-feedback.service.js';
import { QuizSessionView, type PracticeInfoView, type QuizSessionQuestionView } from '../types/quiz-session-views.type.js';

const OPEN_STATUSES = [QuizInstanceStatus.CREATED, QuizInstanceStatus.IN_PROGRESS];
const UNIQUE_VIOLATION = '23505';

interface SessionKind {
  readonly type: QuizInstanceType;
  readonly kcId: string | null;
}

/**
 * Practice quiz service backed by approved question bank items (no runtime Gemini calls).
 */
@Injectable()
export class QuizSessionService {
  constructor(
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(QuizInstance) private readonly quizzes: Repository<QuizInstance>,
    private readonly documents: DocumentFacade,
    private readonly mastery: MasteryFacade,
    private readonly feedback: QuizFeedbackService,
  ) {}

  async getPracticeInfo(classId: string, documentId: string, user: AuthenticatedUser): Promise<PracticeInfoView> {
    const target = await this.documents.getPracticeTarget(classId, documentId, user);
    const [availableQuestions, sessions] = await Promise.all([
      this.approvedQuestionsOf(target.documentId).getCount(),
      this.quizzes.find({
        where: { studentId: user.id, kcId: target.kcId, type: QuizInstanceType.PRACTICE_TOPIC },
        order: { createdAt: 'DESC' },
        take: RECENT_SESSIONS_LIMIT,
      }),
    ]);
    return {
      availableQuestions,
      minQuestions: MIN_PRACTICE_QUESTIONS,
      maxQuestions: MAX_PRACTICE_QUESTIONS,
      defaultQuestions: DEFAULT_PRACTICE_QUESTIONS,
      recentSessions: sessions.map((s) => ({
        id: s.id,
        status: s.status,
        numQuestions: s.numQuestions,
        score: s.score,
        createdAt: s.createdAt,
        endedAt: s.endedAt,
      })),
    };
  }

  /** Single-document practice prioritizing unseen/incorrect items matched to mastery level. */
  async start(dto: StartQuizSessionDto, user: AuthenticatedUser): Promise<QuizSessionView> {
    const target = await this.documents.getPracticeTarget(dto.classId, dto.documentId, user);
    return this.startSession(user, { type: QuizInstanceType.PRACTICE_TOPIC, kcId: target.kcId }, [target.documentId], dto.numQuestions);
  }

  /** Multi-topic class review weighting weak and low-confidence topics higher. */
  async startReview(dto: StartReviewSessionDto, user: AuthenticatedUser): Promise<QuizSessionView> {
    const targets = await this.documents.getClassPracticeTargets(dto.classId, user);
    return this.startSession(
      user,
      { type: QuizInstanceType.PRACTICE_COURSE, kcId: null },
      targets.map((t) => t.documentId),
      dto.numQuestions,
    );
  }

  private async startSession(
    user: AuthenticatedUser,
    kind: SessionKind,
    documentIds: readonly string[],
    requested: number | undefined,
  ): Promise<QuizSessionView> {
    const pool = await this.candidatesOf(documentIds);
    if (pool.length < MIN_PRACTICE_QUESTIONS) {
      throw new BadRequestException(
        `Cần ít nhất ${MIN_PRACTICE_QUESTIONS} câu hỏi đã duyệt để ôn tập (hiện có ${pool.length})`,
      );
    }
    const [history, profiles] = await Promise.all([
      this.priorOutcomes(user.id, pool.map((q) => q.id)),
      this.mastery.getTopicProfiles(user.id, [...new Set(pool.map((q) => q.kcId))]),
    ]);
    const picked = selectPracticeQuestions({
      candidates: pool,
      history,
      profiles,
      count: requested ?? DEFAULT_PRACTICE_QUESTIONS,
    });
    const bank = await this.questions.find({ where: { id: In(picked) }, relations: { options: true } });
    const byId = new Map(bank.map((q) => [q.id, q]));

    const quizId = await this.quizzes.manager.transaction(async (manager) => {
      const quiz = await manager.save(
        manager.create(QuizInstance, {
          studentId: user.id,
          type: kind.type,
          kcId: kind.kcId,
          numQuestions: picked.length,
          status: QuizInstanceStatus.IN_PROGRESS,
        }),
      );
      await manager.save(
        picked.flatMap((questionId, index) => {
          const question = byId.get(questionId);
          if (!question) return [];
          // Shuffle options per session to avoid positional memorization.
          const optionOrder = shuffle(question.options.map((o) => o.id));
          return [manager.create(QuizInstanceQuestion, { quizInstanceId: quiz.id, questionId, optionOrder, orderIndex: index })];
        }),
      );
      return quiz.id;
    });
    return this.findOne(quizId, user);
  }

  async findOne(quizId: string, user: AuthenticatedUser): Promise<QuizSessionView> {
    const { quiz, items } = await this.load(this.quizzes.manager, quizId, user);
    const answers = await this.loadAnswers(this.quizzes.manager, items, user);
    return QuizSessionView.from(quiz, items, answers, !OPEN_STATUSES.includes(quiz.status));
  }

  /**
   * Immediate-feedback practice: grades each answer once and updates BKT mastery.
   * Unanswered questions at finish do not update mastery.
   */
  async answer(quizId: string, dto: AnswerQuestionDto, user: AuthenticatedUser): Promise<QuizSessionQuestionView> {
    const { quiz, item } = await this.loadForAnswer(quizId, dto.questionId, user);
    if (!OPEN_STATUSES.includes(quiz.status)) throw new ConflictException('Bài làm này đã kết thúc');
    if (!item?.question) throw new BadRequestException('Câu hỏi không thuộc bài làm này');
    const chosen = item.question.options.find((o) => o.id === dto.optionId);
    if (!chosen) throw new BadRequestException('Đáp án không thuộc câu hỏi');
    try {
      // Save answer and update mastery in one transaction to prevent drift.
      const saved = await this.quizzes.manager.transaction(async (manager) => {
        const answer = await manager.save(
          manager.create(QuizInstanceAnswer, {
            questionId: item.id,
            studentId: user.id,
            selectedOptionId: chosen.id,
            isCorrect: chosen.isCorrect,
          }),
        );
        await this.mastery.recordAnswer(manager, {
          studentId: user.id,
          kcId: item.question!.kcId,
          answerId: answer.id,
          isCorrect: chosen.isCorrect,
        });
        return answer;
      });
      return QuizSessionView.questionFrom(item, saved, false);
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new ConflictException('Câu hỏi này đã được trả lời');
      }
      throw error;
    }
  }

  /** Finalizes session, scores unanswered items as wrong, and returns full answers. */
  async finish(quizId: string, user: AuthenticatedUser): Promise<QuizSessionView> {
    await this.quizzes.manager.transaction(async (manager) => {
      const { quiz, items } = await this.load(manager, quizId, user);
      if (!OPEN_STATUSES.includes(quiz.status)) throw new ConflictException('Bài làm này đã kết thúc');
      // Transition status first so concurrent finish calls are idempotent.
      const claimed = await manager.update(
        QuizInstance,
        { id: quiz.id, status: In(OPEN_STATUSES) },
        { status: QuizInstanceStatus.EVALUATED, endedAt: new Date() },
      );
      if (claimed.affected !== 1) throw new ConflictException('Bài làm này đã kết thúc');

      const answers = await this.loadAnswers(manager, items, user);
      const answered = new Set(answers.map((a) => a.questionId));
      const skipped = items
        .filter((item) => item.question && !answered.has(item.id))
        .map((item) =>
          manager.create(QuizInstanceAnswer, { questionId: item.id, studentId: user.id, selectedOptionId: null, isCorrect: false }),
        );
      await manager.save(skipped);
      const total = items.filter((item) => item.question).length;
      const correct = answers.filter((a) => a.isCorrect).length;
      await manager.update(QuizInstance, { id: quiz.id }, { score: scoreOutOfScale(correct, total) });
    });
    // Trigger AI feedback in the background so results return immediately.
    void this.feedback.generateAfterFinish(quizId, user.id);
    return this.findOne(quizId, user);
  }

  private async candidatesOf(documentIds: readonly string[]): Promise<CandidateQuestion[]> {
    if (documentIds.length === 0) return [];
    const rows = await this.questions
      .createQueryBuilder('q')
      .innerJoin('q.sourceSegment', 'segment')
      .select(['q.id', 'q.kcId', 'q.difficulty'])
      .where('q.status = :status', { status: QuestionStatus.APPROVED })
      .andWhere('segment.documentId IN (:...documentIds)', { documentIds: [...documentIds] })
      .getMany();
    return rows.map((q) => ({ id: q.id, kcId: q.kcId, difficulty: difficultyRankOf(q.difficulty) }));
  }

  /**
   * Latest answer per bank question (skipped items are excluded).
   */
  private async priorOutcomes(studentId: string, questionIds: readonly string[]): Promise<Map<string, PriorOutcome>> {
    if (questionIds.length === 0) return new Map();
    const rows = await this.quizzes.manager.query<{ questionId: string; isCorrect: boolean }[]>(
      `SELECT DISTINCT ON (qi.question_id) qi.question_id AS "questionId", a.is_correct AS "isCorrect"
         FROM quiz_instance_answers a
         JOIN quiz_instance_questions qi ON qi.id = a.question_id
        WHERE a.student_id = $1 AND a.selected_option_id IS NOT NULL AND qi.question_id = ANY($2::uuid[])
        ORDER BY qi.question_id, a.answered_at DESC`,
      [studentId, [...questionIds]],
    );
    return new Map(rows.map((r) => [r.questionId, r.isCorrect ? 'correct' : 'wrong']));
  }

  private approvedQuestionsOf(documentId: string) {
    return this.questions
      .createQueryBuilder('q')
      .innerJoin('q.sourceSegment', 'segment')
      .where('q.status = :status', { status: QuestionStatus.APPROVED })
      .andWhere('segment.documentId = :documentId', { documentId });
  }

  /** Loads only the single question being graded; non-owners get 404. */
  private async loadForAnswer(quizId: string, itemId: string, user: AuthenticatedUser) {
    const manager = this.quizzes.manager;
    const [quiz, item] = await Promise.all([
      manager.findOne(QuizInstance, {
        where: { id: quizId, studentId: user.id },
        select: { id: true, status: true },
      }),
      manager.findOne(QuizInstanceQuestion, {
        where: { id: itemId, quizInstanceId: quizId },
        relations: { question: { options: true } },
      }),
    ]);
    if (!quiz) throw new NotFoundException('Quiz not found');
    return { quiz, item };
  }

  /** Restricts access to the session owner (returns 404 otherwise). */
  private async load(manager: EntityManager, quizId: string, user: AuthenticatedUser) {
    const quiz = await manager.findOne(QuizInstance, {
      where: { id: quizId, studentId: user.id },
      relations: { knowledgeComponent: true },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');
    const items = await manager.find(QuizInstanceQuestion, {
      where: { quizInstanceId: quiz.id },
      relations: { question: { options: true } },
      order: { orderIndex: 'ASC' },
    });
    return { quiz, items };
  }

  private loadAnswers(manager: EntityManager, items: readonly QuizInstanceQuestion[], user: AuthenticatedUser) {
    if (items.length === 0) return Promise.resolve([]);
    return manager.find(QuizInstanceAnswer, {
      where: { questionId: In(items.map((i) => i.id)), studentId: user.id },
    });
  }
}
