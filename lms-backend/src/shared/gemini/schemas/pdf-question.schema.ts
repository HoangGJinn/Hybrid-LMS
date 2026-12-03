// import { z } from 'zod';

// export const PDF_QUESTION_TYPES = ['MULTIPLE_CHOICE', 'CODE_FILL'] as const;
// export const PDF_BLOOM_LEVELS = ['remember', 'understand', 'apply', 'analyze'] as const;

// export const PdfQuestionOptionSchema = z.object({
//   text: z.string().min(1).describe('Nội dung đáp án (với điền khuyết code: đoạn code điền vào chỗ trống)'),
//   isCorrect: z.boolean(),
// });

// /**
//  * Schema chỉ kiểm tra hình dạng dữ liệu. Các luật nghiệp vụ (đúng 1 đáp án đúng, đúng 1 chỗ trống,
//  * trang nằm trong file) được kiểm tra từng câu ở phía server để một câu lỗi không làm hỏng cả lô.
//  */
// export const PdfGeneratedQuestionSchema = z.object({
//   type: z.enum(PDF_QUESTION_TYPES).describe('MULTIPLE_CHOICE: trắc nghiệm; CODE_FILL: điền khuyết code'),
//   difficulty: z.number().int().min(1).max(5).describe('Độ khó 1-5 theo thang đã cho'),
//   bloom: z.enum(PDF_BLOOM_LEVELS).describe('Mức Bloom tương ứng với độ khó'),
//   stem: z.string().min(5).describe('Đề bài / câu hỏi'),
//   codeSnippet: z
//     .string()
//     .describe('Với CODE_FILL: đoạn code có đúng một chỗ trống ghi là ____. Với MULTIPLE_CHOICE: chuỗi rỗng'),
//   codeLanguage: z.string().describe('Ngôn ngữ của codeSnippet (java, python, sql, c, cpp, javascript...). Rỗng nếu không có code'),
//   options: z.array(PdfQuestionOptionSchema).length(4).describe('Đúng 4 đáp án, đúng 1 đáp án đúng'),
//   explanation: z.string().min(1).describe('Giải thích vì sao đáp án đúng'),
//   distractorNotes: z.string().describe('Vì sao các đáp án sai nghe hợp lý (cho giảng viên)'),
//   pageFrom: z.number().int().min(1).describe('Trang đầu của đoạn nguồn, tính theo thứ tự trang trong file (trang đầu = 1)'),
//   pageTo: z.number().int().min(1).describe('Trang cuối của đoạn nguồn'),
//   sourceQuote: z.string().min(1).describe('Trích nguyên văn ngắn (tối đa 25 từ) từ tài liệu làm căn cứ cho câu hỏi'),
// });

// export const GeneratedPdfQuestionsSchema = z.object({
//   questions: z.array(PdfGeneratedQuestionSchema).min(1).max(20),
// });

// export type PdfGeneratedQuestion = z.infer<typeof PdfGeneratedQuestionSchema>;
// export type GeneratedPdfQuestions = z.infer<typeof GeneratedPdfQuestionsSchema>;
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