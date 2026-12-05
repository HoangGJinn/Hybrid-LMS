export const quizKeys = {
  all: ['quizzes'] as const,
  /** Practice panel data of one document. */
  practiceAll: ['quizzes', 'practice'] as const,
  practice: (classId: string, documentId: string) =>
    ['quizzes', 'practice', classId, documentId] as const,
  detail: (quizId: string) => ['quizzes', 'detail', quizId] as const,
  feedback: (quizId: string) => ['quizzes', 'feedback', quizId] as const,
};
