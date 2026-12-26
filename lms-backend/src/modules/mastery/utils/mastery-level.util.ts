import { STRONG_FROM, WEAK_BELOW } from '../constants/bkt.constant.js';

export type MasteryLevelKey = 'weak' | 'developing' | 'strong';

export const masteryLevelOf = (pMastery: number): MasteryLevelKey => {
  if (pMastery >= STRONG_FROM) return 'strong';
  if (pMastery >= WEAK_BELOW) return 'developing';
  return 'weak';
};