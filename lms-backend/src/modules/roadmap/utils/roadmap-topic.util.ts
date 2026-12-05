import type { SubjectTopicView } from '../../document/types/subject-topic.type.js';
import type { KcMasteryPoint } from '../../mastery/facades/mastery.facade.js';
import { MAX_ROADMAP_TOPICS, type RoadmapTopic, type TopicLevel } from '../types/roadmap-topic.type.js';

const UNKNOWN_MASTERY_RANK = 0.3; // = BKT pInit, chỉ để sắp xếp topic chưa làm
const LEVEL_RANK: Record<TopicLevel, number> = { weak: 0, untouched: 1, developing: 2, strong: 3 };

export const toRoadmapTopic = (
  topic: SubjectTopicView,
  mastery: KcMasteryPoint | undefined,
  questionCount: number,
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
});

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
