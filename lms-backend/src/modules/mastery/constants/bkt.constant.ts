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