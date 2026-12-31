import { QUIZ_SCORE_SCALE } from '../constants/quiz-session.constant.js';
import { shuffle } from './question-draft.util.js';

export const pickRandom = <T>(items: readonly T[], count: number, random: () => number = Math.random): T[] =>
  shuffle(items, random).slice(0, Math.max(0, count));

export const scoreOutOfScale = (correct: number, total: number): number =>
  total <= 0 ? 0 : Math.round((correct / total) * QUIZ_SCORE_SCALE * 100) / 100;