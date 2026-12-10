import type {
  AnalyticsClassSummary,
  AtRiskClass,
  AtRiskStudent,
  ClassAnalytics,
  ClassStudentStat,
  LecturerAnalytics,
} from '@features/analytics';

const THRESHOLDS = { studentAtRisk: 0.4, classNeedsAttention: 0.55 };
const LATEST_SEMESTER = { id: 'sem-2026-1', name: 'HK1 2026-2027' };
const PREVIOUS_SEMESTER = { id: 'sem-2025-2', name: 'HK2 2025-2026' };

interface MockClass extends AnalyticsClassSummary {
  topics: string[];
}

// Sorted lowest mastery first, like the API. `weakestTopic` is always `topics[0]`.
const mockClasses: MockClass[] = [
  {
    classId: 'cls-db01',
    className: 'Cơ sở dữ liệu CLC01',
    classCode: 'CLC01',
    subjectCode: 'DBSY230184',
    studentCount: 15,
    avgMastery: 0.41,
    atRiskCount: 6,
    needsAttention: true,
    weakestTopic: 'Chuẩn hóa dữ liệu',
    delta: -0.05,
    topics: ['Chuẩn hóa dữ liệu', 'Giao dịch và khóa', 'SQL nâng cao', 'Chỉ mục', 'Mô hình ER'],
  },
  {
    classId: 'cls-os01',
    className: 'Hệ điều hành CLC01',
    classCode: 'CLC01',
    subjectCode: 'OPSY330280',
    studentCount: 12,
    avgMastery: 0.52,
    atRiskCount: 4,
    needsAttention: true,
    weakestTopic: 'Định thời CPU',
    delta: -0.03,
    topics: ['Định thời CPU', 'Đồng bộ hóa', 'Quản lý bộ nhớ', 'Tiến trình và luồng', 'Hệ thống tệp'],
  },
  {
    classId: 'cls-dsa02',
    className: 'Cấu trúc dữ liệu CLC02',
    classCode: 'CLC02',
    subjectCode: 'DSAL230179',
    studentCount: 14,
    avgMastery: 0.58,
    atRiskCount: 3,
    needsAttention: false,
    weakestTopic: 'Cây nhị phân tìm kiếm',
    delta: 0.02,
    topics: ['Cây nhị phân tìm kiếm', 'Đồ thị', 'Bảng băm', 'Sắp xếp', 'Danh sách liên kết'],
  },
  {
    classId: 'cls-net01',
    className: 'Mạng máy tính CLC01',
    classCode: 'CLC01',
    subjectCode: 'COMP320380',
    studentCount: 18,
    avgMastery: 0.63,
    atRiskCount: 2,
    needsAttention: false,
    weakestTopic: 'Tầng giao vận',
    delta: 0.04,
    topics: ['Tầng giao vận', 'Định tuyến', 'Tầng mạng', 'Bảo mật mạng', 'Tầng ứng dụng'],
  },
  {
    classId: 'cls-web03',
    className: 'Lập trình Web CLC03',
    classCode: 'CLC03',
    subjectCode: 'WEPR330479',
    studentCount: 15,
    avgMastery: 0.71,
    atRiskCount: 2,
    needsAttention: false,
    weakestTopic: 'JavaScript bất đồng bộ',
    delta: 0.06,
    topics: ['JavaScript bất đồng bộ', 'Xác thực', 'REST API', 'React cơ bản', 'HTML và CSS'],
  },
];

/** Drops the mock-only `topics` field so the overview matches the API shape exactly. */
const toSummary = (c: MockClass): AnalyticsClassSummary => ({
  classId: c.classId,
  className: c.className,
  classCode: c.classCode,
  subjectCode: c.subjectCode,
  studentCount: c.studentCount,
  avgMastery: c.avgMastery,
  atRiskCount: c.atRiskCount,
  needsAttention: c.needsAttention,
  weakestTopic: c.weakestTopic,
  delta: c.delta,
});

const classRef = (c: MockClass, mastery: number): AtRiskClass => ({
  classId: c.classId,
  className: c.className,
  classCode: c.classCode,
  mastery,
  weakestTopic: c.weakestTopic,
});

const byId = (id: string): MockClass => {
  const found = mockClasses.find((c) => c.classId === id);
  if (!found) throw new Error(`Unknown mock class ${id}`);
  return found;
};

const atRisk = (
  studentId: string,
  fullName: string,
  daysInactive: number | null,
  classes: AtRiskClass[],
): AtRiskStudent => {
  const sorted = [...classes].sort((a, b) => a.mastery - b.mastery);
  return {
    studentId,
    studentCode: `2252${studentId.replace(/\D/g, '').padStart(4, '0')}`,
    fullName,
    mastery: sorted[0].mastery,
    classes: sorted,
    lastSeenAt:
      daysInactive === null
        ? null
        : new Date(Date.now() - daysInactive * 86_400_000).toISOString(),
    daysInactive,
  };
};

