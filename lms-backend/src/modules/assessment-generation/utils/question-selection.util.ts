/**
 * Chọn câu cho phiên ôn tập, thay cho bốc ngẫu nhiên thuần:
 *  1. ưu tiên câu chưa từng làm, rồi câu làm sai lần gần nhất, cuối cùng mới đến câu đã làm đúng;
 *  2. chọn độ khó theo mức mastery của topic (yếu → dễ, đang học → vừa, vững → khó);
 *  3. khi ôn nhiều topic, chia số câu theo nhu cầu: topic yếu và chưa chắc chắn nhận nhiều câu hơn.
 * Hàm thuần: không đọc DB, nhận mọi dữ liệu qua tham số, `rng` truyền vào để test cố định kết quả.
 */

export type Rng = () => number;

/** 0 = dễ, 1 = vừa, 2 = khó. Entity của câu hỏi cần được quy về thang này trước khi gọi. */
export type DifficultyRank = 0 | 1 | 2;

/** Độ khó 1–5 của câu hỏi trong ngân hàng → 3 bậc: 1–2 dễ, 3 vừa, 4–5 khó. */
export const difficultyRankOf = (difficulty: number): DifficultyRank => {
  if (difficulty <= 2) return 0;
  if (difficulty === 3) return 1;
  return 2;
};

export type MasteryLevelKey = 'weak' | 'developing' | 'strong';

/** Kết quả của lần trả lời gần nhất của sinh viên cho câu hỏi trong ngân hàng. */
export type PriorOutcome = 'unseen' | 'wrong' | 'correct';

export interface CandidateQuestion {
  readonly id: string;
  readonly kcId: string;
  /** null khi câu chưa có nhãn độ khó. */
  readonly difficulty: DifficultyRank | null;
}

/** Hồ sơ mastery của một topic; topic chưa từng làm coi như { level: 'weak', confident: false }. */
export interface TopicProfile {
  readonly level: MasteryLevelKey;
  /** false khi số lần làm còn ít (dưới MIN_CONFIDENT_ATTEMPTS), ước lượng mastery chưa đáng tin. */
  readonly confident: boolean;
}

export interface SelectionInput {
  readonly candidates: readonly CandidateQuestion[];
  /** Theo id câu hỏi trong ngân hàng; câu không có trong map được coi là chưa làm. */
  readonly history: ReadonlyMap<string, PriorOutcome>;
  /** Theo kcId; topic không có trong map dùng hồ sơ mặc định (yếu, chưa chắc chắn). */
  readonly profiles: ReadonlyMap<string, TopicProfile>;
  readonly count: number;
  readonly rng?: Rng;
}

/** Câu chưa làm ưu tiên nhất, câu đã làm đúng chỉ dùng để lấp chỗ trống. */
export const OUTCOME_WEIGHT: Record<PriorOutcome, number> = {
  unseen: 6,
  wrong: 4,
  correct: 1,
};

/** Trọng số theo khoảng cách giữa độ khó của câu và độ khó mục tiêu (0, 1, 2 bậc). */
export const DIFFICULTY_WEIGHT: readonly [number, number, number] = [1, 0.5, 0.2];
const UNKNOWN_DIFFICULTY_WEIGHT = 0.5;

/** Topic cần luyện nhiều thì nhận nhiều câu hơn trong phiên ôn tổng hợp. */
export const LEVEL_NEED: Record<MasteryLevelKey, number> = {
  weak: 3,
  developing: 1.5,
  strong: 0.5,
};
/** Mastery chưa đáng tin thì cần hỏi thêm để đo cho chắc. */
export const UNCERTAIN_BONUS = 1.5;

const DEFAULT_PROFILE: TopicProfile = { level: 'weak', confident: false };

const TARGET_DIFFICULTY_BY_LEVEL: Record<MasteryLevelKey, DifficultyRank> = {
  weak: 0,
  developing: 1,
  strong: 2,
};

export const targetDifficulty = (level: MasteryLevelKey): DifficultyRank =>
  TARGET_DIFFICULTY_BY_LEVEL[level];

