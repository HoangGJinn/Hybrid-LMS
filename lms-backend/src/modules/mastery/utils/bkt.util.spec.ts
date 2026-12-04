import { describe, expect, it } from 'vitest';
import { BKT_PARAMS } from '../constants/bkt.constant.js';
import { updateKnowledge } from './bkt.util.js';

describe('BKT params', () => {
  it('keeps slip + guess below 1 so the model does not degenerate', () => {
    expect(BKT_PARAMS.pSlip + BKT_PARAMS.pGuess).toBeLessThan(1);
  });
});

describe('updateKnowledge', () => {
  it('matches the worked example from p_init: correct 0.3 -> ~0.666, wrong 0.3 -> ~0.196', () => {
    expect(updateKnowledge(0.3, true, BKT_PARAMS)).toBeCloseTo(0.6657, 3);
    expect(updateKnowledge(0.3, false, BKT_PARAMS)).toBeCloseTo(0.1959, 3);
  });

  it('raises p_know on a correct answer and lowers it on a wrong one (before the learn step dominates)', () => {
    expect(updateKnowledge(0.5, true, BKT_PARAMS)).toBeGreaterThan(0.5);
    expect(updateKnowledge(0.5, false, BKT_PARAMS)).toBeLessThan(0.5);
  });

  it('stays within [0, 1] for any starting point and answer', () => {
    for (const p of [0, 0.01, 0.3, 0.5, 0.99, 1]) {
      for (const correct of [true, false]) {
        const next = updateKnowledge(p, correct, BKT_PARAMS);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(1);
      }
    }
  });

  it('converges towards mastery after a streak of correct answers', () => {
    let p = BKT_PARAMS.pInit;
    for (let i = 0; i < 8; i++) p = updateKnowledge(p, true, BKT_PARAMS);
    expect(p).toBeGreaterThan(0.95);
  });

  it('depends on the order of answers', () => {
    const run = (answers: boolean[]) => answers.reduce((p, a) => updateKnowledge(p, a, BKT_PARAMS), BKT_PARAMS.pInit);
    expect(run([false, true])).not.toBeCloseTo(run([true, false]), 3);
  });
});