import type { GeneratedRoadmap, GeneratedRoadmapItem } from '../../../shared/gemini/schemas/roadmap.schema.js';
import { RoadmapItemAction } from '../enums/roadmap-item-action.enum.js';
import type { RoadmapTopic } from '../types/roadmap-topic.type.js';

export interface RoadmapItemDraft {
  readonly kcId: string;
  readonly reason: string;
  readonly priorityScore: number;
  readonly dueInDays: number;
  readonly dueDate: Date;
  readonly action: RoadmapItemAction;
  readonly targetDifficulty: number;
  readonly estMinutes: number;
  readonly milestone: string;
  readonly activities: string[];
  readonly orderIndex: number;
}

export interface RoadmapDraft {
  readonly summary: string;
  readonly items: RoadmapItemDraft[];
}

const DEFAULT_SUMMARY = 'Lộ trình học được lập từ mức thành thạo hiện tại của bạn ở từng chủ đề.';
const DEFAULT_MILESTONE = 'Lộ trình học';
const MAX_ACTIVITIES = 5;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

const addDays = (from: Date, days: number): Date => {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d;
};

const percent = (p: number): string => `${Math.round(p * 100)}%`;

/** Bước bổ sung cho topic bắt buộc mà LLM bỏ sót. */
function fallbackItem(topic: RoadmapTopic, dueInDays: number, milestone: string): GeneratedRoadmapItem {
  const untouched = topic.pMastery === null;
  return {
    kcId: topic.kcId,
    reason: untouched
      ? `Bạn chưa làm bài nào ở chủ đề "${topic.name}", nên bắt đầu từ tài liệu.`
      : `Mức thành thạo ${percent(topic.pMastery ?? 0)} ở chủ đề "${topic.name}" còn thấp, cần ôn lại.`,
    priorityScore: untouched ? 60 : 80,
    dueInDays,
    action: untouched ? 'read' : 'practice',
    targetDifficulty: untouched ? 1 : 2,
    estMinutes: 30,
    milestone,
    activities: [],
  };
}

/**
 * Làm sạch kết quả của LLM: bỏ kcId lạ hoặc trùng, kẹp các số vào miền hợp lệ, bổ sung topic yếu / chưa làm bị bỏ sót,
 * rồi sắp xếp theo ngày hoàn thành (trước) và ưu tiên (sau).
 */
export function normalizeRoadmap(
  generated: GeneratedRoadmap,
  topics: readonly RoadmapTopic[],
  today: Date,
  horizonDays: number,
): RoadmapDraft {
  const byId = new Map(topics.map((t) => [t.kcId, t]));
  const best = new Map<string, GeneratedRoadmapItem>();
  for (const item of generated.items) {
    if (!byId.has(item.kcId)) continue;
    const current = best.get(item.kcId);
    if (!current || item.priorityScore > current.priorityScore) best.set(item.kcId, item);
  }

  const items = [...best.values()];
  const lastDue = items.reduce((max, i) => Math.max(max, clamp(Math.round(i.dueInDays), 0, horizonDays)), 0);
  const lastMilestone = items.at(-1)?.milestone.trim() || DEFAULT_MILESTONE;
  for (const topic of topics) {
    if (best.has(topic.kcId)) continue;
    if (topic.level === 'weak' || topic.level === 'untouched') {
      items.push(fallbackItem(topic, Math.min(horizonDays, lastDue + 1), lastMilestone));
    }
  }

  const drafts = items
    .map((item, index) => ({ item, index }))
    .map(({ item, index }) => ({
      index,
      kcId: item.kcId,
      reason: item.reason.trim(),
      priorityScore: Math.round(clamp(item.priorityScore, 0, 100) * 100) / 100,
      dueInDays: clamp(Math.round(item.dueInDays), 0, horizonDays),
      action: (Object.values(RoadmapItemAction) as string[]).includes(item.action)
        ? (item.action as RoadmapItemAction)
        : RoadmapItemAction.PRACTICE,
      targetDifficulty: clamp(Math.round(item.targetDifficulty), 1, 5),
      estMinutes: clamp(Math.round(item.estMinutes), 5, 600),
      milestone: item.milestone.trim() || DEFAULT_MILESTONE,
      activities: item.activities
        .map((a) => a.trim())
        .filter((a) => a.length > 0)
        .slice(0, MAX_ACTIVITIES),
    }))
    .sort((a, b) => a.dueInDays - b.dueInDays || b.priorityScore - a.priorityScore || a.index - b.index);

  return {
    summary: generated.summary.trim() || DEFAULT_SUMMARY,
    items: drafts.map(({ index: _index, ...rest }, orderIndex) => ({
      ...rest,
      dueDate: addDays(today, rest.dueInDays),
      orderIndex,
    })),
  };
}
