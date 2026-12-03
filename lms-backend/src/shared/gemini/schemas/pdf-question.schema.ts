
import { z } from 'zod';

export const PDF_QUESTION_TYPES = ['MULTIPLE_CHOICE', 'CODE_FILL'] as const;
export const PDF_BLOOM_LEVELS = ['remember', 'understand', 'apply', 'analyze'] as const;

export const PdfQuestionOptionSchema = z.object({
  text: z.string(),
  isCorrect: z.boolean(),
});

export const PdfGeneratedQuestionSchema = z.object({
  type: z.enum(PDF_QUESTION_TYPES),
  difficulty: z.number(),
  bloom: z.enum(PDF_BLOOM_LEVELS),
  stem: z.string(),
  codeSnippet: z.string(),
  codeLanguage: z.string(),
  options: z.array(PdfQuestionOptionSchema),
  explanation: z.string(),
  distractorNotes: z.string(),
  pageFrom: z.number(),
  pageTo: z.number(),
  sourceQuote: z.string(),
});

export const GeneratedPdfQuestionsSchema = z.object({
  questions: z.array(PdfGeneratedQuestionSchema),
});

export type PdfGeneratedQuestion = z.infer<typeof PdfGeneratedQuestionSchema>;
export type GeneratedPdfQuestions = z.infer<typeof GeneratedPdfQuestionsSchema>;