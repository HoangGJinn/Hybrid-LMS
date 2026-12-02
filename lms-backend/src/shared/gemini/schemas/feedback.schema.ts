import { z } from 'zod';

export const GeneratedFeedbackSchema = z.object({
  overallComment: z.string().describe('Nhận xét tổng quan'),
  strengths: z.array(z.string()).max(5),
  weaknesses: z.array(z.string()).max(5),
  suggestions: z.array(z.string()).min(1).max(5),
  performanceLevel: z.enum(['WEAK', 'AVERAGE', 'GOOD', 'EXCELLENT']),
});
export type GeneratedFeedback = z.infer<typeof GeneratedFeedbackSchema>;
