export interface BktParams {
  /** Xác suất đã biết từ đầu. */
  readonly pInit: number;
  /** Xác suất học được sau mỗi lần làm. */
  readonly pLearn: number;
  /** Đã biết nhưng làm sai. */
  readonly pSlip: number;
  /** Chưa biết nhưng đoán đúng. */
  readonly pGuess: number;
}

/**
 * Cập nhật p_know sau một câu trả lời (BKT cơ bản): hiệu chỉnh theo Bayes rồi cộng xác suất vừa học được.
 * Không có yếu tố quên, và độ khó câu hỏi không ảnh hưởng mức tăng giảm.
 */
export const updateKnowledge = (pKnow: number, isCorrect: boolean, params: BktParams): number => {
  const { pSlip, pGuess, pLearn } = params;
  const posterior = isCorrect
    ? (pKnow * (1 - pSlip)) / (pKnow * (1 - pSlip) + (1 - pKnow) * pGuess)
    : (pKnow * pSlip) / (pKnow * pSlip + (1 - pKnow) * (1 - pGuess));
  return posterior + (1 - posterior) * pLearn;
};