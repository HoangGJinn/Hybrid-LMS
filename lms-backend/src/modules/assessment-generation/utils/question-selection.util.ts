/**
 * Adaptive practice question selector:
 *  - prioritizes unseen, then recently missed, then previously correct questions;
 *  - matches difficulty to topic mastery (weak -> easy, developing -> medium, strong -> hard);
 *  - allocates more questions to weak and low-confidence topics in multi-topic reviews.
 * Pure function accepting an injectable RNG for deterministic testing.
 */

export type Rng = () => number;

/** 0 = easy, 1 = medium, 2 = hard. */
export type DifficultyRank = 0 | 1 | 2;

/** Maps 1-5 bank difficulty to 3 tiers: 1-2 easy, 3 medium, 4-5 hard. */
export const difficultyRankOf = (difficulty: number): DifficultyRank => {
  if (difficulty <= 2) return 0;
  if (difficulty === 3) return 1;
  return 2;
};

export type MasteryLevelKey = 'weak' | 'developing' | 'strong';

export type PriorOutcome = 'unseen' | 'wrong' | 'correct';

export interface CandidateQuestion {
  readonly id: string;
  readonly kcId: string;
  readonly difficulty: DifficultyRank | null;
}

/** Topic mastery profile; unseen topics default to { level: 'weak', confident: false }. */
export interface TopicProfile {
  readonly level: MasteryLevelKey;
  readonly confident: boolean;
}

export interface SelectionInput {
  readonly candidates: readonly CandidateQuestion[];
  readonly history: ReadonlyMap<string, PriorOutcome>;
  readonly profiles: ReadonlyMap<string, TopicProfile>;
  readonly count: number;
  readonly rng?: Rng;
}

export const OUTCOME_WEIGHT: Record<PriorOutcome, number> = {
  unseen: 6,
  wrong: 4,
  correct: 1,
};

export const DIFFICULTY_WEIGHT: readonly [number, number, number] = [1, 0.5, 0.2];
const UNKNOWN_DIFFICULTY_WEIGHT = 0.5;

export const LEVEL_NEED: Record<MasteryLevelKey, number> = {
  weak: 3,
  developing: 1.5,
  strong: 0.5,
};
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

/** Weighted sampling without replacement (Efraimidis-Spirakis). */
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
 * Distributes `total` questions across topics via D'Hondt allocation capped by `available`.
 * Guarantees at least 1 question per non-empty topic when capacity allows.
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