export const analyticsKeys = {
  /** `semesterId` is `undefined` for "newest semester". */
  overview: (semesterId?: string) =>
    ['analytics', 'overview', semesterId ?? 'latest'] as const,
  byClass: (classId: string) => ['analytics', 'class', classId] as const,
};