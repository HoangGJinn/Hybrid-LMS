/**
 * Mastery values are ratios 0..1 (same scale as the student side), `delta` is a change in ratio points
 * (0.03 = "+3 pts"). `null` always means "no data yet", never zero.
 */

// ---------------------------------------------------------------------------
// Overview: GET /api/lecturer/analytics
// ---------------------------------------------------------------------------

export interface AnalyticsThresholds {
  /** A student below this mastery in a class is at risk in that class. */
  studentAtRisk: number;
  /** A class whose average mastery is below this needs attention. */
  classNeedsAttention: number;
}

export interface AnalyticsSemester {
  id: string;
  name: string;
}

export interface LecturerAnalyticsSummary {
  classCount: number;
  studentCount: number;
  avgMastery: number | null;
  /** Distinct students at risk in at least one class. */
  studentsAtRisk: number;
  classesNeedingAttention: number;
}

export interface AnalyticsClassSummary {
  classId: string;
  className: string;
  classCode: string;
  subjectCode: string;
  studentCount: number;
  avgMastery: number | null;
  atRiskCount: number;
  needsAttention: boolean;
  weakestTopic: string | null;
  delta: number | null;
}

export interface AtRiskClass {
  classId: string;
  className: string;
  classCode: string;
  mastery: number;
  weakestTopic: string | null;
}

export interface AtRiskStudent {
  studentId: string;
  studentCode: string;
  fullName: string;
  /** Lowest mastery over the classes where the student is at risk. */
  mastery: number;
  /** Weakest class first. */
  classes: AtRiskClass[];
  /** ISO date string. */
  lastSeenAt: string | null;
  daysInactive: number | null;
}

export interface LecturerAnalytics {
  semester: AnalyticsSemester | null;
  semesters: AnalyticsSemester[];
  thresholds: AnalyticsThresholds;
  summary: LecturerAnalyticsSummary;
  /** Lowest mastery first. */
  classes: AnalyticsClassSummary[];
  /** At risk in several classes first, then lowest mastery first. */
  atRiskStudents: AtRiskStudent[];
}

// ---------------------------------------------------------------------------
// Class detail: GET /api/classes/:id/analytics
// ---------------------------------------------------------------------------

export interface KcClassStat {
  kcId: string;
  kcName: string;
  avgMastery: number;
  /** Students of the class below the at-risk threshold on this topic. */
  weakStudentCount: number;
}

export interface ClassStudentStat {
  studentId: string;
  studentCode: string;
  fullName: string;
  mastery: number | null;
  atRisk: boolean;
  weakestTopic: string | null;
  lastSeenAt: string | null;
  daysInactive: number | null;
}

export interface ClassAnalytics {
  classId: string;
  className: string;
  classCode: string;
  studentCount: number;
  avgMastery: number | null;
  atRiskCount: number;
  delta: number | null;
  /** Weakest first. */
  kcStats: KcClassStat[];
  /** Lowest mastery first, students without data last. */
  students: ClassStudentStat[];
}