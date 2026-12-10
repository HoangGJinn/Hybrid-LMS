import { describe, expect, it } from 'vitest';
import { masteryLevelOf } from './mastery-level.util.js';

describe('masteryLevelOf', () => {
  it('uses the 40% and 70% boundaries', () => {
    expect(masteryLevelOf(0.39)).toBe('weak');
    expect(masteryLevelOf(0.4)).toBe('developing');
    expect(masteryLevelOf(0.69)).toBe('developing');
    expect(masteryLevelOf(0.7)).toBe('strong');
  });
});