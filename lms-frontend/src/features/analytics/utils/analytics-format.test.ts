import { describe, expect, it } from 'vitest';
import {
  analyticsPath,
  atRiskHint,
  formatDelta,
  formatLastActive,
  formatPercent,
  initials,
  masteryLabel,
  needsAttentionHint,
} from './analytics-format';

describe('analytics-format', () => {
  it('builds the overview and class paths', () => {
    expect(analyticsPath()).toBe('/lecturer/analytics');
    expect(analyticsPath('abc')).toBe('/lecturer/analytics/abc');
  });

  it('formats ratios as whole percents and null as a dash', () => {
    expect(formatPercent(0.574)).toBe('57%');
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(null)).toBe('—');
  });

  it('formats the 7-day delta', () => {
    expect(formatDelta(0.04)).toEqual({ label: '+4 pts', tone: 'up' });
    expect(formatDelta(-0.05)).toEqual({ label: '-5 pts', tone: 'down' });
    expect(formatDelta(0.004)).toEqual({ label: '0 pts', tone: 'flat' });
    expect(formatDelta(null)).toBeNull();
  });

  it('labels mastery with the same cut-offs as the bar colour', () => {
    expect(masteryLabel(0.7)).toBe('Strong');
    expect(masteryLabel(0.57)).toBe('Developing');
    expect(masteryLabel(0.39)).toBe('Weak');
    expect(masteryLabel(null)).toBe('No data yet');
  });

  it('builds the tile hints from the API thresholds', () => {
    const t = { studentAtRisk: 0.4, classNeedsAttention: 0.55 };
    expect(atRiskHint(t)).toBe('Below 40% in a class');
    expect(needsAttentionHint(t)).toBe('Average below 55%');
  });

  it('describes last activity', () => {
    expect(formatLastActive(null)).toBe('never active');
    expect(formatLastActive(0)).toBe('active today');
    expect(formatLastActive(1)).toBe('last active 1 day ago');
    expect(formatLastActive(9)).toBe('last active 9 days ago');
  });

  it('takes initials from the first and last word', () => {
    expect(initials('Trần Minh Khoa')).toBe('TK');
    expect(initials('Hà')).toBe('H');
    expect(initials('  ')).toBe('?');
  });
});