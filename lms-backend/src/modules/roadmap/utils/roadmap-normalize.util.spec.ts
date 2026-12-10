import { describe, expect, it } from 'vitest';
import type { GeneratedRoadmap, GeneratedRoadmapItem } from '../../../shared/gemini/schemas/roadmap.schema.js';
import { RoadmapItemAction } from '../enums/roadmap-item-action.enum.js';
import type { RoadmapTopic } from '../types/roadmap-topic.type.js';
import { normalizeRoadmap } from './roadmap-normalize.util.js';

const topic = (kcId: string, level: RoadmapTopic['level'], pMastery: number | null): RoadmapTopic => ({
  kcId,
  name: `Topic ${kcId}`,
  description: null,
  orderIndex: 0,
  prerequisiteKcIds: [],
  pMastery,
  attemptsCount: pMastery === null ? 0 : 5,
  confident: pMastery !== null,
  level,
  questionCount: 10,
});

const item = (over: Partial<GeneratedRoadmapItem>): GeneratedRoadmapItem => ({
  kcId: 'a',
  reason: 'Lý do',
  priorityScore: 50,
  dueInDays: 3,
  action: 'practice',
  targetDifficulty: 2,
  estMinutes: 30,
  milestone: 'Tuần 1',
  activities: ['Làm bài'],
  ...over,
});

const gen = (items: GeneratedRoadmapItem[], summary = 'Tóm tắt'): GeneratedRoadmap => ({ summary, items });
const TODAY = new Date(2026, 11, 5); // 5/12/2026 giờ địa phương

describe('normalizeRoadmap', () => {
  const topics = [topic('a', 'developing', 0.5), topic('b', 'strong', 0.9)];

  it('bỏ kcId không có trong dữ liệu và giữ bản ưu tiên cao nhất khi trùng kcId', () => {
    const draft = normalizeRoadmap(
      gen([item({ kcId: 'zzz' }), item({ kcId: 'a', priorityScore: 20 }), item({ kcId: 'a', priorityScore: 70 })]),
      topics,
      TODAY,
      14,
    );
    expect(draft.items).toHaveLength(1);
    expect(draft.items[0].kcId).toBe('a');
    expect(draft.items[0].priorityScore).toBe(70);
  });

  it('kẹp các số vào miền hợp lệ và tính dueDate từ hôm nay', () => {
    const [i] = normalizeRoadmap(
      gen([item({ priorityScore: 250, dueInDays: 99, targetDifficulty: 9, estMinutes: 1 })]),
      topics,
      TODAY,
      14,
    ).items;
    expect(i.priorityScore).toBe(100);
    expect(i.dueInDays).toBe(14);
    expect(i.targetDifficulty).toBe(5);
    expect(i.estMinutes).toBe(5);
    expect(i.dueDate.getDate()).toBe(19); // 5/12 + 14 ngày
  });

  it('sắp xếp theo ngày hoàn thành rồi ưu tiên và đánh lại orderIndex', () => {
    const t = [topic('a', 'weak', 0.1), topic('b', 'weak', 0.2), topic('c', 'weak', 0.3)];
    const draft = normalizeRoadmap(
      gen([
        item({ kcId: 'a', dueInDays: 5, priorityScore: 90 }),
        item({ kcId: 'b', dueInDays: 1, priorityScore: 10 }),
        item({ kcId: 'c', dueInDays: 1, priorityScore: 60 }),
      ]),
      t,
      TODAY,
      14,
    );
    expect(draft.items.map((i) => i.kcId)).toEqual(['c', 'b', 'a']);
    expect(draft.items.map((i) => i.orderIndex)).toEqual([0, 1, 2]);
  });

  it('bổ sung topic yếu hoặc chưa làm bị LLM bỏ sót, không bổ sung topic vững', () => {
    const t = [topic('a', 'developing', 0.5), topic('w', 'weak', 0.2), topic('u', 'untouched', null), topic('s', 'strong', 0.9)];
    const draft = normalizeRoadmap(gen([item({ kcId: 'a', dueInDays: 4 })]), t, TODAY, 14);
    const byId = new Map(draft.items.map((i) => [i.kcId, i]));
    expect([...byId.keys()].sort()).toEqual(['a', 'u', 'w']);
    expect(byId.get('u')?.action).toBe(RoadmapItemAction.READ);
    expect(byId.get('w')?.action).toBe(RoadmapItemAction.PRACTICE);
    expect(byId.get('w')?.dueInDays).toBe(5);
  });

  it('dùng giá trị mặc định khi tóm tắt hoặc giai đoạn bị bỏ trống', () => {
    const draft = normalizeRoadmap(gen([item({ milestone: '  ' })], ' '), topics, TODAY, 14);
    expect(draft.summary.length).toBeGreaterThan(0);
    expect(draft.items[0].milestone).toBe('Lộ trình học');
  });
});
