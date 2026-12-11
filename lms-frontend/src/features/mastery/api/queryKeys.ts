// export const masteryKeys = {
//   all: ['mastery'] as const,
//   kc: ['mastery', 'kc'] as const,
//   competencies: ['mastery', 'competencies'] as const,
// };

export const masteryKeys = {
  all: ['mastery'] as const,
  kc: ['mastery', 'kc'] as const,
  kcHistory: (kcId: string) => ['mastery', 'kc', kcId, 'history'] as const,
  classTable: (classId: string) => ['mastery', 'class', classId] as const,
};
