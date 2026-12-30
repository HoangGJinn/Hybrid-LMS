import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { ClassAccessPolicy } from '../policies/class-access.policy.js';
import {
  LecturerAnalyticsRepository,
  type AnalyticsEnrollmentRow,
} from '../repositories/lecturer-analytics.repository.js';
import type {
  ClassAnalytics,
  ClassAnalyticsStudent,
  LecturerAnalytics,
  LecturerAnalyticsAtRiskClass,
  LecturerAnalyticsAtRiskStudent,
  LecturerAnalyticsClass,
  LecturerAnalyticsThresholds,
} from '../types/lecturer-analytics.type.js';
import {
  aggregateClassMastery,
  daysSince,
  groupByClass,
  masteryDelta,
  mean,
  round3,
} from '../utils/analytics-mastery.util.js';

/** A student below this mastery in a class is "at risk" in that class. */
export const STUDENT_AT_RISK_BELOW = 0.4;
/** A class whose average mastery is below this "needs attention". */
export const CLASS_NEEDS_ATTENTION_BELOW = 0.55;
/** The trend ("+3 pts") compares today with this many days ago. */
export const DELTA_WINDOW_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export const THRESHOLDS: LecturerAnalyticsThresholds = {
  studentAtRisk: STUDENT_AT_RISK_BELOW,
  classNeedsAttention: CLASS_NEEDS_ATTENTION_BELOW,
};

/** Rows of one class that carry a student (a class with no students has one row with null student fields). */
const enrolled = (rows: readonly AnalyticsEnrollmentRow[] | undefined) =>
  (rows ?? []).filter(
    (r): r is AnalyticsEnrollmentRow & {
      studentId: string;
      studentCode: string;
      fullName: string;
    } => r.studentId !== null && r.studentCode !== null && r.fullName !== null,
  );

/** Lowest mastery first; classes without data last. */
const byMasteryAsc = (a: LecturerAnalyticsClass, b: LecturerAnalyticsClass) => {
  if (a.avgMastery === null && b.avgMastery === null)
    return a.classCode.localeCompare(b.classCode);
  if (a.avgMastery === null) return 1;
  if (b.avgMastery === null) return -1;
  return a.avgMastery - b.avgMastery || a.classCode.localeCompare(b.classCode);
};

interface EnrolledStudent {
  readonly studentId: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly lastSeenAt: Date | null;
}

const recordAtRiskEntry = (
  atRiskByStudent: Map<string, LecturerAnalyticsAtRiskStudent>,
  student: EnrolledStudent,
  entry: LecturerAnalyticsAtRiskClass,
  now: Date,
): void => {
  const existing = atRiskByStudent.get(student.studentId);
  if (existing) {
    existing.classes.push(entry);
    return;
  }
  atRiskByStudent.set(student.studentId, {
    studentId: student.studentId,
    studentCode: student.studentCode,
    fullName: student.fullName,
    mastery: entry.mastery,
    classes: [entry],
    lastSeenAt: student.lastSeenAt,
    daysInactive: daysSince(student.lastSeenAt, now),
  });
};

const summarizeClassOverview = (params: {
  classId: string;
  rows: readonly AnalyticsEnrollmentRow[];
  currentRows: Parameters<typeof aggregateClassMastery>[0];
  pastRows: Parameters<typeof aggregateClassMastery>[0];
  allStudentMastery: number[];
  atRiskByStudent: Map<string, LecturerAnalyticsAtRiskStudent>;
  now: Date;
}): LecturerAnalyticsClass => {
  const {
    classId,
    rows,
    currentRows,
    pastRows,
    allStudentMastery,
    atRiskByStudent,
    now,
  } = params;
  const head = rows[0];
  const students = enrolled(rows);
  const stat = aggregateClassMastery(currentRows, STUDENT_AT_RISK_BELOW);
  const pastStat = aggregateClassMastery(pastRows, STUDENT_AT_RISK_BELOW);

  let atRiskCount = 0;
  for (const student of students) {
    const s = stat.students.get(student.studentId);
    if (!s) continue;
    allStudentMastery.push(s.mastery);
    if (s.mastery >= STUDENT_AT_RISK_BELOW) continue;
    atRiskCount += 1;
    recordAtRiskEntry(
      atRiskByStudent,
      student,
      {
        classId,
        className: head.className,
        classCode: head.classCode,
        mastery: round3(s.mastery),
        weakestTopic: s.weakestKcName,
      },
      now,
    );
  }

  return {
    classId,
    className: head.className,
    classCode: head.classCode,
    subjectCode: head.subjectCode,
    studentCount: students.length,
    avgMastery: stat.avgMastery === null ? null : round3(stat.avgMastery),
    atRiskCount,
    needsAttention:
      stat.avgMastery !== null && stat.avgMastery < CLASS_NEEDS_ATTENTION_BELOW,
    weakestTopic: stat.weakestKcName,
    delta: masteryDelta(stat.avgMastery, pastStat.avgMastery),
  };
};

@Injectable()
export class LecturerAnalyticsService {
  constructor(
    private readonly repo: LecturerAnalyticsRepository,
    private readonly classAccessPolicy: ClassAccessPolicy,
  ) {}

