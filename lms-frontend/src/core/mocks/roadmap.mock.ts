import type {
  RoadmapItem,
  SubjectRoadmap,
  SubjectTopicMastery,
  TopicLevel,
} from '@features/roadmap';

const levelOf = (p: number | null): TopicLevel =>
  p === null ? 'untouched' : p >= 0.7 ? 'strong' : p >= 0.4 ? 'developing' : 'weak';

const topic = (
  kcId: string,
  name: string,
  pMastery: number | null,
  attemptsCount: number,
  questionCount: number,
): SubjectTopicMastery => ({
  kcId,
  name,
  pMastery,
  attemptsCount,
  level: levelOf(pMastery),
  questionCount,
});

const step = (
  id: string,
  t: SubjectTopicMastery,
  over: Partial<RoadmapItem>,
): RoadmapItem => ({
  id,
  kcId: t.kcId,
  kcName: t.name,
  reason: null,
  priorityScore: 50,
  dueDate: null,
  status: 'PENDING',
  action: 'practice',
  milestone: null,
  estMinutes: 30,
  targetDifficulty: 2,
  activities: [],
  segmentIds: [],
  orderIndex: 0,
  masteryAtGeneration: t.pMastery,
  currentMastery: t.pMastery,
  ...over,
});

const dayFromNow = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const dsTopics = [
  topic('kc-1', 'Mảng và danh sách liên kết', 0.28, 6, 12),
  topic('kc-2', 'Ngăn xếp và hàng đợi', 0.46, 5, 10),
  topic('kc-3', 'Cây nhị phân tìm kiếm', 0.15, 4, 8),
  // No question bank yet: shown in the mastery list but left out of the roadmap.
  topic('kc-4', 'Đồ thị và thuật toán duyệt', null, 0, 0),
  topic('kc-7', 'Độ phức tạp thuật toán', 0.86, 8, 15),
];
const [ds1, ds2, ds3, , ds7] = dsTopics;

const dbTopics = [
  topic('kc-5', 'Chuẩn hóa dữ liệu', 0.58, 5, 9),
  topic('kc-6', 'Truy vấn SQL nâng cao', 0.33, 3, 7),
];

const networkTopics = [
  topic('kc-8', 'Mô hình OSI', null, 0, 6),
  topic('kc-9', 'Giao thức TCP/IP', null, 0, 0),
];

const average = (topics: readonly SubjectTopicMastery[]): number | null => {
  const practised = topics.filter((t) => t.pMastery !== null);
  return practised.length
    ? practised.reduce((s, t) => s + (t.pMastery ?? 0), 0) / practised.length
    : null;
};

const subject = (
  subjectId: string,
  subjectCode: string,
  subjectName: string,
  topics: SubjectTopicMastery[],
  roadmap: SubjectRoadmap['roadmap'],
): SubjectRoadmap => ({
  subjectId,
  subjectCode,
  subjectName,
  topicCount: topics.length,
  plannableTopicCount: topics.filter((t) => t.questionCount > 0).length,
  practisedCount: topics.filter((t) => t.pMastery !== null).length,
  averageMastery: average(topics),
  topics,
  roadmap,
});

const buildRoadmap = (subjectId: string, title: string, version: number, summary: string, items: RoadmapItem[]) => ({
  id: `roadmap-${subjectId}-v${version}`,
  subjectId,
  title,
  version,
  summary,
  createdAt: new Date().toISOString(),
  needsRefresh: false,
  items: items.map((i, orderIndex) => ({ ...i, orderIndex })),
});

const dsRoadmap = (version: number) =>
  buildRoadmap(
    'subject-1',
    'Lộ trình học Cấu trúc dữ liệu',
    version,
    'Bạn vững phần độ phức tạp nhưng còn yếu cây nhị phân tìm kiếm và danh sách liên kết. Hãy củng cố nền tảng trước, rồi luyện thêm ngăn xếp và hàng đợi.',
    [
      step('rm-1', ds3, {
        reason: 'Thành thạo 15%, thấp nhất môn và là nền cho đồ thị.',
        priorityScore: 95,
        dueDate: dayFromNow(2),
        action: 'read',
        milestone: 'Tuần 1 – Củng cố nền tảng',
        estMinutes: 60,
        targetDifficulty: 1,
        activities: ['Đọc lại chương cây nhị phân', 'Vẽ tay quá trình chèn và xóa nút', 'Làm 5 câu mức dễ'],
        status: 'IN_PROGRESS',
      }),
      step('rm-2', ds1, {
        reason: 'Thành thạo 28%, hay nhầm khi thao tác con trỏ.',
        priorityScore: 88,
        dueDate: dayFromNow(4),
        milestone: 'Tuần 1 – Củng cố nền tảng',
        estMinutes: 45,
        targetDifficulty: 2,
        activities: ['Luyện bài thêm/xóa nút danh sách liên kết', 'So sánh mảng và danh sách liên kết'],
      }),
      step('rm-3', ds2, {
        reason: 'Thành thạo 46%, cần luyện thêm các bài ứng dụng.',
        priorityScore: 64,
        dueDate: dayFromNow(8),
        milestone: 'Tuần 2 – Luyện tập và mở rộng',
        estMinutes: 40,
        targetDifficulty: 3,
        activities: ['Làm bài toán ngoặc hợp lệ', 'Cài đặt hàng đợi bằng hai ngăn xếp'],
      }),
      step('rm-5', ds7, {
        reason: 'Thành thạo 86%, chỉ cần ôn nhanh trước khi kiểm tra.',
        priorityScore: 20,
        dueDate: dayFromNow(13),
        action: 'review',
        milestone: 'Tuần 2 – Luyện tập và mở rộng',
        estMinutes: 20,
        targetDifficulty: 4,
        activities: ['Làm 3 câu mức khó'],
      }),
    ],
  );

