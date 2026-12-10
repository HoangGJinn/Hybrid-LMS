import { z } from 'zod';

export const ROADMAP_ACTIONS = ['read', 'practice', 'review'] as const;

/**
 * Khớp các trường của RoadmapItem nhưng không đụng DB.
 * Giới hạn số (0-100, 1-5, ...) không đưa vào responseSchema của Gemini; roadmap-normalize.util kẹp lại sau khi nhận kết quả.
 */
export const RoadmapItemSchema = z.object({
  kcId: z.string().min(1).describe('ID knowledge component lấy đúng từ dữ liệu đầu vào'),
  reason: z.string().describe('Lý do cần học chủ đề này, nêu mức thành thạo hiện tại (1-2 câu)'),
  priorityScore: z.number().describe('Điểm ưu tiên 0-100, mức thành thạo càng thấp càng cao'),
  dueInDays: z.number().describe('Số ngày kể từ hôm nay cần hoàn thành bước này'),
  action: z.enum(ROADMAP_ACTIONS).describe('read = đọc lại tài liệu, practice = làm bài luyện tập, review = ôn nhanh'),
  targetDifficulty: z.number().describe('Độ khó mục tiêu của câu luyện tập, từ 1 (dễ) đến 5 (khó)'),
  estMinutes: z.number().describe('Thời gian học dự kiến của bước này, tính bằng phút'),
  milestone: z
    .string()
    .describe('Tên giai đoạn của bước này; các bước cùng giai đoạn dùng đúng cùng một chuỗi'),
  activities: z.array(z.string()).describe('2-4 hoạt động học cụ thể, ngắn gọn'),
});

export const GeneratedRoadmapSchema = z.object({
  summary: z.string().describe('Tổng quan 2-3 câu về điểm mạnh, điểm yếu và hướng ưu tiên'),
  items: z.array(RoadmapItemSchema).min(1).max(30),
});
export type GeneratedRoadmap = z.infer<typeof GeneratedRoadmapSchema>;
export type GeneratedRoadmapItem = z.infer<typeof RoadmapItemSchema>;
