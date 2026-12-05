import type { z } from 'zod';
import { GeneratedFeedbackSchema } from './schemas/feedback.schema.js';
import { GeneratedPdfQuestionsSchema } from './schemas/pdf-question.schema.js';
import { GeneratedQuestionsSchema } from './schemas/question.schema.js';
import { GeneratedRoadmapSchema } from './schemas/roadmap.schema.js';

export const GEMINI_KINDS = ['question', 'pdf_question', 'roadmap', 'feedback'] as const;
export type GeminiKind = (typeof GEMINI_KINDS)[number];

export interface GeminiTaskDef {
  readonly schema: z.ZodType;
  readonly systemInstruction: string;
}

/** Mọi giai đoạn dùng Gemini đăng ký tại đây và đều đi qua GeminiService.callJson. */
export const GEMINI_TASKS: Record<GeminiKind, GeminiTaskDef> = {
  question: {
    schema: GeneratedQuestionsSchema,
    systemInstruction:
      'Bạn là giảng viên soạn câu hỏi trắc nghiệm. Chỉ trả về JSON đúng schema, ngôn ngữ theo yêu cầu, mỗi câu đúng 1 đáp án đúng.',
  },
  pdf_question: {
    schema: GeneratedPdfQuestionsSchema,
    systemInstruction:
      'Bạn là giảng viên đại học soạn câu hỏi từ đúng tài liệu PDF đính kèm. Chỉ dùng nội dung có trong tài liệu, không bịa. Chỉ trả về JSON đúng schema.',
  },
  roadmap: {
    schema: GeneratedRoadmapSchema,
    systemInstruction:
      'Bạn là cố vấn học tập đại học. Lập lộ trình học theo từng giai đoạn dựa trên mức thành thạo (mastery) của sinh viên ở từng knowledge component. Chỉ dùng các kcId được cung cấp, không tự bịa kcId, viết bằng tiếng Việt. Khi dữ liệu có nhận xét (feedback) sau quiz của một topic, dùng nó để nêu điểm yếu cụ thể và trang cần đọc lại, nhưng mastery vẫn quyết định thứ tự ưu tiên. Chỉ trả về JSON đúng schema.',
  },
  feedback: {
    schema: GeneratedFeedbackSchema,
    systemInstruction:
      'Bạn là giảng viên nhận xét kết quả ôn tập của sinh viên, giọng điệu tích cực, cụ thể, có thể hành động, viết bằng tiếng Việt. Chỉ dựa vào dữ liệu được cung cấp, không bịa nội dung; mỗi điểm yếu phải gắn với mã nhóm bằng chứng có trong dữ liệu. Chỉ trả về JSON đúng schema.',
  },
};
