import { USE_MOCK } from '@core/config/env';
import { mockQuizzes, delay } from '@core/mocks';
import { get, post } from '@core/api/http';
import type {
  PracticeInfo,
  QuizAnswer,
  QuizFeedback,
  QuizQuestion,
  QuizSession,
  StartQuizRequest,
} from '../types/quizzes.types';
import type { StartReviewRequest } from '../types/review.types';

const BASE = '/api/quiz-sessions';
const SCORE_SCALE = 10;
const SCORE_PRECISION = 100;

/* ---------- mock mode: practice quizzes built from the mock questions, kept in memory ---------- */
/** The full quiz including answer keys; what the student sees is derived from it. */
const mockSessions = new Map<string, QuizSession>();
const mockAnswers = new Map<string, Map<string, string>>();

const isClosed = (s: QuizSession) => s.status === 'EVALUATED' || s.status === 'SUBMITTED';

/** The quiz as the API serves it: a question shows its answer only once answered, or when the quiz is closed. */
const view = (session: QuizSession): QuizSession => {
  const chosen = mockAnswers.get(session.id) ?? new Map<string, string>();
  const questions = session.questions.map((q) => {
    const selectedOptionId = chosen.get(q.id) ?? null;
    const revealed = isClosed(session) || selectedOptionId !== null;
    return revealed
      ? { ...q, selectedOptionId, isCorrect: selectedOptionId === q.correctOptionId }
      : { ...q, correctOptionId: null, selectedOptionId: null, isCorrect: null, explanation: null };
  });
  return {
    ...session,
    questions,
    answeredCount: questions.filter((q) => q.selectedOptionId !== null).length,
    correctCount: questions.filter((q) => q.isCorrect).length,
  };
};

const buildMockSession = (kind: { title?: string; type?: string } = {}): QuizSession => {
  const source = mockQuizzes[0];
  // Repeat the few mock questions so pagination and the question grid can be tried out.
  const questions = Array.from({ length: 12 }, (_, n) => source.questions[n % source.questions.length]);
  return {
    id: crypto.randomUUID(),
    title: kind.title ?? `Practice: ${source.title}`,
    type: kind.type ?? 'practice_topic',
    status: 'IN_PROGRESS',
    numQuestions: questions.length,
    answeredCount: 0,
    correctCount: 0,
    score: null,
    createdAt: new Date().toISOString(),
    endedAt: null,
    questions: questions.map((q, n) => ({
      id: `${q.id}-${n}`,
      type: 'multiple_choice',
      difficulty: (n % 5) + 1,
      stem: q.content,
      codeSnippet: null,
      codeLanguage: null,
      options: q.options.map((text, i) => ({ id: `${q.id}-${n}-o${i}`, text })),
      correctOptionId: `${q.id}-${n}-o${q.correctIndex}`,
      selectedOptionId: null,
      isCorrect: null,
      explanation: q.explanation,
    })),
  };
};

const mockOpen = (id: string): QuizSession => {
  const stored = mockSessions.get(id);
  if (!stored) throw new Error('Quiz not found');
  if (isClosed(stored)) throw new Error('Quiz already finished');
  return stored;
};

const mockAnswer = (id: string, answer: QuizAnswer): QuizQuestion => {
  const stored = mockOpen(id);
  const chosen = mockAnswers.get(id) ?? new Map<string, string>();
  const question = stored.questions.find((q) => q.id === answer.questionId);
  if (!question || !question.options.some((o) => o.id === answer.optionId)) throw new Error('Invalid answer');
  if (chosen.has(question.id)) throw new Error('Question already answered');
  chosen.set(question.id, answer.optionId);
  mockAnswers.set(id, chosen);
  return view(stored).questions.find((q) => q.id === question.id)!;
};

const mockFinish = (id: string): QuizSession => {
  const stored = mockOpen(id);
  const correct = view(stored).correctCount;
  const finished: QuizSession = {
    ...stored,
    status: 'EVALUATED',
    score: Math.round((correct / stored.questions.length) * SCORE_SCALE * SCORE_PRECISION) / SCORE_PRECISION,
    endedAt: new Date().toISOString(),
  };
  mockSessions.set(id, finished);
  return view(finished);
};