  /**
   * Overview of every class the lecturer teaches in one semester (default: the newest one).
   * Mastery data comes from `student_kc_mastery`; students without data are neither averaged nor flagged.
   */
  async getOverview(
    lecturerId: string,
    semesterId: string | undefined,
    now: Date,
  ): Promise<LecturerAnalytics> {
    const semesters = (await this.repo.findSemesters(lecturerId)).map((s) => ({
      id: s.id,
      name: s.name,
    }));
    const semester =
      semesters.find((s) => s.id === semesterId) ?? semesters[0] ?? null;

    if (!semester) {
      return {
        semester: null,
        semesters,
        thresholds: THRESHOLDS,
        summary: {
          classCount: 0,
          studentCount: 0,
          avgMastery: null,
          studentsAtRisk: 0,
          classesNeedingAttention: 0,
        },
        classes: [],
        atRiskStudents: [],
      };
    }

    const enrollments = await this.repo.findLecturerEnrollments(
      lecturerId,
      semester.id,
    );
    const enrollmentsByClass = groupByClass(enrollments);
    const classIds = [...enrollmentsByClass.keys()];
    const weekAgo = new Date(now.getTime() - DELTA_WINDOW_DAYS * DAY_MS);

    const [currentRows, pastRows] = await Promise.all([
      this.repo.findCurrentMastery(classIds),
      this.repo.findMasteryAsOf(classIds, weekAgo),
    ]);
    const currentByClass = groupByClass(currentRows);
    const pastByClass = groupByClass(pastRows);

    const classes: LecturerAnalyticsClass[] = [];
    const allStudentMastery: number[] = [];
    const atRiskByStudent = new Map<string, LecturerAnalyticsAtRiskStudent>();

    for (const [classId, rows] of enrollmentsByClass) {
      classes.push(
        summarizeClassOverview({
          classId,
          rows,
          currentRows: currentByClass.get(classId) ?? [],
          pastRows: pastByClass.get(classId) ?? [],
          allStudentMastery,
          atRiskByStudent,
          now,
        }),
      );
    }

    classes.sort(byMasteryAsc);

    const atRiskStudents = [...atRiskByStudent.values()]
      .map((s) => {
        const sorted = [...s.classes].sort((a, b) => a.mastery - b.mastery);
        return { ...s, classes: sorted, mastery: sorted[0].mastery };
      })
      .sort(
        (a, b) =>
          b.classes.length - a.classes.length ||
          a.mastery - b.mastery ||
          a.fullName.localeCompare(b.fullName),
      );

    const avgMastery = mean(allStudentMastery);

    return {
      semester,
      semesters,
      thresholds: THRESHOLDS,
      summary: {
        classCount: classes.length,
        // A student enrolled in two of the lecturer's classes counts once.
        studentCount: new Set(
          enrollments.flatMap((r) => (r.studentId ? [r.studentId] : [])),
        ).size,
        avgMastery: avgMastery === null ? null : round3(avgMastery),
        studentsAtRisk: atRiskStudents.length,
        classesNeedingAttention: classes.filter((c) => c.needsAttention).length,
      },
      classes,
      atRiskStudents,
    };
  }

  /** Detail of one class: weakest knowledge components first and every student with their mastery. */
  async getClassAnalytics(
    classId: string,
    user: AuthenticatedUser,
    now: Date,
  ): Promise<ClassAnalytics> {
    const header = await this.repo.findClassHeader(classId);
    if (!header || header.deletedAt) {
      throw new NotFoundException('Class not found');
    }
    this.classAccessPolicy.assertCanManage(header, user);

    const enrollments = await this.repo.findClassEnrollments(classId);
    const weekAgo = new Date(now.getTime() - DELTA_WINDOW_DAYS * DAY_MS);
    const [currentRows, pastRows] = await Promise.all([
      this.repo.findCurrentMastery([classId]),
      this.repo.findMasteryAsOf([classId], weekAgo),
    ]);

    const stat = aggregateClassMastery(currentRows, STUDENT_AT_RISK_BELOW);
    const pastStat = aggregateClassMastery(pastRows, STUDENT_AT_RISK_BELOW);

    const students: ClassAnalyticsStudent[] = enrolled(enrollments)
      .map((e) => {
        const s = stat.students.get(e.studentId);
        return {
          studentId: e.studentId,
          studentCode: e.studentCode,
          fullName: e.fullName,
          mastery: s ? round3(s.mastery) : null,
          atRisk: s !== undefined && s.mastery < STUDENT_AT_RISK_BELOW,
          weakestTopic: s?.weakestKcName ?? null,
          lastSeenAt: e.lastSeenAt,
          daysInactive: daysSince(e.lastSeenAt, now),
        };
      })
      .sort((a, b) => {
        if (a.mastery === null && b.mastery === null)
          return a.fullName.localeCompare(b.fullName);
        if (a.mastery === null) return 1;
        if (b.mastery === null) return -1;
        return a.mastery - b.mastery || a.fullName.localeCompare(b.fullName);
      });

    return {
      classId: header.id,
      className: header.name,
      classCode: header.classCode,
      studentCount: students.length,
      avgMastery: stat.avgMastery === null ? null : round3(stat.avgMastery),
      atRiskCount: students.filter((s) => s.atRisk).length,
      delta: masteryDelta(stat.avgMastery, pastStat.avgMastery),
      kcStats: stat.kcs.map((k) => ({
        kcId: k.kcId,
        kcName: k.kcName,
        avgMastery: round3(k.avgMastery),
        weakStudentCount: k.weakStudentCount,
      })),
      students,
    };
  }
}