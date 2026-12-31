export type TopicLevel = 'weak' | 'developing' | 'strong' | 'untouched';

export interface RoadmapTopicWeakPoint {
  readonly label: string;
  readonly detail: string;
  readonly pages: readonly number[];
}

export interface RoadmapTopicFeedback {
  readonly performanceLevel: string | null;
  readonly strengths: readonly string[];
  readonly weakPoints: readonly RoadmapTopicWeakPoint[];
  readonly answeredCount: number;
  readonly correctCount: number;
  readonly segmentIds: readonly string[];
  readonly createdAt: Date;
}

export interface RoadmapTopic {
  readonly kcId: string;
  readonly name: string;
  readonly description: string | null;
  readonly orderIndex: number;
  readonly prerequisiteKcIds: readonly string[];
  readonly pMastery: number | null;
  readonly attemptsCount: number;
  readonly confident: boolean;
  readonly level: TopicLevel;
  readonly questionCount: number;
  readonly feedback?: RoadmapTopicFeedback;
}

export const MAX_ROADMAP_TOPICS = 30;
export const DEFAULT_HORIZON_DAYS = 14;
export const MIN_HORIZON_DAYS = 7;
export const MAX_HORIZON_DAYS = 60;
