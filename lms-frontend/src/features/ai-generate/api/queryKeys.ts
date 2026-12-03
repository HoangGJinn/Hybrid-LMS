import type { BankFilter } from '../types/ai-generate.types';

export const aiGenerateKeys = {
  job: (jobId: string) => ['ai-generate', 'job', jobId] as const,
  drafts: (jobId: string) => ['ai-generate', 'drafts', jobId] as const,
  /** Prefix of everything about the question bank (pages, topics, documents); use it to invalidate them all. */
  bankAll: ['ai-generate', 'bank'] as const,
  bank: (filter: BankFilter, page: number) =>
    ['ai-generate', 'bank', 'page', filter.classId ?? 'all', filter.kcId ?? 'all', filter.documentId ?? 'all', page] as const,
  bankTopics: (classId: string) => ['ai-generate', 'bank', 'topics', classId || 'all'] as const,
  bankDocuments: (classId: string) => ['ai-generate', 'bank', 'documents', classId] as const,
};
