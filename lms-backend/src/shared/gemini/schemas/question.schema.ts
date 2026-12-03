import { z } from 'zod';

export const QuestionOptionSchema = z.object({
  text: z.string().min(1).describe('Nội dung đáp án'),
  isCorrect: z.boolean(),
});

export const GeneratedQuestionSchema = z.object({
  content: z.string().min(5).describe('Nội dung câu hỏi'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
  options: z.array(QuestionOptionSchema).min(2).max(6),
  explanation: z.string().describe('Giải thích vì sao đáp án đúng'),
}).refine((q) => q.options.filter((o) => o.isCorrect).length === 1, {
  message: 'Mỗi câu hỏi phải có đúng 1 đáp án đúng',
});

export const GeneratedQuestionsSchema = z.object({
  questions: z.array(GeneratedQuestionSchema).min(1).max(20),
});
export type GeneratedQuestions = z.infer<typeof GeneratedQuestionsSchema>;