const dbRoadmap = (version: number) =>
  buildRoadmap(
    'subject-2',
    'Lộ trình học Cơ sở dữ liệu',
    version,
    'Chuẩn hóa dữ liệu đã khá ổn; truy vấn SQL nâng cao là điểm cần tập trung.',
    [
      step('rm-6', dbTopics[1], {
        reason: 'Thành thạo 33%, có trong đề thi giữa kỳ.',
        priorityScore: 90,
        dueDate: dayFromNow(3),
        milestone: 'Giai đoạn 1 – Truy vấn',
        estMinutes: 60,
        targetDifficulty: 2,
        activities: ['Luyện JOIN nhiều bảng', 'Viết truy vấn con và GROUP BY'],
      }),
      step('rm-7', dbTopics[0], {
        reason: 'Thành thạo 58%, luyện thêm bài tập chuẩn hóa.',
        priorityScore: 60,
        dueDate: dayFromNow(9),
        milestone: 'Giai đoạn 2 – Thiết kế',
        estMinutes: 40,
        targetDifficulty: 3,
        activities: ['Chuẩn hóa lên 3NF từ một bảng cho trước'],
        status: 'COMPLETED',
      }),
    ],
  );

/** Generated roadmaps survive refetches, like the database would. */
const generated = new Map<string, SubjectRoadmap>();

const base = (): SubjectRoadmap[] => [
  subject('subject-1', 'CS201', 'Cấu trúc dữ liệu', dsTopics, dsRoadmap(1)),
  subject('subject-2', 'CS301', 'Cơ sở dữ liệu', dbTopics, dbRoadmap(1)),
  subject('subject-3', 'CS305', 'Mạng máy tính', networkTopics, null),
];

export const mockSubjectRoadmaps = (): SubjectRoadmap[] =>
  base().map((s) => generated.get(s.subjectId) ?? s);

export const mockGenerateRoadmap = (subjectId: string): SubjectRoadmap => {
  const current = mockSubjectRoadmaps().find((s) => s.subjectId === subjectId);
  if (!current) throw new Error('Subject not found');
  if (current.plannableTopicCount === 0) {
    throw new Error('No topic of this subject has a question bank yet, so a roadmap cannot be planned');
  }
  const version = (current.roadmap?.version ?? 0) + 1;
  const next: SubjectRoadmap =
    subjectId === 'subject-1'
      ? { ...current, roadmap: dsRoadmap(version) }
      : subjectId === 'subject-2'
        ? { ...current, roadmap: dbRoadmap(version) }
        : {
            ...current,
            roadmap: buildRoadmap(
              subjectId,
              `Lộ trình học ${current.subjectName}`,
              version,
              'Bạn chưa làm bài nào ở môn này, nên lộ trình bắt đầu từ tài liệu rồi chuyển sang luyện tập.',
              current.topics
                .filter((t) => t.questionCount > 0)
                .map((t, i) =>
                  step(`rm-n${version}-${i}`, t, {
                    reason: 'Bạn chưa làm bài nào ở chủ đề này, nên bắt đầu từ tài liệu.',
                    priorityScore: 60 - i * 5,
                    dueDate: dayFromNow(3 + i * 4),
                    action: 'read',
                    milestone: 'Giai đoạn 1 – Làm quen',
                    estMinutes: 45,
                    targetDifficulty: 1,
                    activities: ['Đọc tài liệu chương', 'Làm 5 câu trắc nghiệm đầu tiên'],
                  }),
                ),
            ),
          };
  generated.set(subjectId, next);
  return next;
};
