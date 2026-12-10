import type { GeminiKind } from './gemini.tasks.js';

/** Prompt tổng hợp (không có dữ liệu thật) dùng cho nút "Thử" trong trang admin. */
export const SAMPLE_PROMPTS: Record<GeminiKind, string> = {
  question:
    'Tạo 2 câu hỏi trắc nghiệm tiếng Việt về chủ đề "Vòng lặp for trong Java", độ khó EASY và MEDIUM, 4 đáp án mỗi câu.',
  pdf_question:
    'Không có PDF đính kèm (chỉ để thử kết nối). Tạo 1 câu hỏi trắc nghiệm độ khó 1 về vòng lặp for trong Java, pageFrom=1, pageTo=1.',
  roadmap:
    'Lập lộ trình ôn tập 7 ngày cho các knowledge component sau (điểm thành thạo thấp = ưu tiên cao): ' +
    '[{"kcId":"kc-demo-1","name":"Vòng lặp","mastery":0.3},{"kcId":"kc-demo-2","name":"Mảng","mastery":0.55},{"kcId":"kc-demo-3","name":"Hàm","mastery":0.8}].',
  feedback:
    'Viết nhận xét cho một sinh viên giả định: bài kiểm tra 20 câu, đúng 12 câu; mạnh phần biến và kiểu dữ liệu, yếu phần vòng lặp lồng nhau.',
};
