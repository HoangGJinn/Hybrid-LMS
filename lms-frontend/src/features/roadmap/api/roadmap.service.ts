import { USE_MOCK } from '@core/config/env';
import { delay, mockGenerateRoadmap, mockSubjectRoadmaps } from '@core/mocks';
import { get, patch, post } from '@core/api/http';
import type { RoadmapItemStatus, SubjectRoadmap } from '../types/roadmap.types';

export const roadmapService = {
  /** Every subject of the signed-in student: topic mastery and the latest roadmap. */
  getRoadmaps: (): Promise<SubjectRoadmap[]> =>
    USE_MOCK ? delay(mockSubjectRoadmaps()) : get('/api/roadmaps/me'),

  /** Asks the LLM for a new roadmap of one subject from the current mastery (can take tens of seconds). */
  generateRoadmap: (subjectId: string, horizonDays?: number): Promise<SubjectRoadmap> =>
    USE_MOCK
      ? delay(mockGenerateRoadmap(subjectId), 1800)
      : post(`/api/roadmaps/me/subjects/${subjectId}/generate`, { horizonDays }),

  updateItemStatus: (
    itemId: string,
    status: RoadmapItemStatus,
  ): Promise<{ id: string; status: RoadmapItemStatus }> =>
    USE_MOCK
      ? delay({ id: itemId, status })
      : patch(`/api/roadmaps/items/${itemId}/status`, { status }),
};
