import { describe, expect, it } from 'vitest';
import type { RoadmapItem } from '../types/roadmap.types';
import { formatDueDate, formatMinutes, groupByMilestone, progressOf } from './roadmap-view';

const item = (over: Partial<RoadmapItem>): RoadmapItem => ({
  id: 'i',
  kcId: 'kc',
  kcName: 'Topic',
  reason: null,
  priorityScore: 50,
  dueDate: null,
  status: 'PENDING',
  action: 'practice',
  milestone: 'Week 1',
  estMinutes: 30,
  targetDifficulty: 2,
  activities: [],
  segmentIds: [],
  orderIndex: 0,
  masteryAtGeneration: null,
  currentMastery: null,
  ...over,
});

describe('groupByMilestone', () => {
  it('groups by phase in order of first appearance and counts completed steps', () => {
    const groups = groupByMilestone([
      item({ id: 'c', orderIndex: 2, milestone: 'Week 2' }),
      item({ id: 'a', orderIndex: 0, milestone: 'Week 1', status: 'COMPLETED' }),
      item({ id: 'b', orderIndex: 1, milestone: 'Week 1' }),
    ]);
    expect(groups.map((g) => g.name)).toEqual(['Week 1', 'Week 2']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(groups[0].done).toBe(1);
  });

  it('puts steps without a phase into a default group', () => {
    expect(groupByMilestone([item({ milestone: null })])[0].name).toBe('Roadmap');
  });
});

describe('progressOf', () => {
  it('counts completed, skipped and the minutes still to do', () => {
    const p = progressOf([
      item({ status: 'COMPLETED', estMinutes: 30 }),
      item({ status: 'SKIPPED', estMinutes: 20 }),
      item({ status: 'IN_PROGRESS', estMinutes: 45 }),
      item({ status: 'PENDING', estMinutes: null }),
    ]);
    expect(p).toEqual({ total: 4, completed: 1, closed: 2, percent: 25, remainingMinutes: 45 });
  });

  it('is zero for an empty roadmap', () => {
    expect(progressOf([]).percent).toBe(0);
  });
});

describe('formatMinutes', () => {
  it('formats minutes and hours', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(95)).toBe('1 h 35 min');
  });
});

describe('formatDueDate', () => {
  it('keeps the calendar day whatever the time zone', () => {
    expect(formatDueDate('2026-12-19')).toBe('Dec 19, 2026');
    expect(formatDueDate('2026-01-01T00:00:00.000Z')).toBe('Jan 1, 2026');
  });
});
