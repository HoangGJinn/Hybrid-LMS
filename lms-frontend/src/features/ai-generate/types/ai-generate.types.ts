export type GenerationJobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type QuestionType = 'multiple_choice' | 'code_fill';
export type QuestionStatus = 'draft' | 'approved' | 'rejected';
export type BloomLevel = 'remember' | 'understand' | 'apply' | 'analyze';
export type ReviewDecision = 'approve' | 'reject';

/** A background job that asks Gemini to draft questions from one PDF. */
export interface GenerationJob {
  id: string;
  status: GenerationJobStatus;
  classId: string | null;
  documentId: string | null;
  numQuestions: number | null;
  createdCount: number | null;
  /** Questions Gemini returned that failed validation and were dropped. */
  skippedCount: number | null;
  needsAttention: boolean;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface StartGenerationRequest {
  classId: string;
  documentId: string;
  numQuestions: number;
  types: QuestionType[];
  /** Difficulty levels 1-5; questions are spread evenly across them. */
  difficulties: number[];
}

export interface DraftOption {
  id: string;
  text: string;
  isCorrect: boolean;
  orderIndex: number;
}

/** A question waiting for the lecturer's review. Only approved questions enter the question bank. */
export interface DraftQuestion {
  id: string;
  kcId: string;
  jobId: string | null;
  status: QuestionStatus;
  type: QuestionType;
  difficulty: number;
  bloom: BloomLevel | null;
  stem: string;
  codeSnippet: string | null;
  codeLanguage: string | null;
  options: DraftOption[];
  explanation: string | null;
  distractorNotes: string | null;
  sourcePageFrom: number | null;
  sourcePageTo: number | null;
  sourceQuote: string | null;
  isEdited: boolean;
  createdAt: string;
  /** Document the question was generated from; null for imported or hand-written questions. */
  documentId?: string | null;
  /** Name of the topic (knowledge component). */
  kcName?: string | null;
}

export interface DraftQuestionPage {
  items: DraftQuestion[];
  total: number;
}

export interface UpdateQuestionRequest {
  stem?: string;
  codeSnippet?: string;
  explanation?: string;
  difficulty?: number;
  options?: { text: string; isCorrect: boolean }[];
}

/** A topic (knowledge component) that has approved questions, with how many. */
export interface BankTopic {
  kcId: string;
  name: string;
  count: number;
}
/** A document of a class with how many approved questions came from it. */
export interface BankDocument {
  documentId: string;
  title: string;
  count: number;
}

/** What narrows the question bank: a class (course), a topic and/or one document. */
export interface BankFilter {
  classId?: string;
  kcId?: string;
  documentId?: string;
}

/** What an Excel import did: how many questions entered the bank and which rows were skipped. */
export interface ImportResult {
  total: number;
  imported: number;
  duplicates: number;
  errors: { row: number; reason: string }[];
}
