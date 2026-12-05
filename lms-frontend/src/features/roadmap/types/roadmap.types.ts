export type RoadmapItemStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
export type RoadmapItemAction = 'read' | 'practice' | 'review';
export type TopicLevel = 'weak' | 'developing' | 'strong' | 'untouched';

export interface RoadmapItem {
  id: string;
  kcId: string;
  kcName: string;
  reason: string | null;
  /** 0..100, higher = study sooner. */
  priorityScore: number;
  /** YYYY-MM-DD */
  dueDate: string | null;
  status: RoadmapItemStatus;
  action: RoadmapItemAction;
  /** Name of the phase this step belongs to; steps of one phase share the same string. */
  milestone: string | null;
  estMinutes: number | null;
  /** 1 (easy) .. 5 (hard) */
  targetDifficulty: number | null;
  activities: string[];
  segmentIds: string[];
  orderIndex: number;
  /** Mastery (0..1) when the roadmap was generated; null = not practised yet. */
  masteryAtGeneration: number | null;
  /** Mastery (0..1) now; null = not practised yet. */
  currentMastery: number | null;
}

export interface LearningRoadmap {
  id: string;
  subjectId: string;
  title: string;
  version: number;
  summary: string | null;
  createdAt: string;
  /** True when mastery changed noticeably since the roadmap was generated. */
  needsRefresh: boolean;
  items: RoadmapItem[];
}

export interface SubjectTopicMastery {
  kcId: string;
  name: string;
  pMastery: number | null;
  attemptsCount: number;
  level: TopicLevel;
  /** Approved questions in the question bank; 0 = the topic is not part of the roadmap. */
  questionCount: number;
}

/** One subject of the student: mastery of every topic plus the latest roadmap (null until generated). */
export interface SubjectRoadmap {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  topicCount: number;
  /** Topics that have a question bank, i.e. the ones a roadmap can cover. */
  plannableTopicCount: number;
  practisedCount: number;
  averageMastery: number | null;
  topics: SubjectTopicMastery[];
  roadmap: LearningRoadmap | null;
}
