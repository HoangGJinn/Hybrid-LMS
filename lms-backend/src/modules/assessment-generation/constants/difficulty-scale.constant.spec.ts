import { describe, expect, it } from 'vitest';
import { BloomLevel } from '../enums/bloom-level.enum.js';
import { bloomForDifficulty, isValidDifficulty } from './difficulty-scale.constant.js';

describe('difficulty scale', () => {
  it('maps each level to its default Bloom level', () => {
    expect([1, 2, 3, 4, 5].map((d) => bloomForDifficulty(d))).toEqual([
      BloomLevel.REMEMBER,
      BloomLevel.UNDERSTAND,
      BloomLevel.UNDERSTAND,
      BloomLevel.APPLY,
      BloomLevel.ANALYZE,
    ]);
  });

  it('keeps a proposed Bloom level only when it fits the difficulty', () => {
    expect(bloomForDifficulty(2, BloomLevel.REMEMBER)).toBe(BloomLevel.REMEMBER);
    expect(bloomForDifficulty(5, BloomLevel.REMEMBER)).toBe(BloomLevel.ANALYZE);
  });

  it('accepts only integers from 1 to 5', () => {
    expect([0, 1, 5, 6, 2.5].map(isValidDifficulty)).toEqual([false, true, true, false, false]);
  });
});
