import { z } from 'zod';

/** Khớp các trường của RoadmapItem (kcId, reason, priorityScore, dueDate) nhưng không đụng DB. */
export const RoadmapItemSchema = z.object({
  kcId: z.string().min(1).describe('ID knowledge component lấy từ dữ liệu đầu vào'),
  reason: z.string().describe('Lý do cần ôn tập'),
  priorityScore: z.number().min(0).max(100).describe('Điểm ưu tiên 0-100'),
  dueInDays: z.number().int().min(0).max(365).describe('Số ngày kể từ hôm nay cần hoàn thành'),
  activities: z.array(z.string()).max(5).describe('Hoạt động học gợi ý'),
});

export const GeneratedRoadmapSchema = z.object({
  summary: z.string(),
  items: z.array(RoadmapItemSchema).min(1).max(30),
});
export type GeneratedRoadmap = z.infer<typeof GeneratedRoadmapSchema>;
