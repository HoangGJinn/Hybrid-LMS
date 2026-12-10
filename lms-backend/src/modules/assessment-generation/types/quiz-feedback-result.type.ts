import type { KcFeedbackView } from '../../mastery/types/feedback.type.js';

/**
 * READY: đã có nhận xét của Gemini cho phiên này.
 * GENERATING: đã đủ số câu, Gemini đang xử lý nên giao diện cần hỏi lại sau vài giây.
 * INSUFFICIENT: chưa đủ số câu mới để nhận xét, giao diện nhắc sinh viên làm thêm.
 */
export type QuizFeedbackStatus = 'READY' | 'GENERATING' | 'INSUFFICIENT';

export interface QuizFeedbackResult {
  readonly status: QuizFeedbackStatus;
  /** Số câu đã trả lời tối thiểu (tính từ lần nhận xét trước) để được nhận xét. */
  readonly minAnswers: number;
  /** Số câu mới đã trả lời của topic gần đủ nhất; dùng để hiện tiến độ "x/minAnswers". */
  readonly answeredCount: number;
  readonly feedbacks: KcFeedbackView[];
}
