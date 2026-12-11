import { Injectable } from '@nestjs/common';
import { InjectEntityManager } from '@nestjs/typeorm';
import { EntityManager } from 'typeorm';

export interface AnalyticsSemesterRow {
  readonly id: string;
  readonly name: string;
}

/** One enrolled student of a class. A class without students yields one row with null student fields. */
export interface AnalyticsEnrollmentRow {
  readonly classId: string;
  readonly className: string;
  readonly classCode: string;
  readonly subjectCode: string;
  readonly studentId: string | null;
  readonly studentCode: string | null;
  readonly fullName: string | null;
  readonly lastSeenAt: Date | null;
}

/** One mastery value of an enrolled student on a knowledge component of the class's subject. */
export interface AnalyticsMasteryRow {
  readonly classId: string;
  readonly studentId: string;
  readonly kcId: string;
  readonly kcName: string;
  readonly pMastery: number;
}

export interface AnalyticsClassHeaderRow {
  readonly id: string;
  readonly name: string;
  readonly classCode: string;
  readonly lecturerId: string;
  readonly isActive: boolean;
  readonly deletedAt: Date | null;
}

@Injectable()
export class LecturerAnalyticsRepository {
  constructor(@InjectEntityManager() private readonly em: EntityManager) {}

  /** Semesters in which the lecturer teaches (not deleted) classes, newest first. */
  findSemesters(lecturerId: string): Promise<AnalyticsSemesterRow[]> {
    return this.em.query(
      `SELECT DISTINCT sem.id, sem.name, sem.start_date AS "startDate"
         FROM classes c
         INNER JOIN semesters sem ON sem.id = c.semester_id
         WHERE c.lecturer_id = $1 AND c.deleted_at IS NULL
         ORDER BY sem.start_date DESC`,
      [lecturerId],
    );
  }

  /** Classes of the lecturer in a semester, with their enrolled students. */
  findLecturerEnrollments(
    lecturerId: string,
    semesterId: string,
  ): Promise<AnalyticsEnrollmentRow[]> {
    return this.em.query(
      `SELECT
         c.id AS "classId",
         c.name AS "className",
         c.class_code AS "classCode",
         COALESCE(sub.subject_code, '') AS "subjectCode",
         s.user_id AS "studentId",
         s.student_code AS "studentCode",
         u.full_name AS "fullName",
         u.last_seen_at AS "lastSeenAt"
       FROM classes c
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN class_students cs ON cs.class_id = c.id
       LEFT JOIN students s ON s.user_id = cs.student_id
       LEFT JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
       WHERE c.lecturer_id = $1
         AND c.semester_id = $2
         AND c.deleted_at IS NULL
         AND c.is_active = true
         AND (cs.student_id IS NULL OR u.id IS NOT NULL)
       ORDER BY c.class_code ASC, u.full_name ASC`,
      [lecturerId, semesterId],
    );
  }

  /** Enrolled students of a single class (used by the class detail page). */
  findClassEnrollments(classId: string): Promise<AnalyticsEnrollmentRow[]> {
    return this.em.query(
      `SELECT
         c.id AS "classId",
         c.name AS "className",
         c.class_code AS "classCode",
         COALESCE(sub.subject_code, '') AS "subjectCode",
         s.user_id AS "studentId",
         s.student_code AS "studentCode",
         u.full_name AS "fullName",
         u.last_seen_at AS "lastSeenAt"
       FROM classes c
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN class_students cs ON cs.class_id = c.id
       LEFT JOIN students s ON s.user_id = cs.student_id
       LEFT JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
       WHERE c.id = $1
         AND c.deleted_at IS NULL
         AND (cs.student_id IS NULL OR u.id IS NOT NULL)
       ORDER BY u.full_name ASC`,
      [classId],
    );
  }

  /**
   * Current mastery of the enrolled students on the knowledge components of each class's subject.
   * Pairs without a `student_kc_mastery` row are simply absent (the student has not practised that topic yet).
   */
  findCurrentMastery(classIds: string[]): Promise<AnalyticsMasteryRow[]> {
    if (classIds.length === 0) return Promise.resolve([]);
    return this.em.query(
      `SELECT
         c.id AS "classId",
         cs.student_id AS "studentId",
         kc.id AS "kcId",
         kc.name AS "kcName",
         m.p_mastery::float8 AS "pMastery"
       FROM classes c
       INNER JOIN class_students cs ON cs.class_id = c.id
       INNER JOIN knowledge_components kc ON kc.subject_id = c.subject_id
       INNER JOIN student_kc_mastery m
         ON m.student_id = cs.student_id AND m.kc_id = kc.id
       WHERE c.id = ANY($1::uuid[])`,
      [classIds],
    );
  }

  /**
   * Mastery as it stood at `asOf`: the last `p_after` recorded at or before that moment, per (student, knowledge component).
   * Used for the "+3 pts / -5 pts" trend; pairs with no history before `asOf` are absent.
   */
  findMasteryAsOf(
    classIds: string[],
    asOf: Date,
  ): Promise<Omit<AnalyticsMasteryRow, 'kcName'>[]> {
    if (classIds.length === 0) return Promise.resolve([]);
    return this.em.query(
      `SELECT
         c.id AS "classId",
         h.student_id AS "studentId",
         h.kc_id AS "kcId",
         h.p_after::float8 AS "pMastery"
       FROM classes c
       INNER JOIN class_students cs ON cs.class_id = c.id
       INNER JOIN knowledge_components kc ON kc.subject_id = c.subject_id
       INNER JOIN LATERAL (
         SELECT sh.student_id, sh.kc_id, sh.p_after
         FROM student_kc_mastery_history sh
         WHERE sh.student_id = cs.student_id
           AND sh.kc_id = kc.id
           AND sh.recorded_at <= $2
         ORDER BY sh.recorded_at DESC
         LIMIT 1
       ) h ON true
       WHERE c.id = ANY($1::uuid[])`,
      [classIds, asOf],
    );
  }

  /** Minimal class row for access checks on the detail endpoint. */
  async findClassHeader(classId: string): Promise<AnalyticsClassHeaderRow | null> {
    const rows = (await this.em.query(
      `SELECT
         c.id,
         c.name,
         c.class_code AS "classCode",
         c.lecturer_id AS "lecturerId",
         c.is_active AS "isActive",
         c.deleted_at AS "deletedAt"
       FROM classes c
       WHERE c.id = $1`,
      [classId],
    )) as AnalyticsClassHeaderRow[];
    return rows[0] ?? null;
  }
}