import type { KcFeedbackView } from '../../mastery/types/feedback.type.js';

/**
 * READY: feedback available.
 * GENERATING: in progress; poll again shortly.
 * INSUFFICIENT: not enough new answers yet.
 */
export type QuizFeedbackStatus = 'READY' | 'GENERATING' | 'INSUFFICIENT';

export interface QuizFeedbackResult {
  readonly status: QuizFeedbackStatus;
  readonly minAnswers: number;
  readonly answeredCount: number;
  readonly feedbacks: KcFeedbackView[];
}
