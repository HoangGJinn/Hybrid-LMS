import type { RoadmapItem, RoadmapItemAction, RoadmapItemStatus } from '../types/roadmap.types';

export interface MilestoneGroup {
  name: string;
  items: RoadmapItem[];
  done: number;
}

const DEFAULT_MILESTONE = 'Roadmap';
const CLOSED: readonly RoadmapItemStatus[] = ['COMPLETED', 'SKIPPED'];

/** Groups steps by phase; phases keep the order in which their first step appears, steps keep the roadmap order. */
export const groupByMilestone = (items: readonly RoadmapItem[]): MilestoneGroup[] => {
  const groups = new Map<string, RoadmapItem[]>();
  for (const item of [...items].sort((a, b) => a.orderIndex - b.orderIndex)) {
    const name = item.milestone?.trim() || DEFAULT_MILESTONE;
    groups.set(name, [...(groups.get(name) ?? []), item]);
  }
  return [...groups].map(([name, list]) => ({
    name,
    items: list,
    done: list.filter((i) => i.status === 'COMPLETED').length,
  }));
};

export interface RoadmapProgress {
  total: number;
  completed: number;
  /** Completed or skipped: nothing left to do. */
  closed: number;
  percent: number;
  remainingMinutes: number;
}

export const progressOf = (items: readonly RoadmapItem[]): RoadmapProgress => {
  const completed = items.filter((i) => i.status === 'COMPLETED').length;
  const closed = items.filter((i) => CLOSED.includes(i.status)).length;
  return {
    total: items.length,
    completed,
    closed,
    percent: items.length ? Math.round((completed / items.length) * 100) : 0,
    remainingMinutes: items
      .filter((i) => !CLOSED.includes(i.status))
      .reduce((sum, i) => sum + (i.estMinutes ?? 0), 0),
  };
};

export const ACTION_LABEL: Record<RoadmapItemAction, string> = {
  read: 'Read',
  practice: 'Practice',
  review: 'Review',
};

export const STATUS_LABEL: Record<RoadmapItemStatus, string> = {
  PENDING: 'To do',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Done',
  SKIPPED: 'Skipped',
};

export const formatMinutes = (minutes: number): string => {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/** Formats a YYYY-MM-DD due date as a local calendar day (new Date('YYYY-MM-DD') would be UTC midnight and can show the day before). */
export const formatDueDate = (value: string): string => {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString('en-US', { dateStyle: 'medium' });
};
