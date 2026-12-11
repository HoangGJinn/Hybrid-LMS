import { describe, expect, it } from 'vitest';
import {
  allocateByTopic,
  difficultyRankOf,
  selectPracticeQuestions,
  targetDifficulty,
  topicNeed,
  type CandidateQuestion,
  type DifficultyRank,
  type PriorOutcome,
  type Rng,
  type TopicProfile,
} from './question-selection.util.js';

/** Bộ sinh số ngẫu nhiên cố định (mulberry32) để kết quả lặp lại được. */
const seeded = (seed: number): Rng => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const q = (id: string, kcId: string, difficulty: DifficultyRank | null = null): CandidateQuestion => ({ id, kcId, difficulty });
const weak: TopicProfile = { level: 'weak', confident: true };
const strong: TopicProfile = { level: 'strong', confident: true };

describe('targetDifficulty', () => {
  it('maps mastery level to easy / medium / hard', () => {
    expect([targetDifficulty('weak'), targetDifficulty('developing'), targetDifficulty('strong')]).toEqual([0, 1, 2]);
  });
});

describe('difficultyRankOf', () => {
  it('folds the 1-5 scale into easy / medium / hard', () => {
    expect([1, 2, 3, 4, 5].map(difficultyRankOf)).toEqual([0, 0, 1, 2, 2]);
  });
});

describe('topicNeed', () => {
  it('rises for weak and for not-yet-confident topics', () => {
    expect(topicNeed(weak)).toBeGreaterThan(topicNeed(strong));
    expect(topicNeed({ level: 'strong', confident: false })).toBeGreaterThan(topicNeed(strong));
  });
});

describe('allocateByTopic', () => {
  it('gives every topic one question first, then splits by need', () => {
    const a = allocateByTopic(
      [
        { kcId: 'weak', available: 20, need: 3 },
        { kcId: 'strong', available: 20, need: 0.5 },
      ],
      10,
    );
    expect(a.get('strong')).toBeGreaterThan(0);
    expect(a.get('weak')).toBeGreaterThan(a.get('strong') ?? 0);
    expect((a.get('weak') ?? 0) + (a.get('strong') ?? 0)).toBe(10);
  });

  it('never exceeds what a topic has and hands the rest to the others', () => {
    const a = allocateByTopic(
      [
        { kcId: 'weak', available: 2, need: 3 },
        { kcId: 'strong', available: 20, need: 0.5 },
      ],
      10,
    );
    expect(a.get('weak')).toBe(2);
    expect(a.get('strong')).toBe(8);
  });

  it('caps the total at the number of available questions', () => {
    const a = allocateByTopic([{ kcId: 'x', available: 3, need: 1 }], 10);
    expect(a.get('x')).toBe(3);
  });
});

describe('selectPracticeQuestions', () => {
  const pool = Array.from({ length: 12 }, (_, i) => q(`q${i}`, 'kc'));

  it('returns the requested number of distinct questions', () => {
    const ids = selectPracticeQuestions({ candidates: pool, history: new Map(), profiles: new Map(), count: 5, rng: seeded(1) });
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
  });

  it('returns everything when fewer questions exist than requested', () => {
    const ids = selectPracticeQuestions({ candidates: pool.slice(0, 3), history: new Map(), profiles: new Map(), count: 10, rng: seeded(1) });
    expect(ids).toHaveLength(3);
  });

  it('is empty for an empty pool or a non-positive count', () => {
    expect(selectPracticeQuestions({ candidates: [], history: new Map(), profiles: new Map(), count: 5 })).toEqual([]);
    expect(selectPracticeQuestions({ candidates: pool, history: new Map(), profiles: new Map(), count: 0 })).toEqual([]);
  });

  it('prefers unseen and wrong questions over ones already answered correctly', () => {
    const history = new Map<string, PriorOutcome>();
    for (let i = 0; i < 6; i++) history.set(`q${i}`, 'correct'); // q0..q5 correct, q6..q11 unseen
    let correctPicked = 0;
    const runs = 200;
    for (let s = 0; s < runs; s++) {
      const ids = selectPracticeQuestions({ candidates: pool, history, profiles: new Map(), count: 4, rng: seeded(s) });
      correctPicked += ids.filter((id) => history.get(id) === 'correct').length;
    }
    // Uniform random would average 2 of 4; the weighting must push it well below that.
    expect(correctPicked / runs).toBeLessThan(1);
  });

  it('falls back to answered-correct questions when it runs out of fresh ones', () => {
    const history = new Map<string, PriorOutcome>(pool.map((p) => [p.id, 'correct']));
    const ids = selectPracticeQuestions({ candidates: pool, history, profiles: new Map(), count: 5, rng: seeded(3) });
    expect(ids).toHaveLength(5);
  });

  it('gives weak topics easier questions and strong topics harder ones', () => {
    const mixed = (kc: string) => [0, 1, 2].flatMap((d) => [0, 1, 2, 3].map((i) => q(`${kc}-${d}-${i}`, kc, d as DifficultyRank)));
    const meanDifficulty = (profile: TopicProfile) => {
      const candidates = mixed('kc');
      const diff = new Map(candidates.map((c) => [c.id, c.difficulty ?? 0]));
      let sum = 0;
      let n = 0;
      for (let s = 0; s < 200; s++) {
        for (const id of selectPracticeQuestions({ candidates, history: new Map(), profiles: new Map([['kc', profile]]), count: 4, rng: seeded(s) })) {
          sum += diff.get(id) ?? 0;
          n += 1;
        }
      }
      return sum / n;
    };
    expect(meanDifficulty(weak)).toBeLessThan(meanDifficulty({ level: 'developing', confident: true }));
    expect(meanDifficulty({ level: 'developing', confident: true })).toBeLessThan(meanDifficulty(strong));
  });

  it('spends more of a mixed review on the weak topic', () => {
    const candidates = [
      ...Array.from({ length: 15 }, (_, i) => q(`w${i}`, 'weak')),
      ...Array.from({ length: 15 }, (_, i) => q(`s${i}`, 'strong')),
    ];
    const profiles = new Map<string, TopicProfile>([['weak', weak], ['strong', strong]]);
    const ids = selectPracticeQuestions({ candidates, history: new Map(), profiles, count: 10, rng: seeded(7) });
    const fromWeak = ids.filter((id) => id.startsWith('w')).length;
    expect(fromWeak).toBeGreaterThan(10 - fromWeak);
    expect(10 - fromWeak).toBeGreaterThan(0);
  });

  it('treats a topic without a profile as weak and not confident', () => {
    const candidates = [
      ...Array.from({ length: 15 }, (_, i) => q(`n${i}`, 'new')),
      ...Array.from({ length: 15 }, (_, i) => q(`s${i}`, 'strong')),
    ];
    const ids = selectPracticeQuestions({ candidates, history: new Map(), profiles: new Map([['strong', strong]]), count: 10, rng: seeded(5) });
    expect(ids.filter((id) => id.startsWith('n')).length).toBeGreaterThan(5);
  });
});