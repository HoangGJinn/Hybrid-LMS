import type { GeneratedFeedbackWeakness } from '../../../shared/gemini/schemas/feedback.schema.js';
import type { FeedbackWeakPoint } from '../../mastery/types/feedback.type.js';
import {
  FEEDBACK_MAX_EVIDENCE_GROUPS,
  FEEDBACK_MAX_PAGES_PER_SEGMENT,
  FEEDBACK_MAX_TEXT_CHARS,
  FEEDBACK_MAX_WRONG_QUESTIONS,
  FEEDBACK_MIN_ANSWERS_FOR_TREND,
  FEEDBACK_TREND_DELTA,
} from '../constants/quiz-feedback.constant.js';

export interface AnsweredRow {
  readonly questionId: string;
  readonly stem: string;
  readonly isCorrect: boolean;
  readonly chosenText: string | null;
  readonly correctText: string | null;
  readonly explanation: string | null;
  readonly segmentId: string | null;
  readonly heading: string | null;
  readonly pageFrom: number | null;
  readonly pageTo: number | null;
}

export interface EvidenceQuestion {
  readonly question: string;
  readonly chosen: string | null;
  readonly correct: string | null;
  readonly explanation: string | null;
}

export interface EvidenceGroup {
  /** Short group ref (g1, g2, ...) referenced by Gemini instead of raw UUIDs. */
  readonly ref: string;
  readonly segmentId: string | null;
  readonly heading: string | null;
  readonly pages: number[];
  readonly total: number;
  readonly wrongCount: number;
  readonly wrongQuestions: EvidenceQuestion[];
}

export type FeedbackTrend = 'improving' | 'stable' | 'declining' | 'unknown';

const NO_SEGMENT = '__no_segment__';

export const clipText = (text: string | null, max = FEEDBACK_MAX_TEXT_CHARS): string | null => {
  if (text === null) return null;
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

export function expandPages(from: number | null, to: number | null): number[] {
  const start = from ?? to;
  if (start === null) return [];
  const end = Math.min(Math.max(to ?? start, start), start + FEEDBACK_MAX_PAGES_PER_SEGMENT - 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

const accuracyOf = (rows: readonly AnsweredRow[]): number =>
  rows.length === 0 ? 0 : rows.filter((r) => r.isCorrect).length / rows.length;

/** Compares accuracy of second half vs first half (rows ordered oldest first). */
export function computeTrend(rows: readonly AnsweredRow[]): FeedbackTrend {
  if (rows.length < FEEDBACK_MIN_ANSWERS_FOR_TREND) return 'unknown';
  const middle = Math.floor(rows.length / 2);
  const delta = accuracyOf(rows.slice(middle)) - accuracyOf(rows.slice(0, middle));
  if (delta >= FEEDBACK_TREND_DELTA) return 'improving';
  if (delta <= -FEEDBACK_TREND_DELTA) return 'declining';
  return 'stable';
}

/**
 * Groups mistakes by source segment locally so evidence stays deterministic.
 * Each group receives at least one representative mistake within the prompt budget.
 */
export function buildEvidenceGroups(
  rows: readonly AnsweredRow[],
  maxGroups = FEEDBACK_MAX_EVIDENCE_GROUPS,
  maxWrongQuestions = FEEDBACK_MAX_WRONG_QUESTIONS,
): EvidenceGroup[] {
  const bySegment = new Map<string, AnsweredRow[]>();
  for (const row of rows) {
    const key = row.segmentId ?? NO_SEGMENT;
    bySegment.set(key, [...(bySegment.get(key) ?? []), row]);
  }
  const ranked = [...bySegment.values()]
    .map((list) => ({ list, wrong: list.filter((r) => !r.isCorrect) }))
    .filter((entry) => entry.wrong.length > 0)
    .sort((a, b) => b.wrong.length - a.wrong.length || b.list.length - a.list.length)
    .slice(0, maxGroups);

  const perGroup = ranked.map(() => 1);
  let budget = maxWrongQuestions - ranked.length;
  for (let pass = 0; budget > 0 && pass < maxWrongQuestions; pass += 1) {
    let progressed = false;
    ranked.forEach((entry, i) => {
      if (budget > 0 && perGroup[i] < entry.wrong.length) {
        perGroup[i] += 1;
        budget -= 1;
        progressed = true;
      }
    });
    if (!progressed) break;
  }

  return ranked.map((entry, i) => {
    const first = entry.list[0];
    return {
      ref: `g${i + 1}`,
      segmentId: first.segmentId,
      heading: clipText(first.heading, 120),
      pages: expandPages(first.pageFrom, first.pageTo),
      total: entry.list.length,
      wrongCount: entry.wrong.length,
      wrongQuestions: entry.wrong.slice(0, perGroup[i]).map((r) => ({
        question: clipText(r.stem) ?? '',
        chosen: clipText(r.chosenText),
        correct: clipText(r.correctText),
        explanation: clipText(r.explanation),
      })),
    };
  });
}

/**
 * Maps Gemini weak points back to document segments, dropping ungrounded refs.
 */
export function resolveWeakPoints(
  weaknesses: readonly GeneratedFeedbackWeakness[],
  groups: readonly EvidenceGroup[],
): FeedbackWeakPoint[] {
  const byRef = new Map(groups.map((group) => [group.ref, group]));
  return weaknesses.flatMap((weakness) => {
    const evidence = [...new Set(weakness.refs)].flatMap((ref) => {
      const group = byRef.get(ref);
      return group ? [group] : [];
    });
    if (evidence.length === 0) return [];
    const segmentIds = [...new Set(evidence.flatMap((g) => (g.segmentId ? [g.segmentId] : [])))];
    const pages = [...new Set(evidence.flatMap((g) => g.pages))].sort((a, b) => a - b);
    return [{ label: weakness.label.trim(), detail: weakness.detail.trim(), segmentIds, pages }];
  });
}
