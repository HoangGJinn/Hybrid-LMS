import type { RoadmapItemAction } from '../enums/roadmap-item-action.enum.js';
import type { RoadmapItemStatus } from '../enums/roadmap-item-status.enum.js';
import type { TopicLevel } from './roadmap-topic.type.js';

export interface RoadmapItemView {
  readonly id: string;
  readonly kcId: string;
  readonly kcName: string;
  readonly reason: string | null;
  readonly priorityScore: number;
  /** YYYY-MM-DD */
  readonly dueDate: string | null;
  readonly status: RoadmapItemStatus;
  readonly action: RoadmapItemAction;
  readonly milestone: string | null;
  readonly estMinutes: number | null;
  readonly targetDifficulty: number | null;
  readonly activities: string[];
  readonly segmentIds: string[];
  readonly orderIndex: number;
  readonly masteryAtGeneration: number | null;
  readonly currentMastery: number | null;
}

export interface LearningRoadmapView {
  readonly id: string;
  readonly subjectId: string;
  readonly title: string;
  readonly version: number;
  readonly summary: string | null;
  readonly createdAt: Date;
  readonly needsRefresh: boolean;
  readonly items: RoadmapItemView[];
}

export interface SubjectTopicMasteryView {
  readonly kcId: string;
  readonly name: string;
  readonly pMastery: number | null;
  readonly attemptsCount: number;
  readonly level: TopicLevel;
  readonly questionCount: number;
}

export interface SubjectRoadmapView {
  readonly subjectId: string;
  readonly subjectCode: string;
  readonly subjectName: string;
  readonly topicCount: number;
  readonly plannableTopicCount: number;
  readonly practisedCount: number;
  readonly averageMastery: number | null;
  readonly topics: SubjectTopicMasteryView[];
  readonly roadmap: LearningRoadmapView | null;
}
