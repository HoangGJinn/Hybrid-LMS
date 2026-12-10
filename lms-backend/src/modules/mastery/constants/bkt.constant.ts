import type { BktParams } from '../utils/bkt.util.js';

/**
 * Tham số BKT cơ bản, dùng chung cho mọi KC và đặt tay (không huấn luyện).
 * Cần giữ pSlip + pGuess < 1 để mô hình không suy biến (có test kiểm tra).
 */
export const BKT_PARAMS: BktParams = {
  pInit: 0.3,
  pLearn: 0.15,
  pSlip: 0.1,
  pGuess: 0.25,
};

/** Dưới ngưỡng này số lần làm thì mastery được coi là chưa chắc chắn. */
export const MIN_CONFIDENT_ATTEMPTS = 3;

/** Dưới mức này là "cần ôn", từ STRONG_FROM trở lên là "đã vững" (khớp với màn hình mastery ở frontend). */
export const WEAK_BELOW = 0.4;
export const STRONG_FROM = 0.7;