const mockPracticeInfo = (): PracticeInfo => {
  return {
    availableQuestions: 30,
    minQuestions: 5,
    maxQuestions: 30,
    defaultQuestions: 10,
    recentSessions: [...mockSessions.values()].map((s) => ({
      id: s.id,
      status: s.status,
      numQuestions: s.numQuestions,
      score: s.score,
      createdAt: s.createdAt,
      endedAt: s.endedAt,
    })),
  };
};

const MOCK_MIN_ANSWERS = 10;

/** Mock feedback: enough answered questions gives a sample feedback, otherwise the "practise more" state. */
const mockFeedback = (id: string): QuizFeedback => {
  const answeredCount = mockAnswers.get(id)?.size ?? 0;
  if (answeredCount < MOCK_MIN_ANSWERS) {
    return { status: 'INSUFFICIENT', minAnswers: MOCK_MIN_ANSWERS, answeredCount, feedbacks: [] };
  }
  const correctCount = view(mockSessions.get(id)!).correctCount;
  return {
    status: 'READY',
    minAnswers: MOCK_MIN_ANSWERS,
    answeredCount,
    feedbacks: [
      {
        id: `${id}-feedback`,
        quizInstanceId: id,
        kcId: 'mock-kc',
        summary: 'Bạn nắm khá tốt nội dung chương này, cần củng cố thêm một vài phần.',
        strengths: ['Trả lời đúng phần lớn các câu cơ bản'],
        weakPoints: [{ label: 'Phân biệt các khái niệm gần nhau', detail: 'Còn nhầm giữa một số khái niệm.', segmentIds: [], pages: [] }],
        suggestions: ['Đọc lại các phần có câu sai rồi làm thêm một bài ôn tập.'],
        performanceLevel: 'GOOD',
        answeredCount,
        correctCount,
        createdAt: new Date().toISOString(),
      },
    ],
  };
};

export const quizService = {
  /** Questions available for one document and the student's recent attempts. */
  getPracticeInfo: (classId: string, documentId: string): Promise<PracticeInfo> =>
    USE_MOCK
      ? delay(mockPracticeInfo())
      : get(`${BASE}/practice`, { classId, documentId }),

  /** Draws random approved questions of the document into a new quiz. No AI call happens here. */
  start: (req: StartQuizRequest): Promise<QuizSession> => {
    if (!USE_MOCK) return post(BASE, req);
    const session = buildMockSession();
    mockSessions.set(session.id, session);
    return delay(view(session));
  },

  /** Mixed review of every topic of a class; weak and not-yet-confident topics get more questions. */
  startReview: (req: StartReviewRequest): Promise<QuizSession> => {
    if (!USE_MOCK) return post(`${BASE}/review`, req);
    const session = buildMockSession({ title: 'Mixed review', type: 'practice_course' });
    mockSessions.set(session.id, session);
    return delay(view(session));
  },

  getQuiz: (id: string): Promise<QuizSession | undefined> => {
    if (!USE_MOCK) return get(`${BASE}/${id}`);
    const stored = mockSessions.get(id);
    return delay(stored && view(stored));
  },

  /** Gemini's feedback of a finished quiz, or why there is none yet (still generating / not enough answers). */
  getFeedback: (id: string): Promise<QuizFeedback> =>
    USE_MOCK ? delay(mockFeedback(id)) : get(`${BASE}/${id}/feedback`),

  /** Answers one question; the server grades it right away and returns it with the correct answer and explanation. */
  answer: (id: string, answer: QuizAnswer): Promise<QuizQuestion> =>
    USE_MOCK
      ? // Run inside a promise so a mock failure rejects like a failed request instead of throwing synchronously.
        Promise.resolve()
          .then(() => mockAnswer(id, answer))
          .then((q) => delay(q, 300))
      : post(`${BASE}/${id}/answers`, answer),

  /** Ends the quiz: unanswered questions count as wrong, and the score is set. */
  finish: (id: string): Promise<QuizSession> =>
    USE_MOCK
      ? Promise.resolve()
          .then(() => mockFinish(id))
          .then((q) => delay(q, 400))
      : post(`${BASE}/${id}/finish`),
};