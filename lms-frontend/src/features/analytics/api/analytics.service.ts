import { USE_MOCK } from '@core/config/env';
import { mockClassAnalytics, mockLecturerAnalytics, delay } from '@core/mocks';
import type {
  ClassAnalytics,
  LecturerAnalytics,
} from '../types/analytics.types';
import { get } from '@core/api/http';

export const analyticsService = {
  /** Overview of all the lecturer's classes in a semester (default: the newest one). */
  getLecturerAnalytics: (semesterId?: string): Promise<LecturerAnalytics> =>
    USE_MOCK
      ? delay(mockLecturerAnalytics(semesterId))
      : get('/api/lecturer/analytics', semesterId ? { semesterId } : undefined),

  /** Detail of one class. */
  getAnalytics: (classId: string): Promise<ClassAnalytics | undefined> =>
    USE_MOCK
      ? delay(mockClassAnalytics(classId))
      : get(`/api/classes/${classId}/analytics`),
};