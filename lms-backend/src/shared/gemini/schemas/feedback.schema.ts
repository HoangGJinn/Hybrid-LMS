import { z } from 'zod';

export const FEEDBACK_LEVELS = ['WEAK', 'AVERAGE', 'GOOD', 'EXCELLENT'] as const;

/** Một điểm yếu cụ thể trong chương; `refs` là mã nhóm bằng chứng do hệ thống đặt (g1, g2, ...). */
export const FeedbackWeaknessSchema = z.object({
  label: z.string().describe('Tên điểm yếu cụ thể, ngắn gọn (ví dụ "Phân biệt stack và queue")'),
  detail: z.string().describe('1-2 câu giải thích sinh viên đang hiểu sai hoặc thiếu điều gì'),
  refs: z.array(z.string()).describe('Mã nhóm bằng chứng (g1, g2, ...) lấy đúng từ dữ liệu đầu vào'),
});

export const GeneratedFeedbackSchema = z.object({
  overallComment: z.string().describe('Nhận xét tổng quan 2-3 câu về kết quả ôn tập chương này'),
  strengths: z.array(z.string()).max(5).describe('Điểm sinh viên đã nắm tốt'),
  weaknesses: z.array(FeedbackWeaknessSchema).max(4).describe('Điểm yếu cụ thể, mỗi điểm gắn với nhóm bằng chứng'),
  suggestions: z.array(z.string()).min(1).max(5).describe('Gợi ý hành động cụ thể cho lần ôn tiếp theo'),
  performanceLevel: z.enum(FEEDBACK_LEVELS),
});
export type GeneratedFeedback = z.infer<typeof GeneratedFeedbackSchema>;
export type GeneratedFeedbackWeakness = z.infer<typeof FeedbackWeaknessSchema>;
