import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { GeminiQueueService } from '../../../shared/gemini/gemini-queue.service.js';
import { MasteryFacade } from '../../mastery/facades/mastery.facade.js';
import { FEEDBACK_MAX_TOPICS_PER_FINISH, resolveFeedbackMinAnswers } from '../constants/quiz-feedback.constant.js';
import { QuizInstance } from '../entities/quiz-instance.entity.js';
import {
  buildEvidenceGroups,
  computeTrend,
  resolveWeakPoints,
  type AnsweredRow,
} from '../utils/feedback-evidence.util.js';
import { buildFeedbackPrompt } from '../utils/feedback-prompt.util.js';
import type { QuizFeedbackResult } from '../types/quiz-feedback-result.type.js';

interface AnsweredRowRecord extends AnsweredRow {
  readonly kcName: string;
}

interface FeedbackCandidate {
  readonly kcId: string;
  readonly rows: readonly AnsweredRowRecord[];
  readonly wrongCount: number;
}

const EPOCH = new Date(0);

/**
 * Post-quiz feedback. Metrics and wrong-answer grouping run locally; Gemini only
 * names weak points and writes recommendations once a topic has enough new answers.
 * Structured output is persisted to combine with BKT when generating roadmaps.
 */
@Injectable()
export class QuizFeedbackService {
  private readonly logger = new Logger(QuizFeedbackService.name);
  private readonly inFlight = new Set<string>();

  constructor(
    @InjectRepository(QuizInstance) private readonly quizzes: Repository<QuizInstance>,
    private readonly mastery: MasteryFacade,
    @Optional() private readonly geminiQueue?: GeminiQueueService,
  ) {}

  /**
   * Feedback status for a session: READY, GENERATING, or INSUFFICIENT.
   */
  async getForQuiz(quizId: string, user: AuthenticatedUser): Promise<QuizFeedbackResult> {
    const quiz = await this.quizzes.findOne({ where: { id: quizId, studentId: user.id }, select: { id: true } });
    if (!quiz) throw new NotFoundException('Quiz not found');
    const minAnswers = resolveFeedbackMinAnswers();
    const feedbacks = await this.mastery.getFeedbackOfQuiz(user.id, quizId);
    if (feedbacks.length > 0) {
      const answeredCount = Math.max(...feedbacks.map((feedback) => feedback.answeredCount));
      return { status: 'READY', minAnswers, answeredCount, feedbacks };
    }
    const counts = await this.countNewAnswers(quizId, user.id);
    const answeredCount = Math.max(0, ...counts.values());
    const status = answeredCount >= minAnswers ? 'GENERATING' : 'INSUFFICIENT';
    return { status, minAnswers, answeredCount, feedbacks: [] };
  }

  /**
   * Triggered asynchronously after quiz finish; never throws so Gemini failures
   * do not block quiz submission.
   */
  async generateAfterFinish(quizId: string, studentId: string): Promise<void> {
    if (!this.geminiQueue) return;
    try {
      const candidates = await this.pickCandidates(quizId, studentId);
      for (const candidate of candidates) {
        await this.generateForTopic(quizId, studentId, candidate);
      }
    } catch (error) {
      this.logger.warn(`Không sinh được nhận xét cho phiên ${quizId}: ${(error as Error).message}`);
    }
  }

  /** Topics with enough new answers, prioritized by most mistakes first. */
  private async pickCandidates(quizId: string, studentId: string): Promise<FeedbackCandidate[]> {
    const kcIds = await this.kcIdsOfQuiz(quizId);
    if (kcIds.length === 0) return [];
    const checkpoints = await this.mastery.getFeedbackCheckpoints(studentId, kcIds);
    const minAnswers = resolveFeedbackMinAnswers();
    const candidates: FeedbackCandidate[] = [];
    for (const kcId of kcIds) {
      const rows = await this.loadAnsweredRows(studentId, kcId, checkpoints.get(kcId) ?? EPOCH);
      const wrongCount = rows.filter((row) => !row.isCorrect).length;
      if (rows.length >= minAnswers) candidates.push({ kcId, rows, wrongCount });
    }
    candidates.sort((a, b) => b.wrongCount - a.wrongCount);
    return candidates.slice(0, FEEDBACK_MAX_TOPICS_PER_FINISH);
  }

