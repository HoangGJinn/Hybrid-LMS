import type { StudentAiFeedback } from '../entities/student-ai-feedback.entity.js';

export interface FeedbackWeakPoint {
  readonly label: string;
  readonly detail: string;
  readonly segmentIds: string[];
  readonly pages: number[];
}

export interface SaveFeedbackInput {
  readonly studentId: string;
  readonly quizInstanceId: string;
  readonly kcId: string;
  readonly summary: string;
  readonly strengths: readonly string[];
  readonly weakPoints: readonly FeedbackWeakPoint[];
  readonly suggestions: readonly string[];
  readonly performanceLevel: string;
  readonly answeredCount: number;
  readonly correctCount: number;
}

export interface KcFeedbackView {
  readonly id: string;
  readonly quizInstanceId: string;
  readonly kcId: string;
  readonly summary: string | null;
  readonly strengths: string[];
  readonly weakPoints: FeedbackWeakPoint[];
  readonly suggestions: string[];
  readonly performanceLevel: string | null;
  readonly answeredCount: number;
  readonly correctCount: number;
  readonly segmentIds: string[];
  readonly createdAt: Date;
}

const splitLines = (text: string | null): string[] =>
  (text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

export const toKcFeedbackView = (row: StudentAiFeedback): KcFeedbackView => ({
  id: row.id,
  quizInstanceId: row.quizInstanceId,
  kcId: row.kcId,
  summary: row.summary,
  strengths: splitLines(row.strengths),
  weakPoints: row.weakPoints ?? [],
  suggestions: row.suggestions ?? [],
  performanceLevel: row.performanceLevel,
  answeredCount: row.answeredCount,
  correctCount: row.correctCount,
  segmentIds: row.recommendedSegmentIds ?? [],
  createdAt: row.createdAt,
});
