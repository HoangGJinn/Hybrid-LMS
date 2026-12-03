export const aiGenerateKeys = {
  job: (jobId: string) => ['ai-generate', 'job', jobId] as const,
  drafts: (jobId: string) => ['ai-generate', 'drafts', jobId] as const,
  /** Prefix of everything about the question bank (pages and topics); use it to invalidate them all. */
  bankAll: ['ai-generate', 'bank'] as const,
  bank: (kcId: string, page: number) => ['ai-generate', 'bank', 'page', kcId || 'all', page] as const,
  bankTopics: ['ai-generate', 'bank', 'topics'] as const,
};