  private async generateForTopic(quizId: string, studentId: string, candidate: FeedbackCandidate): Promise<void> {
    const key = `${studentId}:${candidate.kcId}`;
    if (this.inFlight.has(key)) return;
    this.inFlight.add(key);
    try {
      const { kcId, rows } = candidate;
      const groups = buildEvidenceGroups(rows);
      const [masteryByKc, previous] = await Promise.all([
        this.mastery.getMasteryByKc(studentId, [kcId]),
        this.mastery.getLatestFeedbackByKc(studentId, [kcId]),
      ]);
      const point = masteryByKc.get(kcId);
      const correctCount = rows.filter((row) => row.isCorrect).length;
      const generated = await this.geminiQueue!.run(
        'feedback',
        buildFeedbackPrompt({
          topicName: rows[0].kcName,
          pMastery: point?.pMastery ?? null,
          level: point?.level ?? null,
          answeredCount: rows.length,
          correctCount,
          trend: computeTrend(rows),
          groups,
          previousWeakPoints: previous.get(kcId)?.weakPoints.map((weakPoint) => weakPoint.label) ?? [],
        }),
      );
      await this.mastery.saveFeedback({
        studentId,
        quizInstanceId: quizId,
        kcId,
        summary: generated.overallComment.trim(),
        strengths: generated.strengths.map((text) => text.trim()).filter((text) => text.length > 0),
        weakPoints: resolveWeakPoints(generated.weaknesses, groups),
        suggestions: generated.suggestions.map((text) => text.trim()).filter((text) => text.length > 0),
        performanceLevel: generated.performanceLevel,
        answeredCount: rows.length,
        correctCount,
      });
    } catch (error) {
      this.logger.warn(`Nhận xét topic ${candidate.kcId} thất bại: ${(error as Error).message}`);
    } finally {
      this.inFlight.delete(key);
    }
  }

  private async countNewAnswers(quizId: string, studentId: string): Promise<Map<string, number>> {
    const kcIds = await this.kcIdsOfQuiz(quizId);
    if (kcIds.length === 0) return new Map();
    const checkpoints = await this.mastery.getFeedbackCheckpoints(studentId, kcIds);
    const entries = await Promise.all(
      kcIds.map(async (kcId): Promise<[string, number]> => {
        const [row] = await this.quizzes.manager.query<{ total: string }[]>(
          `SELECT COUNT(*) AS "total"
             FROM quiz_instance_answers a
             JOIN quiz_instance_questions qi ON qi.id = a.question_id
             JOIN questions q ON q.id = qi.question_id
            WHERE a.student_id = $1 AND q.kc_id = $2 AND a.selected_option_id IS NOT NULL AND a.answered_at > $3`,
          [studentId, kcId, checkpoints.get(kcId) ?? EPOCH],
        );
        return [kcId, Number(row?.total ?? 0)];
      }),
    );
    return new Map(entries);
  }

  private async kcIdsOfQuiz(quizId: string): Promise<string[]> {
    const rows = await this.quizzes.manager.query<{ kcId: string }[]>(
      `SELECT DISTINCT q.kc_id AS "kcId"
         FROM quiz_instance_questions qi
         JOIN questions q ON q.id = qi.question_id
        WHERE qi.quiz_instance_id = $1`,
      [quizId],
    );
    return rows.map((row) => row.kcId);
  }

  /** Answered questions for a topic since `since` (oldest first), excluding skipped items. */
  private loadAnsweredRows(studentId: string, kcId: string, since: Date): Promise<AnsweredRowRecord[]> {
    return this.quizzes.manager.query<AnsweredRowRecord[]>(
      `SELECT q.id AS "questionId", q.stem AS "stem", a.is_correct AS "isCorrect", q.explanation AS "explanation",
              kc.name AS "kcName", chosen.option_text AS "chosenText", correct.option_text AS "correctText",
              seg.id AS "segmentId", seg.heading AS "heading", seg.page_from AS "pageFrom", seg.page_to AS "pageTo"
         FROM quiz_instance_answers a
         JOIN quiz_instance_questions qi ON qi.id = a.question_id
         JOIN questions q ON q.id = qi.question_id
         JOIN knowledge_components kc ON kc.id = q.kc_id
         LEFT JOIN question_options chosen ON chosen.id = a.selected_option_id
         LEFT JOIN question_options correct ON correct.question_id = q.id AND correct.is_correct = true
         LEFT JOIN document_text_segments seg ON seg.id = q.source_segment_id
        WHERE a.student_id = $1 AND q.kc_id = $2 AND a.selected_option_id IS NOT NULL AND a.answered_at > $3
        ORDER BY a.answered_at ASC`,
      [studentId, kcId, since],
    );
  }
}
