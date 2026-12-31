export interface BktParams {
  readonly pInit: number;
  readonly pLearn: number;
  readonly pSlip: number;
  readonly pGuess: number;
}

/**
 * Standard BKT update: Bayesian posterior followed by learning transition.
 */
export const updateKnowledge = (pKnow: number, isCorrect: boolean, params: BktParams): number => {
  const { pSlip, pGuess, pLearn } = params;
  const posterior = isCorrect
    ? (pKnow * (1 - pSlip)) / (pKnow * (1 - pSlip) + (1 - pKnow) * pGuess)
    : (pKnow * pSlip) / (pKnow * pSlip + (1 - pKnow) * (1 - pGuess));
  return posterior + (1 - posterior) * pLearn;
};