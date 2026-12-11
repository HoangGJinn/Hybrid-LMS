import { DIFFICULTY_SCALE } from '../constants/difficulty-scale.constant.js';
import { QuestionType } from '../enums/question-type.enum.js';

export interface GenerationPlanItem {
  readonly type: QuestionType;
  readonly difficulty: number;
}

const TYPE_LABEL: Readonly<Record<QuestionType, string>> = {
  [QuestionType.MULTIPLE_CHOICE]: 'MULTIPLE_CHOICE (trắc nghiệm)',
  [QuestionType.CODE_FILL]: 'CODE_FILL (điền khuyết code)',
};

/** Kế hoạch từng câu (loại + độ khó), luân phiên đều qua mọi tổ hợp để mô hình bám sát yêu cầu. */
export const buildGenerationPlan = (
  total: number,
  types: readonly QuestionType[],
  difficulties: readonly number[],
): GenerationPlanItem[] => {
  const combos = difficulties.flatMap((difficulty) => types.map((type) => ({ type, difficulty })));
  return Array.from({ length: total }, (_, i) => combos[i % combos.length]);
};

export const buildGenerationPrompt = (input: {
  plan: readonly GenerationPlanItem[];
  topicName?: string;
  pageCount: number;
}): string => {
  const scale = DIFFICULTY_SCALE.map(
    (d) => `- Độ khó ${d.level} (${d.label}): ${d.questionForm}.`,
  ).join('\n');
  const plan = input.plan
    .map((p, i) => `${i + 1}. type=${p.type === QuestionType.CODE_FILL ? 'CODE_FILL' : 'MULTIPLE_CHOICE'}, difficulty=${p.difficulty}`)
    .join('\n');
  const types = [...new Set(input.plan.map((p) => p.type))].map((t) => `- ${TYPE_LABEL[t]}`).join('\n');
  return [
    `Hãy soạn đúng ${input.plan.length} câu hỏi từ tài liệu PDF đính kèm (${input.pageCount} trang)${
      input.topicName ? `, chủ đề "${input.topicName}"` : ''
    }.`,
    '',
    'Kế hoạch từng câu (giữ đúng thứ tự, loại và độ khó):',
    plan,
    '',
    'Loại câu hỏi được dùng:',
    types,
    '',
    'Thang độ khó (đồng thời là mức Bloom, đặt bloom = remember/understand/apply/analyze tương ứng):',
    scale,
    '',
    'Quy tắc chung:',
    '- Chỉ dùng kiến thức có trong tài liệu; không bịa. Viết cùng ngôn ngữ với tài liệu.',
    '- Mỗi câu có đúng 4 đáp án, đúng 1 đáp án đúng. Đáp án sai phải hợp lý, không dùng "tất cả đều đúng/sai".',
    '- Các câu không được trùng ý nhau; trải đều qua các phần của tài liệu.',
    '- pageFrom/pageTo là số thứ tự trang trong file PDF (trang đầu tiên của file = 1, không phải số in trên trang).',
    '- sourceQuote là trích NGUYÊN VĂN ngắn (tối đa 25 từ) từ đúng các trang đó.',
    '- distractorNotes: giải thích ngắn vì sao từng đáp án sai nghe hợp lý.',
    '',
    'Quy tắc riêng cho CODE_FILL:',
    '- stem mô tả chỗ trống cần điền làm gì; codeSnippet là đoạn code lấy từ/bám sát tài liệu, chứa ĐÚNG MỘT chỗ trống viết là ____.',
    '- codeLanguage là ngôn ngữ lập trình (java, python, sql, c, cpp, javascript...).',
    '- 4 đáp án là 4 đoạn code ngắn điền vào chỗ trống; chỉ 1 đoạn làm code chạy đúng ý đề.',
    'Với MULTIPLE_CHOICE đặt codeSnippet và codeLanguage là chuỗi rỗng.',
  ].join('\n');
};
