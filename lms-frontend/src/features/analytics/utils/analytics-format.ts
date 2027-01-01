import type { AnalyticsThresholds } from '../types/analytics.types';

/** Route of the overview, or of one class when `classId` is given. */
export const analyticsPath = (classId?: string): string =>
  classId ? `/lecturer/analytics/${classId}` : '/lecturer/analytics';

/** `0.574` -> `"57%"`; `null` (no data) -> `"-"`. */
export const formatPercent = (ratio: number | null): string =>
  ratio === null ? '-' : `${Math.round(ratio * 100)}%`;

export type DeltaTone = 'up' | 'down' | 'flat';

export interface DeltaView {
  label: string;
  tone: DeltaTone;
}

/** `0.04` -> `+4 pts`, `-0.05` -> `-5 pts`; `null` (no history) -> `null`, so the caller renders nothing. */
export const formatDelta = (delta: number | null): DeltaView | null => {
  if (delta === null) return null;
  const pts = Math.round(delta * 100);
  if (pts === 0) return { label: '0 pts', tone: 'flat' };
  return pts > 0
    ? { label: `+${pts} pts`, tone: 'up' }
    : { label: `${pts} pts`, tone: 'down' };
};

/** Same cut-offs as `masteryTone`: strong ≥ 70%, developing ≥ 40%, otherwise weak. */
export const masteryLabel = (ratio: number | null): string => {
  if (ratio === null) return 'No data yet';
  if (ratio >= 0.7) return 'Strong';
  if (ratio >= 0.4) return 'Developing';
  return 'Weak';
};

/** Text colour that matches the bar colour from `masteryTone`. */
export const masteryTextTone = (ratio: number | null): string => {
  if (ratio === null) return 'text-muted-foreground';
  if (ratio >= 0.7) return 'text-emerald-700';
  if (ratio >= 0.4) return 'text-amber-700';
  return 'text-destructive';
};

/** "Below 40% in a class", built from the API thresholds so the copy cannot drift from the rule. */
export const atRiskHint = (t: AnalyticsThresholds): string =>
  `Below ${Math.round(t.studentAtRisk * 100)}% in a class`;

export const needsAttentionHint = (t: AnalyticsThresholds): string =>
  `Average below ${Math.round(t.classNeedsAttention * 100)}%`;

/** "active today" / "last active 9 days ago" / "never active". */
export const formatLastActive = (daysInactive: number | null): string => {
  if (daysInactive === null) return 'never active';
  if (daysInactive === 0) return 'active today';
  return `last active ${daysInactive} ${daysInactive === 1 ? 'day' : 'days'} ago`;
};

/** "Trần Minh Khoa" -> "TK" (first letter of the first and last word). */
export const initials = (fullName: string): string => {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
};