/** Số câu đã trả lời mới (tính từ lần nhận xét trước) của một topic để sinh nhận xét; đổi bằng QUIZ_FEEDBACK_MIN_ANSWERS. */
export const DEFAULT_FEEDBACK_MIN_ANSWERS = 10;
/** Một lần nộp bài ôn tổng hợp chỉ nhận xét tối đa chừng này topic (ưu tiên topic sai nhiều nhất) để giới hạn số lần gọi Gemini. */
export const FEEDBACK_MAX_TOPICS_PER_FINISH = 3;
/** Số nhóm bằng chứng (đoạn tài liệu có câu sai) tối đa đưa vào prompt. */
export const FEEDBACK_MAX_EVIDENCE_GROUPS = 5;
/** Tổng số câu sai tiêu biểu tối đa đưa vào prompt. */
export const FEEDBACK_MAX_WRONG_QUESTIONS = 8;
/** Cắt đề bài, đáp án và giải thích để prompt gọn. */
export const FEEDBACK_MAX_TEXT_CHARS = 280;
/** Số trang tối đa liệt kê cho một đoạn tài liệu. */
export const FEEDBACK_MAX_PAGES_PER_SEGMENT = 10;
/** Số câu tối thiểu mỗi nửa để so sánh xu hướng; ít hơn thì không kết luận. */
export const FEEDBACK_MIN_ANSWERS_FOR_TREND = 6;
/** Chênh lệch tỷ lệ đúng giữa nửa sau và nửa đầu để coi là tiến bộ/sa sút. */
export const FEEDBACK_TREND_DELTA = 0.15;

/** Đọc ngưỡng từ env, sai hoặc nhỏ hơn 1 thì dùng mặc định. */
export function resolveFeedbackMinAnswers(raw: string | undefined = process.env.QUIZ_FEEDBACK_MIN_ANSWERS): number {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 ? value : DEFAULT_FEEDBACK_MIN_ANSWERS;
}
