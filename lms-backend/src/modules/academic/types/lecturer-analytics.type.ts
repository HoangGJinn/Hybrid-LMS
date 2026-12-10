/** Mastery ratios are 0..1 (same scale as `student_kc_mastery.p_mastery`). */

/** Thresholds are sent to the client so its copy ("Below 40% in a class") never drifts from the rule. */
export interface LecturerAnalyticsThresholds {
  /** A student whose mastery in a class is below this ratio is "at risk" in that class. */
  readonly studentAtRisk: number;
  /** A class whose average mastery is below this ratio "needs attention". */
  readonly classNeedsAttention: number;
}

export interface LecturerAnalyticsSemester {
  readonly id: string;
  readonly name: string;
}

export interface LecturerAnalyticsSummary {
  readonly classCount: number;
  readonly studentCount: number;
  /** Mean over every (student, class) pair that has mastery data, so bigger classes weigh more. Null = no data yet. */
  readonly avgMastery: number | null;
  /** Distinct students who are at risk in at least one class. */
  readonly studentsAtRisk: number;
  readonly classesNeedingAttention: number;
}

export interface LecturerAnalyticsClass {
  readonly classId: string;
  readonly className: string;
  readonly classCode: string;
  readonly subjectCode: string;
  readonly studentCount: number;
  /** Null when no student of the class has mastery data yet. */
  readonly avgMastery: number | null;
  readonly atRiskCount: number;
  readonly needsAttention: boolean;
  /** Lowest-mastery knowledge component of the class, or null when there is no data. */
  readonly weakestTopic: string | null;
  /** Change of `avgMastery` against 7 days ago, in ratio points (0.03 = +3 pts). Null when there is no history. */
  readonly delta: number | null;
}

export interface LecturerAnalyticsAtRiskClass {
  readonly classId: string;
  readonly className: string;
  readonly classCode: string;
  readonly mastery: number;
  readonly weakestTopic: string | null;
}

export interface LecturerAnalyticsAtRiskStudent {
  readonly studentId: string;
  readonly studentCode: string;
  readonly fullName: string;
  /** Lowest mastery over the classes where the student is at risk. */
  readonly mastery: number;
  /** Every class where this student is below the at-risk threshold, weakest first. */
  readonly classes: LecturerAnalyticsAtRiskClass[];
  readonly lastSeenAt: Date | null;
  readonly daysInactive: number | null;
}

/** Response of `GET /api/lecturer/analytics`. */
export interface LecturerAnalytics {
  readonly semester: LecturerAnalyticsSemester | null;
  readonly semesters: LecturerAnalyticsSemester[];
  readonly thresholds: LecturerAnalyticsThresholds;
  readonly summary: LecturerAnalyticsSummary;
  /** Lowest mastery first; classes without data go last. */
  readonly classes: LecturerAnalyticsClass[];
  /** Students at risk in more than one class first, then lowest mastery first. */
  readonly atRiskStudents: LecturerAnalyticsAtRiskStudent[];
}

// ---------------------------------------------------------------------------
// Class detail: `GET /api/classes/:id/analytics`
// ---------------------------------------------------------------------------

export interface ClassAnalyticsKc {
  readonly kcId: string;
  readonly kcName: string;
  readonly avgMastery: number;
  /** Students of the class below the at-risk threshold on this knowledge component. */
  readonly weakStudentCount: number;
}

export interface ClassAnalyticsStudent {
  readonly studentId: string;
  readonly studentCode: string;
  readonly fullName: string;
  /** Null when the student has no mastery data in this class yet. */
  readonly mastery: number | null;
  readonly atRisk: boolean;
  readonly weakestTopic: string | null;
  readonly lastSeenAt: Date | null;
  readonly daysInactive: number | null;
}

export interface ClassAnalytics {
  readonly classId: string;
  readonly className: string;
  readonly classCode: string;
  readonly studentCount: number;
  readonly avgMastery: number | null;
  readonly atRiskCount: number;
  readonly delta: number | null;
  /** Knowledge components, weakest first. */
  readonly kcStats: ClassAnalyticsKc[];
  /** Lowest mastery first; students without data last. */
  readonly students: ClassAnalyticsStudent[];
}