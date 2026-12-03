import { QUIZ_SCORE_SCALE } from '../constants/quiz-session.constant.js';
import { shuffle } from './question-draft.util.js';

/** Bốc ngẫu nhiên tối đa `count` phần tử không trùng; ít hơn thì lấy hết. */
export const pickRandom = <T>(items: readonly T[], count: number, random: () => number = Math.random): T[] =>
  shuffle(items, random).slice(0, Math.max(0, count));

/** Điểm trên thang 10, làm tròn 2 chữ số; 0 câu thì 0 điểm. */
export const scoreOutOfScale = (correct: number, total: number): number =>
  total <= 0 ? 0 : Math.round((correct / total) * QUIZ_SCORE_SCALE * 100) / 100;