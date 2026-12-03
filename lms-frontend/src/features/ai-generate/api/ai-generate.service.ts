import { apiClient } from '@core/api/client';
import { get, patch, post } from '@core/api/http';
import { USE_MOCK } from '@core/config/env';
import { delay } from '@core/mocks';
import type {
  BankDocument,
  BankFilter,
  BankTopic,
  DraftQuestion,
  DraftQuestionPage,
  GenerationJob,
  ImportResult,
  ReviewDecision,
  StartGenerationRequest,
  UpdateQuestionRequest,
} from '../types/ai-generate.types';

const BASE = '/api/assessment-generation';
const NO_MOCK = 'Excel import/export needs the real API (mock mode is on)';
const fetchXlsx = async (url: string, params?: object): Promise<Blob> =>
  (await apiClient.get<Blob>(url, { params, responseType: 'blob' })).data;

/* ---------- mock mode: a tiny in-memory question store ---------- */
let mockStore: DraftQuestion[] = [];

const makeMockDrafts = (req: StartGenerationRequest, jobId: string): DraftQuestion[] =>
  Array.from({ length: req.numQuestions }, (_, i) => {
    const type = req.types[i % req.types.length];
    const isCode = type === 'code_fill';
    return {
      id: crypto.randomUUID(),
      kcId: 'kc-mock',
      jobId,
      status: 'draft',
      type,
      difficulty: req.difficulties[i % req.difficulties.length],
      bloom: 'understand',
      stem: isCode ? 'Fill the blank so the loop runs 10 times.' : `Sample question ${i + 1} from the PDF?`,
      codeSnippet: isCode ? 'for (int i = 0; i < ____; i++) {}' : null,
      codeLanguage: isCode ? 'java' : null,
      options: ['10', '9', '11', '1'].map((text, k) => ({ id: crypto.randomUUID(), text, isCorrect: k === 0, orderIndex: k })),
      explanation: 'Derived from the source material.',
      distractorNotes: null,
      sourcePageFrom: 2,
      sourcePageTo: 3,
      sourceQuote: 'Sample quote from the document.',
      isEdited: false,
      createdAt: new Date().toISOString(),
    };
  });

const mockJob = (req: StartGenerationRequest, id: string): GenerationJob => ({
  id,
  status: 'COMPLETED',
  classId: req.classId,
  documentId: req.documentId,
  numQuestions: req.numQuestions,
  createdCount: req.numQuestions,
  skippedCount: 0,
  needsAttention: false,
  error: null,
  createdAt: new Date().toISOString(),
  finishedAt: new Date().toISOString(),
});

export const aiGenerateService = {
  /** Starts a background job; the answer only says it was accepted, so poll getJob for the result. */
  startJob: (req: StartGenerationRequest): Promise<GenerationJob> => {
    if (!USE_MOCK) return post(`${BASE}/jobs`, req);
    const id = crypto.randomUUID();
    mockStore = makeMockDrafts(req, id);
    return delay(mockJob(req, id), 800);
  },

  getJob: (jobId: string): Promise<GenerationJob> =>
    USE_MOCK
      ? delay({ ...mockJob({ classId: '', documentId: '', numQuestions: mockStore.length, types: [], difficulties: [] }, jobId) })
      : get(`${BASE}/jobs/${jobId}`),

  /** Drafts of one job that still wait for review. */
  getDrafts: (jobId: string): Promise<DraftQuestionPage> =>
    USE_MOCK
      ? delay({ items: mockStore.filter((q) => q.status === 'draft'), total: mockStore.length })
      : get(`${BASE}/questions`, { jobId, status: 'draft' }),

  /** Approved questions, newest first, optionally of one class, topic (kcId) or document. Only these are in the question bank. */
  getBank: (page: number, limit: number, filter: BankFilter): Promise<DraftQuestionPage> => {
    const { classId, kcId, documentId } = filter;
    if (!USE_MOCK) {
      return get(`${BASE}/questions`, {
        status: 'approved',
        page,
        limit,
        ...(classId && { classId }),
        ...(kcId && { kcId }),
        ...(documentId && { documentId }),
      });
    }
    const approved = mockStore
      .filter((q) => q.status === 'approved' && (!kcId || q.kcId === kcId) && (!documentId || q.documentId === documentId))
      .reverse();
    return delay({ items: approved.slice((page - 1) * limit, page * limit), total: approved.length });
  },

  /** Topics that currently have approved questions (of one class when classId is given), for the bank filter. */
  getBankTopics: (classId: string): Promise<BankTopic[]> => {
    if (!USE_MOCK) return get(`${BASE}/questions/topics`, classId ? { classId } : undefined);
    const counts = new Map<string, number>();
    mockStore.filter((q) => q.status === 'approved').forEach((q) => counts.set(q.kcId, (counts.get(q.kcId) ?? 0) + 1));
    return delay([...counts].map(([kcId, count]) => ({ kcId, name: `Topic ${kcId}`, count })));
  },

  /** Documents of a class with their approved-question counts. */
  getBankDocuments: (classId: string): Promise<BankDocument[]> => {
    if (!USE_MOCK) return get(`${BASE}/questions/documents`, { classId });
    return delay([]);
  },

  updateQuestion: (id: string, changes: UpdateQuestionRequest): Promise<DraftQuestion> => {
    if (!USE_MOCK) return patch(`${BASE}/questions/${id}`, changes);
    const current = mockStore.find((q) => q.id === id) as DraftQuestion;
    const updated: DraftQuestion = {
      ...current,
      ...changes,
      options: changes.options ? changes.options.map((o, k) => ({ ...o, id: current.options[k].id, orderIndex: k })) : current.options,
      isEdited: true,
    } as DraftQuestion;
    mockStore = mockStore.map((q) => (q.id === id ? updated : q));
    return delay(updated);
  },

  /** Approving moves the questions into the question bank; rejecting drops them. */
  reviewQuestions: (ids: string[], decision: ReviewDecision): Promise<{ updated: number }> => {
    if (!USE_MOCK) return post(`${BASE}/questions/review`, { ids, decision });
    mockStore = mockStore.map((q) => (ids.includes(q.id) ? { ...q, status: decision === 'approve' ? 'approved' : 'rejected' } : q));
    return delay({ updated: ids.length });
  },

  /** The Excel template for importing questions. */
  downloadTemplate: (): Promise<Blob> => {
    if (USE_MOCK) throw new Error(NO_MOCK);
    return fetchXlsx(`${BASE}/questions/template`);
  },

  /** Approved questions of one document as an Excel file (same columns as the import template). */
  exportQuestions: (classId: string, documentId: string): Promise<Blob> => {
    if (USE_MOCK) throw new Error(NO_MOCK);
    return fetchXlsx(`${BASE}/questions/export`, { classId, documentId });
  },

  /** Imports an .xlsx file into a document; valid rows go straight into the bank, bad rows come back in `errors`. */
  importQuestions: async (classId: string, documentId: string, file: File): Promise<ImportResult> => {
    if (USE_MOCK) throw new Error(NO_MOCK);
    const form = new FormData();
    form.append('classId', classId);
    form.append('documentId', documentId);
    form.append('file', file);
    const response = await apiClient.post(`${BASE}/questions/import`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data.data;
  },
};
