import type { LearningRoadmap } from '../entities/learning-roadmap.entity.js';
import type { RoadmapItem } from '../entities/roadmap-item.entity.js';
import type { LearningRoadmapView, RoadmapItemView } from '../types/roadmap-views.type.js';

/** Mastery thay đổi từ ngần này trở lên (hoặc có topic mới được làm) thì lộ trình cũ coi như đã lỗi thời. */
export const REFRESH_DELTA = 0.1;

export function hasMasteryShifted(
  based: Readonly<Record<string, number>> | null,
  current: ReadonlyMap<string, number>,
): boolean {
  const before = based ?? {};
  for (const [kcId, p] of current) {
    const old = before[kcId];
    if (old === undefined || Math.abs(p - old) >= REFRESH_DELTA) return true;
  }
  return false;
}

/** Cột `date` được TypeORM trả về dạng chuỗi YYYY-MM-DD, nhưng kiểu khai báo là Date. */
export function dateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function toItemView(
  item: RoadmapItem,
  based: Readonly<Record<string, number>> | null,
  current: ReadonlyMap<string, number>,
): RoadmapItemView {
  return {
    id: item.id,
    kcId: item.kcId,
    kcName: item.knowledgeComponent?.name ?? '',
    reason: item.reason,
    priorityScore: item.priorityScore,
    dueDate: dateOnly(item.dueDate),
    status: item.status,
    action: item.action,
    milestone: item.milestone,
    estMinutes: item.estMinutes,
    targetDifficulty: item.targetDifficulty,
    activities: item.activities ?? [],
    segmentIds: item.segmentIds ?? [],
    orderIndex: item.orderIndex,
    masteryAtGeneration: based?.[item.kcId] ?? null,
    currentMastery: current.get(item.kcId) ?? null,
  };
}

export function toRoadmapView(
  roadmap: LearningRoadmap,
  items: readonly RoadmapItem[],
  current: ReadonlyMap<string, number>,
): LearningRoadmapView {
  return {
    id: roadmap.id,
    subjectId: roadmap.subjectId,
    title: roadmap.title,
    version: roadmap.version,
    summary: roadmap.summary,
    createdAt: roadmap.createdAt,
    needsRefresh: hasMasteryShifted(roadmap.basedOnMastery, current),
    items: [...items]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((item) => toItemView(item, roadmap.basedOnMastery, current)),
  };
}
