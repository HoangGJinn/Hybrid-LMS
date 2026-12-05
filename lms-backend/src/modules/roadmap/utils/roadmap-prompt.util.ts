import type { RoadmapTopic } from '../types/roadmap-topic.type.js';

export interface RoadmapPromptInput {
  readonly subjectCode: string;
  readonly subjectName: string;
  /** YYYY-MM-DD */
  readonly today: string;
  readonly horizonDays: number;
  readonly topics: readonly RoadmapTopic[];
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** Prompt chỉ chứa tên topic và số liệu mastery, không có thông tin định danh sinh viên. */
export function buildRoadmapPrompt(input: RoadmapPromptInput): string {
  const known = new Set(input.topics.map((t) => t.kcId));
  const data = input.topics.map((t) => ({
    kcId: t.kcId,
    name: t.name,
    description: t.description ?? undefined,
    mastery: t.pMastery === null ? null : round3(t.pMastery),
    level: t.level,
    attempts: t.attemptsCount,
    confident: t.confident,
    questionCount: t.questionCount,
    prerequisiteKcIds: t.prerequisiteKcIds.filter((id) => known.has(id)),
  }));
  return [
    `Hôm nay là ${input.today}. Hãy lập lộ trình học cho một sinh viên môn "${input.subjectName}" (${input.subjectCode}) trong ${input.horizonDays} ngày tới.`,
    '',
    'Dữ liệu từng knowledge component (mastery = xác suất thành thạo 0..1 theo BKT, null = chưa làm bài nào; confident=false nghĩa là mới làm ít câu nên số liệu chưa chắc chắn; questionCount = số câu hỏi đã duyệt có sẵn để luyện):',
    JSON.stringify(data),
    '',
    'Quy tắc:',
    '- level: weak (mastery < 0.4) cần học và ôn lại kỹ; developing (0.4 đến < 0.7) cần luyện thêm; strong (>= 0.7) đã vững; untouched chưa làm bài nào.',
    '- Chỉ dùng kcId có trong dữ liệu, mỗi kcId tối đa một bước. Mọi topic trong dữ liệu đều đã có ngân hàng câu hỏi.',
    '- Bước practice không được yêu cầu làm nhiều câu hơn questionCount của topic đó.',
    '- Bắt buộc có bước cho mọi topic weak, untouched và developing. Topic strong chỉ thêm một bước review ngắn khi còn thời gian, hoặc bỏ qua.',
    '- Nếu topic có prerequisiteKcIds chưa vững (mastery < 0.7 hoặc null) thì bước của topic tiên quyết phải có dueInDays nhỏ hơn hoặc bằng.',
    '- Ưu tiên topic weak trước (priorityScore cao, dueInDays sớm), sau đó untouched và developing, strong để cuối.',
    '- action: read = đọc lại tài liệu (untouched hoặc mastery < 0.25); practice = làm bài luyện tập (weak, developing); review = ôn nhanh (strong).',
    '- targetDifficulty từ 1 đến 5: mastery thấp bắt đầu ở 1-2, mastery cao hơn thì 3-5.',
    `- estMinutes từ 15 đến 90 phút mỗi bước; dueInDays từ 0 đến ${input.horizonDays}; không dồn quá 2 bước vào cùng một ngày.`,
    '- milestone: chia thành 2-4 giai đoạn có tên tiếng Việt ngắn (ví dụ "Tuần 1 – Củng cố nền tảng"); các bước cùng giai đoạn dùng đúng cùng một chuỗi, giai đoạn xếp theo thời gian.',
    '- reason: 1-2 câu tiếng Việt, nêu rõ mức thành thạo bằng phần trăm (ví dụ "Thành thạo 32%") hoặc "chưa làm bài nào".',
    '- activities: 2-4 hoạt động học cụ thể, ngắn gọn.',
    '- summary: 2-3 câu tiếng Việt tổng quan điểm mạnh, điểm yếu và hướng ưu tiên.',
  ].join('\n');
}
