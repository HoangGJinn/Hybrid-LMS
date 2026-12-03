export const aiGenerateKeys = {
  job: (jobId: string) => ['ai-generate', 'job', jobId] as const,
  drafts: (jobId: string) => ['ai-generate', 'drafts', jobId] as const,
};
