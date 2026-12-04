// import { USE_MOCK } from '@core/config/env';
// import { mockCompetencies, mockKcMastery, delay } from '@core/mocks';
// import type { KcMastery, SubjectCompetency } from '../types/mastery.types';
// import { get } from '@core/api/http';

// export const masteryService = {
//   getKcMastery: (): Promise<KcMastery[]> =>
//     USE_MOCK ? delay(mockKcMastery) : get('/api/mastery/kc/me'),
//   getCompetencies: (): Promise<SubjectCompetency[]> =>
//     USE_MOCK ? delay(mockCompetencies) : get('/api/mastery/competency/me'),
// };

import { USE_MOCK } from '@core/config/env';
import {
  delay,
  mockClassMastery,
  mockKcHistory,
  mockKcMastery,
} from '@core/mocks';
import { get } from '@core/api/http';
import type {
  ClassMastery,
  KcHistoryEntry,
  KcMastery,
} from '../types/mastery.types';

export const masteryService = {
  /** The signed-in student's mastery of every topic they practised. */
  getKcMastery: (): Promise<KcMastery[]> =>
    USE_MOCK ? delay(mockKcMastery) : get('/api/mastery/kc/me'),

  /** The latest answers that moved the mastery of one topic, oldest first. */
  getKcHistory: (kcId: string): Promise<KcHistoryEntry[]> =>
    USE_MOCK
      ? delay(mockKcHistory(kcId))
      : get(`/api/mastery/kc/${kcId}/history`),

  /** Lecturer: every student against every topic of one class. */
  getClassMastery: (classId: string): Promise<ClassMastery> =>
    USE_MOCK
      ? delay(mockClassMastery(classId))
      : get(`/api/mastery/class/${classId}`),
};