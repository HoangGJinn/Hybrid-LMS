/** Body of POST /api/quiz-sessions/review: a mixed review of every topic of one class. */
export interface StartReviewRequest {
  classId: string;
  /** Omit for the default (10). The server accepts 5 to 30. */
  numQuestions?: number;
}