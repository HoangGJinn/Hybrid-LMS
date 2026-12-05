import type { StudentAiFeedback } from '../entities/student-ai-feedback.entity.js';

/** Một điểm yếu cụ thể trong chương, kèm đoạn/trang tài liệu cần đọc lại. */
export interface FeedbackWeakPoint {
  readonly label: string;
  readonly detail: string;
  readonly segmentIds: string[];
  /** Số trang (đã sắp xếp, không trùng) của các đoạn nguồn; rỗng khi tài liệu không có thông tin trang. */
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

/** Nhận xét sau quiz của một topic, dùng cho giao diện và làm căn cứ sinh lộ trình. */
export interface KcFeedbackView {
  readonly id: string;
  readonly quizInstanceId: string;
  readonly kcId: string;
  readonly summary: string | null;
  readonly strengths: string[];
  readonly weakPoints: FeedbackWeakPoint[];
  readonly suggestions: string[];
  readonly performanceLevel: string | null;
  /** Số câu (đã trả lời) mà nhận xét này dựa trên. */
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
