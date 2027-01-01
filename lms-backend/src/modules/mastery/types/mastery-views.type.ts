
import type { StudentKcMastery } from '../entities/student-kc-mastery.entity.js';

export const RECENT_POINTS_LIMIT = 10;
export const HISTORY_LIMIT = 50;

export interface KcStats {
  readonly correctCount: number;
  readonly recentPoints: number[];
  readonly recentResults: boolean[];
}

export interface KcCourseRef {
  readonly id: string;
  readonly code: string;
  readonly name: string;
}

export class KcMasteryView {
  constructor(
    readonly id: string,
    readonly kcId: string,
    readonly kcName: string,
    readonly pMastery: number,
    readonly attemptsCount: number,
    readonly correctCount: number,
    readonly recentPoints: number[],
    readonly recentResults: boolean[],
    readonly lastUpdated: Date,
    readonly nextReviewAt: string | null,
    readonly courses: KcCourseRef[],
  ) {}

  static from(
    mastery: StudentKcMastery,
    stats?: KcStats,
    courses: KcCourseRef[] = [],
  ): KcMasteryView {
    return new KcMasteryView(
      mastery.id,
      mastery.kcId,
      mastery.knowledgeComponent.name,
      mastery.pMastery,
      mastery.attemptsCount,
      stats?.correctCount ?? 0,
      stats?.recentPoints ?? [],
      stats?.recentResults ?? [],
      mastery.lastUpdated,
      null,
      courses,
    );
  }
}

export interface KcHistoryEntryView {
  readonly answerId: string;
  readonly answeredAt: Date;
  readonly isCorrect: boolean;
  readonly pBefore: number;
  readonly pAfter: number;
  readonly stem: string | null;
}

export interface ClassMasteryCellView {
  readonly kcId: string;
  readonly pMastery: number;
  readonly attemptsCount: number;
}

export interface ClassMasteryStudentView {
  readonly id: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly cells: ClassMasteryCellView[];
}

export interface ClassMasteryView {
  readonly topics: { kcId: string; name: string }[];
  readonly students: ClassMasteryStudentView[];
}