import type { QuizInstanceAnswer } from '../entities/quiz-instance-answer.entity.js';
import type { QuizInstanceQuestion } from '../entities/quiz-instance-question.entity.js';
import type { QuizInstance } from '../entities/quiz-instance.entity.js';
import type { QuestionType } from '../enums/question-type.enum.js';
import type { QuizInstanceStatus } from '../enums/quiz-instance-status.enum.js';
import type { QuizInstanceType } from '../enums/quiz-instance-type.enum.js';

export interface QuizSessionOptionView {
  readonly id: string;
  readonly text: string;
}

/**
 * Một câu của phiên. Các trường `correctOptionId`, `selectedOptionId`, `isCorrect`, `explanation` chỉ có sau khi câu
 * đó được trả lời (hoặc bài đã kết thúc), để sinh viên không thấy được đáp án của câu chưa làm qua API.
 */
export interface QuizSessionQuestionView {
  readonly id: string;
  readonly type: QuestionType;
  readonly difficulty: number;
  readonly stem: string;
  readonly codeSnippet: string | null;
  readonly codeLanguage: string | null;
  readonly options: readonly QuizSessionOptionView[];
  readonly correctOptionId: string | null;
  readonly selectedOptionId: string | null;
  readonly isCorrect: boolean | null;
  readonly explanation: string | null;
}

export class QuizSessionView {
  constructor(
    readonly id: string,
    readonly title: string,
    readonly type: QuizInstanceType,
    readonly status: QuizInstanceStatus,
    readonly numQuestions: number,
    /** Số câu đã trả lời (kể cả khi chưa nộp). */
    readonly answeredCount: number,
    readonly correctCount: number,
    readonly score: number | null,
    readonly createdAt: Date,
    readonly endedAt: Date | null,
    readonly questions: readonly QuizSessionQuestionView[],
  ) {}

  /**
   * `quiz` cần nạp sẵn knowledgeComponent; `items` cần nạp question.options; `answers` là các câu đã trả lời.
   * Đáp án và giải thích của một câu chỉ lộ khi câu đó đã được trả lời hoặc bài đã kết thúc.
   */
  static from(
    quiz: QuizInstance,
    items: readonly QuizInstanceQuestion[],
    answers: readonly QuizInstanceAnswer[],
    closed: boolean,
  ): QuizSessionView {
    const answerByQuestion = new Map(answers.map((a) => [a.questionId, a]));
    const questions = [...items]
      .filter((item) => item.question)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((item) => QuizSessionView.questionFrom(item, answerByQuestion.get(item.id), closed));
    return new QuizSessionView(
      quiz.id,
      quiz.knowledgeComponent ? `Ôn tập: ${quiz.knowledgeComponent.name}` : 'Ôn tập tổng hợp',
      quiz.type,
      quiz.status,
      questions.length,
      questions.filter((q) => q.selectedOptionId !== null).length,
      questions.filter((q) => q.isCorrect === true).length,
      quiz.score,
      quiz.createdAt,
      quiz.endedAt,
      questions,
    );
  }

  /** `item.question` phải đã nạp cùng đáp án. */
  static questionFrom(
    item: QuizInstanceQuestion,
    answer: QuizInstanceAnswer | undefined,
    closed: boolean,
  ): QuizSessionQuestionView {
    const question = item.question!;
    const reveal = closed || answer !== undefined;
    const optionById = new Map(question.options.map((o) => [o.id, o]));
    const options = item.optionOrder.flatMap((id) => {
      const option = optionById.get(id);
      return option ? [{ id: option.id, text: option.optionText }] : [];
    });
    return {
      id: item.id,
      type: question.questionType,
      difficulty: question.difficulty,
      stem: question.stem,
      codeSnippet: question.codeSnippet,
      codeLanguage: question.codeLanguage,
      options,
      correctOptionId: reveal ? (question.options.find((o) => o.isCorrect)?.id ?? null) : null,
      selectedOptionId: reveal ? (answer?.selectedOptionId ?? null) : null,
      isCorrect: reveal ? (answer?.isCorrect ?? false) : null,
      explanation: reveal ? question.explanation : null,
    };
  }
}

export interface QuizSessionSummaryView {
  readonly id: string;
  readonly status: QuizInstanceStatus;
  readonly numQuestions: number | null;
  readonly score: number | null;
  readonly createdAt: Date;
  readonly endedAt: Date | null;
}

/** Thông tin cho khung "Ôn tập" ở trang tài liệu: có mở được không và các lần làm gần đây. */
export interface PracticeInfoView {
  readonly availableQuestions: number;
  readonly minQuestions: number;
  readonly maxQuestions: number;
  readonly defaultQuestions: number;
  readonly recentSessions: readonly QuizSessionSummaryView[];
}
