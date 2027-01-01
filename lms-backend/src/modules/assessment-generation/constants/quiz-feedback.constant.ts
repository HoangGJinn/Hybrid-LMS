/** Minimum new answers per topic since last feedback before generating new feedback. */
export const DEFAULT_FEEDBACK_MIN_ANSWERS = 10;
/** Max topics to generate feedback for per review submission (weakest first). */
export const FEEDBACK_MAX_TOPICS_PER_FINISH = 3;
export const FEEDBACK_MAX_EVIDENCE_GROUPS = 5;
export const FEEDBACK_MAX_WRONG_QUESTIONS = 8;
export const FEEDBACK_MAX_TEXT_CHARS = 280;
export const FEEDBACK_MAX_PAGES_PER_SEGMENT = 10;
export const FEEDBACK_MIN_ANSWERS_FOR_TREND = 6;
export const FEEDBACK_TREND_DELTA = 0.15;

export function resolveFeedbackMinAnswers(raw: string | undefined = process.env.QUIZ_FEEDBACK_MIN_ANSWERS): number {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 ? value : DEFAULT_FEEDBACK_MIN_ANSWERS;
}
