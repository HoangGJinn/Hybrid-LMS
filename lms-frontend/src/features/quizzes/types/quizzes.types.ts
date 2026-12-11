export type QuizSessionStatus = 'CREATED' | 'IN_PROGRESS' | 'SUBMITTED' | 'EVALUATED';
export type QuestionType = 'multiple_choice' | 'code_fill';

export interface QuizOption {
  id: string;
  text: string;
}

/**
 * One question of a practice quiz. The answer fields stay null until the student answers that question
 * (or finishes the quiz), so the API never leaks the answer of a question that was not done yet.
 */
export interface QuizQuestion {
  /** Id of the question inside this quiz (not the question bank id). Send it back when submitting. */
  id: string;
  type: QuestionType;
  difficulty: number;
  stem: string;
  codeSnippet: string | null;
  codeLanguage: string | null;
  options: QuizOption[];
  correctOptionId: string | null;
  selectedOptionId: string | null;
  isCorrect: boolean | null;
  explanation: string | null;
}

export interface QuizSession {
  id: string;
  title: string;
  type: string;
  status: QuizSessionStatus;
  numQuestions: number;
  /** Questions answered so far. */
  answeredCount: number;
  correctCount: number;
  /** Score out of 10; null until the quiz is finished. */
  score: number | null;
  createdAt: string;
  endedAt: string | null;
  questions: QuizQuestion[];
}

export interface QuizSessionSummary {
  id: string;
  status: QuizSessionStatus;
  numQuestions: number | null;
  score: number | null;
  createdAt: string;
  endedAt: string | null;
}

/** What the document page needs to show the practice panel. */
export interface PracticeInfo {
  availableQuestions: number;
  minQuestions: number;
  maxQuestions: number;
  defaultQuestions: number;
  recentSessions: QuizSessionSummary[];
}

export interface StartQuizRequest {
  classId: string;
  documentId: string;
  numQuestions?: number;
}

/** One answer, graded by the server as soon as it is sent. */
export interface QuizAnswer {
  questionId: string;
  optionId: string;
}

/** One weak point of the topic, with the document pages to read again. */
export interface FeedbackWeakPoint {
  label: string;
  detail: string;
  segmentIds: string[];
  pages: number[];
}

/** Gemini's feedback for one topic of a finished quiz. */
export interface KcFeedback {
  id: string;
  quizInstanceId: string;
  kcId: string;
  summary: string | null;
  strengths: string[];
  weakPoints: FeedbackWeakPoint[];
  suggestions: string[];
  performanceLevel: string | null;
  answeredCount: number;
  correctCount: number;
  createdAt: string;
}

/**
 * READY: feedback is available. GENERATING: enough answers, Gemini is still working (poll again).
 * INSUFFICIENT: not enough answered questions yet, ask the student to practise more.
 */
export type QuizFeedbackStatus = 'READY' | 'GENERATING' | 'INSUFFICIENT';

export interface QuizFeedback {
  status: QuizFeedbackStatus;
  /** Answered questions needed (counted since the previous feedback) to get feedback. */
  minAnswers: number;
  answeredCount: number;
  feedbacks: KcFeedback[];
}
