import type {
  ClassMastery,
  ClassMasteryStudent,
  ClassTopic,
  KcMastery,
} from '../types/mastery.types';

/** Below this p_know a topic needs review; from STRONG_FROM up it counts as mastered. */
export const WEAK_BELOW = 0.4;
export const STRONG_FROM = 0.7;
/** Fewer attempts than this and the mastery estimate is still unreliable. */
export const MIN_CONFIDENT_ATTEMPTS = 3;

export type LevelKey = 'weak' | 'developing' | 'strong';

export interface MasteryLevel {
  key: LevelKey;
  label: string;
  /** Solid colour (CSS value) for bars, dots and text. */
  color: string;
  /** Translucent tint for backgrounds and pills. */
  soft: string;
}

const LEVELS: Record<LevelKey, MasteryLevel> = {
  weak: {
    key: 'weak',
    label: 'Needs review',
    color: 'hsl(var(--destructive))',
    soft: 'hsl(var(--destructive) / 0.12)',
  },
  developing: {
    key: 'developing',
    label: 'Developing',
    color: 'hsl(var(--warning))',
    soft: 'hsl(var(--warning) / 0.16)',
  },
  strong: {
    key: 'strong',
    label: 'Mastered',
    color: 'hsl(var(--success))',
    soft: 'hsl(var(--success) / 0.14)',
  },
};

export const LEVEL_LIST: MasteryLevel[] = [
  LEVELS.strong,
  LEVELS.developing,
  LEVELS.weak,
];

export const levelOf = (p: number): LevelKey =>
  p >= STRONG_FROM ? 'strong' : p >= WEAK_BELOW ? 'developing' : 'weak';

export const masteryLevel = (p: number): MasteryLevel => LEVELS[levelOf(p)];

export const toPercent = (p: number): number => Math.round(p * 100);

/** Change between the latest answer and the one `window` answers earlier (null when there is no history). */
export const trendOf = (points: readonly number[], window = 3): number | null => {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  const from = points[Math.max(0, points.length - 1 - window)];
  return last - from;
};

export interface StudentSummary {
  topicCount: number;
  average: number;
  strong: number;
  developing: number;
  weak: number;
  totalAttempts: number;
  /** Share of answers that were correct, 0..1 (null before any answer). */
  accuracy: number | null;
  weakest: KcMastery | null;
}

export const summarizeStudent = (kcs: readonly KcMastery[]): StudentSummary => {
  const count = (key: LevelKey) => kcs.filter((k) => levelOf(k.pMastery) === key).length;
  const totalAttempts = kcs.reduce((sum, k) => sum + k.attemptsCount, 0);
  const totalCorrect = kcs.reduce((sum, k) => sum + k.correctCount, 0);
  const weakest = kcs.reduce<KcMastery | null>(
    (min, k) => (min === null || k.pMastery < min.pMastery ? k : min),
    null,
  );
  return {
    topicCount: kcs.length,
    average: kcs.length ? kcs.reduce((s, k) => s + k.pMastery, 0) / kcs.length : 0,
    strong: count('strong'),
    developing: count('developing'),
    weak: count('weak'),
    totalAttempts,
    accuracy: totalAttempts > 0 ? totalCorrect / totalAttempts : null,
    weakest,
  };
};

export interface TopicDistribution {
  topic: ClassTopic;
  strong: number;
  developing: number;
  weak: number;
  /** Students who have not practised this topic yet. */
  untouched: number;
  /** Average p_know over the students who practised it (null when nobody did). */
  average: number | null;
}

export interface StudentRow {
  student: ClassMasteryStudent;
  byTopic: Map<string, number>;
  /** Average over practised topics (null when the student has practised nothing). */
  average: number | null;
  weakTopics: ClassTopic[];
  practised: number;
}

export interface ClassSummary {
  studentCount: number;
  practisingCount: number;
  classAverage: number | null;
  weakestTopic: TopicDistribution | null;
  distribution: TopicDistribution[];
  rows: StudentRow[];
  /** Students with no practice, a low average or several weak topics, lowest first. */
  attention: StudentRow[];
}

/** A student is flagged when their average is weak, they have 2+ weak topics, or they have not practised at all. */
const NEEDS_ATTENTION_WEAK_TOPICS = 2;

export const summarizeClass = (data: ClassMastery): ClassSummary => {
  const rows: StudentRow[] = data.students.map((student) => {
    const byTopic = new Map(student.cells.map((c) => [c.kcId, c.pMastery]));
    const values = [...byTopic.values()];
    return {
      student,
      byTopic,
      average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
      weakTopics: data.topics.filter((t) => {
        const p = byTopic.get(t.kcId);
        return p !== undefined && p < WEAK_BELOW;
      }),
      practised: values.length,
    };
  });

  const distribution: TopicDistribution[] = data.topics.map((topic) => {
    const values = rows.flatMap((r) => {
      const p = r.byTopic.get(topic.kcId);
      return p === undefined ? [] : [p];
    });
    const count = (key: LevelKey) => values.filter((p) => levelOf(p) === key).length;
    return {
      topic,
      strong: count('strong'),
      developing: count('developing'),
      weak: count('weak'),
      untouched: rows.length - values.length,
      average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    };
  });

  const averages = rows.flatMap((r) => (r.average === null ? [] : [r.average]));
  const weakestTopic = distribution.reduce<TopicDistribution | null>((min, d) => {
    if (d.average === null) return min;
    return min === null || d.average < (min.average ?? 1) ? d : min;
  }, null);

  const attention = rows
    .filter(
      (r) =>
        r.average === null ||
        r.average < WEAK_BELOW ||
        r.weakTopics.length >= NEEDS_ATTENTION_WEAK_TOPICS,
    )
    .sort((a, b) => (a.average ?? -1) - (b.average ?? -1));

  return {
    studentCount: rows.length,
    practisingCount: averages.length,
    classAverage: averages.length ? averages.reduce((a, b) => a + b, 0) / averages.length : null,
    weakestTopic,
    distribution,
    rows,
    attention,
  };
};