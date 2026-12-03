import { describe, expect, it } from 'vitest';
import { pickRandom, scoreOutOfScale } from './quiz-session.util.js';

describe('pickRandom', () => {
  it('returns distinct items and never more than asked', () => {
    const picked = pickRandom([1, 2, 3, 4, 5, 6], 4);
    expect(picked).toHaveLength(4);
    expect(new Set(picked).size).toBe(4);
  });

  it('returns everything when the pool is smaller than the count', () => {
    expect(pickRandom([1, 2, 3], 10).sort()).toEqual([1, 2, 3]);
  });

  it('does not mutate the input', () => {
    const pool = [1, 2, 3, 4];
    pickRandom(pool, 2);
    expect(pool).toEqual([1, 2, 3, 4]);
  });
});

describe('scoreOutOfScale', () => {
  it('scales to 10 and rounds to 2 decimals', () => {
    expect(scoreOutOfScale(7, 10)).toBe(7);
    expect(scoreOutOfScale(1, 3)).toBe(3.33);
    expect(scoreOutOfScale(2, 3)).toBe(6.67);
  });

  it('is 0 for an empty quiz or no correct answers', () => {
    expect(scoreOutOfScale(0, 0)).toBe(0);
    expect(scoreOutOfScale(0, 5)).toBe(0);
  });
});