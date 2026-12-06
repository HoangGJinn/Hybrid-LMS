
import type { StudentKcMastery } from '../entities/student-kc-mastery.entity.js';

/** Số câu gần nhất dùng để vẽ xu hướng của một topic. */
export const RECENT_POINTS_LIMIT = 10;
/** Số câu trả lời tối đa của một topic trả về cho màn hình lịch sử. */
export const HISTORY_LIMIT = 50;

export interface KcStats {
  readonly correctCount: number;
  /** p_know sau từng câu gần nhất, cũ → mới. */
  readonly recentPoints: number[];
  /** Từng câu gần nhất đúng hay sai, cùng thứ tự với recentPoints. */
  readonly recentResults: boolean[];
}

/** Một khoá học (lớp) mà sinh viên đang học và có tài liệu thuộc topic này. */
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
    /** p_know của BKT, 0..1. */
    readonly pMastery: number,
    readonly attemptsCount: number,
    readonly correctCount: number,
    readonly recentPoints: number[],
    readonly recentResults: boolean[],
    readonly lastUpdated: Date,
    /** Chưa có lịch ôn tập (SM-2) trong phiên bản hiện tại. */
    readonly nextReviewAt: string | null,
    /** Các khoá học của sinh viên có tài liệu thuộc topic này; rỗng khi topic không còn nằm trong lớp nào sinh viên đang học. */
    readonly courses: KcCourseRef[],
  ) {}

  /** `mastery` cần nạp sẵn knowledgeComponent. */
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

/** Một câu trả lời đã làm thay đổi mastery của topic. */
export interface KcHistoryEntryView {
  readonly answerId: string;
  readonly answeredAt: Date;
  readonly isCorrect: boolean;
  readonly pBefore: number;
  readonly pAfter: number;
  /** null khi câu hỏi đã bị xoá khỏi ngân hàng. */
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
  /** Chỉ các topic sinh viên đã làm ít nhất một câu. */
  readonly cells: ClassMasteryCellView[];
}

export interface ClassMasteryView {
  readonly topics: { kcId: string; name: string }[];
  readonly students: ClassMasteryStudentView[];
}