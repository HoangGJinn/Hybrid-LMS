import type { SubjectTopicView } from '../../document/types/subject-topic.type.js';
import type { KcMasteryPoint } from '../../mastery/facades/mastery.facade.js';
import type { KcFeedbackView } from '../../mastery/types/feedback.type.js';
import { MAX_ROADMAP_TOPICS, type RoadmapTopic, type TopicLevel } from '../types/roadmap-topic.type.js';

const UNKNOWN_MASTERY_RANK = 0.3; // = BKT pInit, chỉ để sắp xếp topic chưa làm
const LEVEL_RANK: Record<TopicLevel, number> = { weak: 0, untouched: 1, developing: 2, strong: 3 };

export const toRoadmapTopic = (
  topic: SubjectTopicView,
  mastery: KcMasteryPoint | undefined,
  questionCount: number,
  feedback?: KcFeedbackView,
): RoadmapTopic => ({
  kcId: topic.kcId,
  name: topic.name,
  description: topic.description,
  orderIndex: topic.orderIndex,
  prerequisiteKcIds: topic.prerequisiteKcIds,
  pMastery: mastery?.pMastery ?? null,
  attemptsCount: mastery?.attemptsCount ?? 0,
  confident: mastery?.confident ?? false,
  level: mastery?.level ?? 'untouched',
  questionCount,
  ...(feedback
    ? {
        feedback: {
          performanceLevel: feedback.performanceLevel,
          strengths: feedback.strengths,
          weakPoints: feedback.weakPoints.map(({ label, detail, pages }) => ({ label, detail, pages })),
          answeredCount: feedback.answeredCount,
          correctCount: feedback.correctCount,
          segmentIds: feedback.segmentIds,
          createdAt: feedback.createdAt,
        },
      }
    : {}),
});

/**
 * Đoạn tài liệu gắn cho từng bước lộ trình: đoạn mà nhận xét chỉ ra là điểm yếu đứng trước, sau đó mới đến các đoạn
 * liên quan nhất của topic; tối đa `perKc` đoạn mỗi topic.
 */
export function preferFeedbackSegments(
  defaults: ReadonlyMap<string, string[]>,
  topics: readonly RoadmapTopic[],
  perKc = 3,
): Map<string, string[]> {
  const merged = new Map(defaults);
  for (const topic of topics) {
    const fromFeedback = topic.feedback?.segmentIds ?? [];
    if (fromFeedback.length === 0) continue;
    merged.set(topic.kcId, [...new Set([...fromFeedback, ...(defaults.get(topic.kcId) ?? [])])].slice(0, perKc));
  }
  return merged;
}

/** Khi môn có quá nhiều topic thì giữ các topic cần học nhất (yếu → chưa làm → đang học → vững), giữ nguyên thứ tự trong môn. */
export function pickRoadmapTopics(topics: readonly RoadmapTopic[], max = MAX_ROADMAP_TOPICS): RoadmapTopic[] {
  if (topics.length <= max) return [...topics];
  const keep = new Set(
    [...topics]
      .sort(
        (a, b) =>
          LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
          (a.pMastery ?? UNKNOWN_MASTERY_RANK) - (b.pMastery ?? UNKNOWN_MASTERY_RANK) ||
          a.orderIndex - b.orderIndex,
      )
      .slice(0, max)
      .map((t) => t.kcId),
  );
  return topics.filter((t) => keep.has(t.kcId));
}