// 16 distinct students: 4 featured ones plus 12 fillers (class slots: 6 + 4 + 3 + 2 + 2 = 17, one student sits in two classes).
const mockAtRiskStudents: AtRiskStudent[] = [
  atRisk('s001', 'Trần Minh Khoa', 9, [
    classRef(byId('cls-os01'), 0.21),
    classRef(byId('cls-db01'), 0.3),
  ]),
  atRisk('s002', 'Lê Thu Hà', 4, [classRef(byId('cls-db01'), 0.24)]),
  atRisk('s003', 'Phạm Quốc Bảo', 0, [classRef(byId('cls-os01'), 0.33)]),
  atRisk('s004', 'Hoàng Anh Tuấn', 2, [classRef(byId('cls-dsa02'), 0.36)]),
  ...[
    ['s005', 'Nguyễn Gia Huy', 'cls-db01', 0.37],
    ['s006', 'Võ Ngọc Mai', 'cls-db01', 0.37],
    ['s007', 'Đặng Thanh Tùng', 'cls-db01', 0.38],
    ['s008', 'Bùi Khánh Linh', 'cls-db01', 0.38],
    ['s009', 'Phan Đức Long', 'cls-os01', 0.38],
    ['s010', 'Ngô Bảo Châu', 'cls-os01', 0.39],
    ['s011', 'Đỗ Minh Quân', 'cls-dsa02', 0.38],
    ['s012', 'Lý Hoài An', 'cls-dsa02', 0.39],
    ['s013', 'Trương Gia Bảo', 'cls-net01', 0.38],
    ['s014', 'Vũ Thị Lan', 'cls-net01', 0.39],
    ['s015', 'Dương Quang Vinh', 'cls-web03', 0.38],
    ['s016', 'Mai Phương Thảo', 'cls-web03', 0.39],
  ].map(([id, name, classId, mastery], i) =>
    atRisk(id as string, name as string, (i % 5) + 1, [
      classRef(byId(classId as string), mastery as number),
    ]),
  ),
];

const emptyOverview = (): LecturerAnalytics => ({
  semester: PREVIOUS_SEMESTER,
  semesters: [LATEST_SEMESTER, PREVIOUS_SEMESTER],
  thresholds: THRESHOLDS,
  summary: {
    classCount: 0,
    studentCount: 0,
    avgMastery: null,
    studentsAtRisk: 0,
    classesNeedingAttention: 0,
  },
  classes: [],
  atRiskStudents: [],
});

/** Mock of `GET /api/lecturer/analytics`. The previous semester has no classes, which exercises the empty state. */
export const mockLecturerAnalytics = (semesterId?: string): LecturerAnalytics => {
  if (semesterId === PREVIOUS_SEMESTER.id) return emptyOverview();

  const students = mockClasses.reduce((sum, c) => sum + c.studentCount, 0);
  const weighted = mockClasses.reduce(
    (sum, c) => sum + (c.avgMastery ?? 0) * c.studentCount,
    0,
  );
  return {
    semester: LATEST_SEMESTER,
    semesters: [LATEST_SEMESTER, PREVIOUS_SEMESTER],
    thresholds: THRESHOLDS,
    summary: {
      classCount: mockClasses.length,
      studentCount: students,
      avgMastery: Math.round((weighted / students) * 1000) / 1000,
      studentsAtRisk: mockAtRiskStudents.length,
      classesNeedingAttention: mockClasses.filter((c) => c.needsAttention).length,
    },
    classes: mockClasses.map(toSummary),
    atRiskStudents: mockAtRiskStudents,
  };
};

// Offsets around the class average, summing to 0. Weakest first.
const KC_OFFSETS = [-0.17, -0.05, 0.03, 0.08, 0.11];

/** Mock of `GET /api/classes/:id/analytics`, built from the overview mock so both pages always agree. */
export const mockClassAnalytics = (classId: string): ClassAnalytics | undefined => {
  const cls = mockClasses.find((c) => c.classId === classId);
  if (!cls || cls.avgMastery === null) return undefined;
  const avg = cls.avgMastery;

  const featured: ClassStudentStat[] = mockAtRiskStudents.flatMap((s) => {
    const entry = s.classes.find((c) => c.classId === classId);
    return entry
      ? [
          {
            studentId: s.studentId,
            studentCode: s.studentCode,
            fullName: s.fullName,
            mastery: entry.mastery,
            atRisk: true,
            weakestTopic: entry.weakestTopic,
            lastSeenAt: s.lastSeenAt,
            daysInactive: s.daysInactive,
          },
        ]
      : [];
  });

  const healthy: ClassStudentStat[] = Array.from(
    { length: cls.studentCount - featured.length },
    (_, i) => ({
      studentId: `${classId}-ok-${i + 1}`,
      studentCode: `2253${String(i + 1).padStart(4, '0')}`,
      fullName: `Sinh viên ${i + 1}`,
      mastery: Math.min(0.95, 0.5 + (i % 8) * 0.06),
      atRisk: false,
      weakestTopic: cls.topics[(i % 3) + 1],
      lastSeenAt: null,
      daysInactive: i % 6,
    }),
  );

  return {
    classId,
    className: cls.className,
    classCode: cls.classCode,
    studentCount: cls.studentCount,
    avgMastery: avg,
    atRiskCount: cls.atRiskCount,
    delta: cls.delta,
    kcStats: cls.topics.map((kcName, i) => ({
      kcId: `${classId}-kc-${i + 1}`,
      kcName,
      avgMastery: Math.round((avg + KC_OFFSETS[i]) * 1000) / 1000,
      weakStudentCount: Math.max(0, cls.atRiskCount - i * 2),
    })),
    students: [...featured, ...healthy].sort(
      (a, b) => (a.mastery ?? 1) - (b.mastery ?? 1),
    ),
  };
};