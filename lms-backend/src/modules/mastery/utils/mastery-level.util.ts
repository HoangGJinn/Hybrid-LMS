import { STRONG_FROM, WEAK_BELOW } from '../constants/bkt.constant.js';

export type MasteryLevelKey = 'weak' | 'developing' | 'strong';

export const masteryLevelOf = (pMastery: number): MasteryLevelKey =>
  pMastery >= STRONG_FROM ? 'strong' : pMastery >= WEAK_BELOW ? 'developing' : 'weak';