export const topicNeed = (profile: TopicProfile): number =>
  LEVEL_NEED[profile.level] * (profile.confident ? 1 : UNCERTAIN_BONUS);

const questionWeight = (
  question: CandidateQuestion,
  outcome: PriorOutcome,
  target: DifficultyRank,
): number => {
  const difficultyWeight =
    question.difficulty === null
      ? UNKNOWN_DIFFICULTY_WEIGHT
      : DIFFICULTY_WEIGHT[Math.abs(question.difficulty - target)];
  return OUTCOME_WEIGHT[outcome] * difficultyWeight;
};

/** Lấy mẫu có trọng số không hoàn lại (Efraimidis–Spirakis): trọng số lớn thì dễ được chọn, nhưng không chắc chắn. */
const weightedSample = <T>(
  items: readonly T[],
  weight: (item: T) => number,
  count: number,
  rng: Rng,
): T[] =>
  items
    .map((item) => ({ item, key: rng() ** (1 / weight(item)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, count)
    .map(({ item }) => item);

const shuffle = <T>(items: readonly T[], rng: Rng): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export interface TopicSlot {
  readonly kcId: string;
  /** Số câu của topic có thể chọn. */
  readonly available: number;
  readonly need: number;
}

const pickNextTopicSlot = (
  slots: readonly TopicSlot[],
  allocation: ReadonlyMap<string, number>,
): TopicSlot | null => {
  let best: TopicSlot | null = null;
  let bestScore = -1;
  for (const slot of slots) {
    const given = allocation.get(slot.kcId) ?? 0;
    if (given >= slot.available) continue;
    const score = slot.need / (given + 1);
    if (score > bestScore) {
      best = slot;
      bestScore = score;
    }
  }
  return best;
};

/**
 * Chia `total` câu cho các topic theo phương pháp D'Hondt (tỉ lệ với `need`), không vượt quá `available`.
 * Nếu đủ chỗ, mỗi topic có câu được ít nhất 1 câu để không bỏ sót topic nào.
 */
export const allocateByTopic = (slots: readonly TopicSlot[], total: number): Map<string, number> => {
  const allocation = new Map(slots.map((s) => [s.kcId, 0]));
  const capacity = slots.reduce((sum, s) => sum + s.available, 0);
  let remaining = Math.min(total, capacity);

  const nonEmptySlots = slots.filter((s) => s.available > 0);
  if (remaining >= nonEmptySlots.length) {
    for (const slot of nonEmptySlots) {
      allocation.set(slot.kcId, 1);
      remaining -= 1;
    }
  }
  while (remaining > 0) {
    const best = pickNextTopicSlot(slots, allocation);
    if (best === null) break;
    allocation.set(best.kcId, (allocation.get(best.kcId) ?? 0) + 1);
    remaining -= 1;
  }
  return allocation;
};

/** Trả về id các câu được chọn (đã xáo trộn thứ tự, các topic xen kẽ nhau). */
export const selectPracticeQuestions = (input: SelectionInput): string[] => {
  const { candidates, history, profiles, count } = input;
  const rng = input.rng ?? Math.random;
  if (count <= 0 || candidates.length === 0) return [];

  const byTopic = new Map<string, CandidateQuestion[]>();
  for (const q of candidates) {
    const list = byTopic.get(q.kcId);
    if (list) list.push(q);
    else byTopic.set(q.kcId, [q]);
  }

  const slots: TopicSlot[] = [...byTopic].map(([kcId, list]) => ({
    kcId,
    available: list.length,
    need: topicNeed(profiles.get(kcId) ?? DEFAULT_PROFILE),
  }));
  const allocation = allocateByTopic(slots, count);

  const picked = [...byTopic].flatMap(([kcId, list]) => {
    const profile = profiles.get(kcId) ?? DEFAULT_PROFILE;
    const target = targetDifficulty(profile.level);
    return weightedSample(
      list,
      (q) => questionWeight(q, history.get(q.id) ?? 'unseen', target),
      allocation.get(kcId) ?? 0,
      rng,
    );
  });
  return shuffle(picked, rng).map((q) => q.id);
};