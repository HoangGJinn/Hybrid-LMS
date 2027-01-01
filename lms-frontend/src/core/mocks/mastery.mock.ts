import type {
  ClassMastery,
  ClassMasteryCell,
  KcCourse,
  KcHistoryEntry,
  KcMastery,
  SubjectCompetency,
} from '@features/mastery';

// Same constants as the backend BKT (lms-backend .../constants/bkt.constant.ts), so mock curves look real.
const P_INIT = 0.3;
const P_LEARN = 0.15;
const P_SLIP = 0.1;
const P_GUESS = 0.25;

const bkt = (p: number, correct: boolean): number => {
  const posterior = correct
    ? (p * (1 - P_SLIP)) / (p * (1 - P_SLIP) + (1 - p) * P_GUESS)
    : (p * P_SLIP) / (p * P_SLIP + (1 - p) * (1 - P_GUESS));
  return posterior + (1 - posterior) * P_LEARN;
};
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Answer sequence -> one history entry per answer, oldest first. */
const buildHistory = (kcId: string, results: boolean[]): KcHistoryEntry[] => {
  let p = P_INIT;
  const DAY = 86_400_000;
  return results.map((isCorrect, i) => {
    const pBefore = round3(p);
    p = bkt(p, isCorrect);
    return {
      answerId: `${kcId}-a${i + 1}`,
      answeredAt: new Date(Date.now() - (results.length - i) * DAY * 0.7).toISOString(),
      isCorrect,
      pBefore,
      pAfter: round3(p),
      stem: `Sample question ${i + 1} of this topic: which statement is correct?`,
    };
  });
};

const TOPICS = [
  { kcId: 'kc-1', name: 'Ch.1 Operating system overview', results: [true, true, true, false, true, true, true, true] },
  { kcId: 'kc-2', name: 'Ch.2 Processes and threads', results: [false, true, false, false, true, false] },
  { kcId: 'kc-3', name: 'Ch.3 CPU scheduling', results: [true, false, true, true, false, true, true] },
  { kcId: 'kc-4', name: 'Ch.4 Synchronisation', results: [false, false, true, false] },
  { kcId: 'kc-5', name: 'Ch.5 Memory management', results: [true, true] },
];

const OS_COURSE: KcCourse = { id: 'class-os', code: 'OS01', name: 'Hệ điều hành CLC01' };
const NET_COURSE: KcCourse = { id: 'class-net', code: 'NET01', name: 'Mạng máy tính CLC01' };

/** Topics of a second course, so the student mock can show the course filter; the class (lecturer) mock stays on TOPICS. */
const NET_TOPICS = [
  { kcId: 'kc-6', name: 'Ch.1 Network layers', results: [true, true, false, true, true] },
  { kcId: 'kc-7', name: 'Ch.2 TCP and UDP', results: [false, false, true, false, false, true] },
  { kcId: 'kc-8', name: 'Ch.3 Routing', results: [true, false, true] },
];

const STUDENT_TOPICS: { kcId: string; name: string; results: boolean[]; courses: KcCourse[] }[] = [
  ...TOPICS.map((t) => ({ ...t, courses: [OS_COURSE] })),
  ...NET_TOPICS.map((t) => ({ ...t, courses: [NET_COURSE] })),
];

const historyByKc = new Map(STUDENT_TOPICS.map((t) => [t.kcId, buildHistory(t.kcId, t.results)]));

export const mockKcHistory = (kcId: string): KcHistoryEntry[] =>
  historyByKc.get(kcId) ?? [];

export const mockKcMastery: KcMastery[] = STUDENT_TOPICS.map((t) => {
  const history = historyByKc.get(t.kcId) ?? [];
  const last = history[history.length - 1];
  const recent = history.slice(-10);
  return {
    id: `m-${t.kcId}`,
    kcId: t.kcId,
    kcName: t.name,
    pMastery: last?.pAfter ?? P_INIT,
    attemptsCount: history.length,
    correctCount: history.filter((h) => h.isCorrect).length,
    courses: t.courses,
    recentPoints: recent.map((h) => h.pAfter),
    recentResults: recent.map((h) => h.isCorrect),
    lastUpdated: last?.answeredAt ?? new Date().toISOString(),
    nextReviewAt: null,
  };
});

const STUDENT_NAMES = [
  'Nguyễn Văn Nam', 'Trần Thị Mai', 'Lê Hoàng Phúc', 'Phạm Minh Anh', 'Võ Quốc Bảo', 'Đặng Thu Hà',
  'Bùi Gia Huy', 'Hoàng Ngọc Lan', 'Ngô Thanh Tùng', 'Đỗ Khánh Linh', 'Dương Minh Khoa', 'Lý Bảo Châu',
];

/** Deterministic pseudo-random 0..1 so the mock class looks the same on every reload. */
const noise = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export const mockClassMastery = (classId: string): ClassMastery => {
  void classId;
  return {
    topics: TOPICS.map(({ kcId, name }) => ({ kcId, name })),
    students: STUDENT_NAMES.map((fullName, s) => {
      // Student 11 has not started; student 9 only did the first topic.
      const reached = s === 11 ? 0 : s === 9 ? 1 : TOPICS.length - (s % 3 === 2 ? 1 : 0);
      const ability = 0.15 + noise(s, 1) * 0.8;
      const cells: ClassMasteryCell[] = TOPICS.slice(0, reached).map((t, i) => ({
        kcId: t.kcId,
        pMastery: round3(Math.min(0.98, Math.max(0.05, ability + (noise(s, i + 3) - 0.5) * 0.5 - i * 0.04))),
        attemptsCount: 2 + Math.floor(noise(s, i + 9) * 8),
      }));
      return {
        id: `s-${s + 1}`,
        studentCode: `2251${String(100 + s).padStart(3, '0')}`,
        fullName,
        cells,
      };
    }),
  };
};

/** Kept for the roadmap mocks that still type against it; the backend no longer serves competencies. */
export const mockCompetencies: SubjectCompetency[] = [
  { id: 'c1', subjectName: 'Operating Systems', abilityScore: 0.35, quizzesTaken: 6 },
];
