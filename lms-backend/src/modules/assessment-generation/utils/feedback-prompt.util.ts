import type { MasteryLevelKey } from '../../mastery/utils/mastery-level.util.js';
import type { EvidenceGroup, FeedbackTrend } from './feedback-evidence.util.js';

export interface FeedbackPromptInput {
  readonly topicName: string;
  /** p_know của BKT sau các câu vừa làm; null khi chưa có. */
  readonly pMastery: number | null;
  readonly level: MasteryLevelKey | null;
  readonly answeredCount: number;
  readonly correctCount: number;
  readonly trend: FeedbackTrend;
  readonly groups: readonly EvidenceGroup[];
  /** Tên các điểm yếu của lần nhận xét trước, để Gemini nói rõ điểm nào đã khắc phục. */
  readonly previousWeakPoints: readonly string[];
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** Prompt chỉ có số liệu đã tính sẵn và vài câu sai tiêu biểu theo nhóm, không gửi cả bài làm hay định danh sinh viên. */
export function buildFeedbackPrompt(input: FeedbackPromptInput): string {
  const stats = {
    answered: input.answeredCount,
    correct: input.correctCount,
    accuracy: input.answeredCount === 0 ? 0 : round3(input.correctCount / input.answeredCount),
    trend: input.trend,
    mastery: input.pMastery === null ? null : round3(input.pMastery),
    level: input.level,
  };
  const groups = input.groups.map((g) => ({
    ref: g.ref,
    section: g.heading ?? undefined,
    pages: g.pages.length > 0 ? g.pages : undefined,
    wrongCount: g.wrongCount,
    total: g.total,
    wrongQuestions: g.wrongQuestions,
  }));
  return [
    `Hãy nhận xét kết quả ôn tập của một sinh viên ở chương "${input.topicName}" (mỗi chương là một tài liệu PDF).`,
    '',
    'Số liệu đã tính sẵn (không tính lại; mastery là xác suất thành thạo 0..1 theo BKT, trend so sánh nửa sau với nửa đầu):',
    JSON.stringify(stats),
    '',
    'Nhóm bằng chứng: mỗi nhóm là một đoạn của tài liệu có câu sai (wrongCount sai trên total câu), kèm vài câu sai tiêu biểu (chosen = đáp án sinh viên chọn, correct = đáp án đúng):',
    JSON.stringify(groups),
    '',
    input.previousWeakPoints.length > 0
      ? `Điểm yếu đã ghi nhận ở lần nhận xét trước: ${JSON.stringify(input.previousWeakPoints)}`
      : 'Đây là lần nhận xét đầu tiên của chương này.',
    '',
    'Quy tắc:',
    '- Chỉ dựa vào dữ liệu trên, không bịa thêm nội dung chương hay câu hỏi.',
    input.groups.length > 0
      ? '- weaknesses: 1-4 điểm yếu cụ thể (không chỉ nói "yếu chương này"); mỗi điểm phải có refs là mã nhóm bằng chứng (g1, g2, ...) làm căn cứ, một điểm có thể gộp nhiều nhóm cùng nguyên nhân.'
      : '- Sinh viên không sai câu nào: weaknesses là mảng rỗng, hãy ghi nhận kết quả tốt và gợi ý cách nâng cao hơn.',
    '- Nếu một điểm yếu của lần trước không còn xuất hiện trong dữ liệu, nêu là đã cải thiện trong overallComment hoặc strengths.',
    '- strengths: chỉ nêu khi có căn cứ (tỷ lệ đúng cao, xu hướng cải thiện); có thể để mảng rỗng.',
    '- suggestions: 1-5 hành động cụ thể cho lần ôn sau, nhắc tên mục hoặc số trang nếu dữ liệu có.',
    '- performanceLevel: WEAK (accuracy < 0.4), AVERAGE (0.4 đến < 0.65), GOOD (0.65 đến < 0.85), EXCELLENT (>= 0.85); có thể lệch một bậc nếu trend rất rõ.',
    '- Không nhắc tổng số câu đã làm, số câu đúng/sai hay tỷ lệ phần trăm trong nhận xét; nói về mức độ nắm kiến thức thay vì con số.',
    '- Không tự nhận là AI hay nhắc tên mô hình; xưng hô trực tiếp với sinh viên.',
    '- Viết tiếng Việt, giọng khích lệ, ngắn gọn.',
  ].join('\n');
}
