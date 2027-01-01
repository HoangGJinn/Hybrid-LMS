import type { BktParams } from '../utils/bkt.util.js';

/**
 * Shared static BKT parameters applied across all KCs.
 * Must satisfy pSlip + pGuess < 1 to avoid degeneracy.
 */
export const BKT_PARAMS: BktParams = {
  pInit: 0.3,
  pLearn: 0.15,
  pSlip: 0.1,
  pGuess: 0.25,
};

/** Minimum attempts required before mastery estimate is considered reliable. */
export const MIN_CONFIDENT_ATTEMPTS = 3;

/** Thresholds matching frontend mastery status bands. */
export const WEAK_BELOW = 0.4;
export const STRONG_FROM = 0.7;