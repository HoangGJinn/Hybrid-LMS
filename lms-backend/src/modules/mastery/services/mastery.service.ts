import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { AcademicFacade } from '../../academic/facades/academic.facade.js';
import { DocumentFacade } from '../../document/facades/document.facade.js';
import { StudentKcMastery } from '../entities/student-kc-mastery.entity.js';
import {
  HISTORY_LIMIT,
  KcMasteryView,
  RECENT_POINTS_LIMIT,
  type ClassMasteryView,
  type KcCourseRef,
  type KcHistoryEntryView,
  type KcStats,
} from '../types/mastery-views.type.js';
import { groupBy } from '../utils/group-by.util.js';

interface CourseRow {
  kcId: string;
  id: string;
  code: string;
  name: string;
}
interface CorrectRow {
  kcId: string;
  correct: number;
}
interface RecentRow {
  kcId: string;
  pAfter: string | number;
  isCorrect: boolean;
}
interface HistoryRow {
  answerId: string;
  answeredAt: Date;
  isCorrect: boolean;
  pBefore: string | number;
  pAfter: string | number;
  stem: string | null;
}

@Injectable()
export class MasteryService {
  constructor(
    @InjectRepository(StudentKcMastery) private readonly mastery: Repository<StudentKcMastery>,
    private readonly academic: AcademicFacade,
    private readonly documents: DocumentFacade,
  ) {}

  /** Mastery theo KC của sinh viên (chỉ KC đã có ít nhất một lần làm), kèm số câu đúng, xu hướng gần đây và các khoá học chứa topic. */
  async listKcMastery(studentId: string): Promise<KcMasteryView[]> {
    const rows = await this.mastery.find({
      where: { studentId, attemptsCount: MoreThan(0) },
      relations: { knowledgeComponent: true },
      order: { knowledgeComponent: { name: 'ASC' } },
    });
    if (rows.length === 0) return [];
    const [stats, courses] = await Promise.all([
      this.loadStats(studentId),
      this.loadCourses(
        studentId,
        rows.map((row) => row.kcId),
      ),
    ]);
    return rows.map((row) => KcMasteryView.from(row, stats.get(row.kcId), courses.get(row.kcId)));
  }

  /** Các câu trả lời gần nhất đã làm thay đổi mastery của một topic, cũ → mới. */
  async getKcHistory(studentId: string, kcId: string): Promise<KcHistoryEntryView[]> {
    const rows = await this.mastery.query<HistoryRow[]>(
      `SELECT h.answer_id AS "answerId", a.answered_at AS "answeredAt", a.is_correct AS "isCorrect",
              h.p_before AS "pBefore", h.p_after AS "pAfter", q.stem AS "stem"
         FROM student_kc_mastery_history h
         JOIN quiz_instance_answers a ON a.id = h.answer_id
         LEFT JOIN quiz_instance_questions qi ON qi.id = a.question_id
         LEFT JOIN questions q ON q.id = qi.question_id
        WHERE h.student_id = $1 AND h.kc_id = $2
        ORDER BY a.answered_at DESC
        LIMIT $3`,
      [studentId, kcId, HISTORY_LIMIT],
    );
    return rows
      .map((r) => ({
        answerId: r.answerId,
        answeredAt: r.answeredAt,
        isCorrect: r.isCorrect,
        pBefore: Number(r.pBefore),
        pAfter: Number(r.pAfter),
        stem: r.stem,
      }))
      .reverse();
  }

  /** Giảng viên: mọi sinh viên của lớp đối chiếu với mọi topic của tài liệu trong lớp. */
  async getClassMastery(classId: string, user: AuthenticatedUser): Promise<ClassMasteryView> {
    const [roster, topics] = await Promise.all([
      this.academic.getClassRoster(classId, user),
      this.documents.getClassTopics(classId, user),
    ]);
    const rows =
      roster.length === 0 || topics.length === 0
        ? []
        : await this.mastery.find({
            where: {
              studentId: In(roster.map((s) => s.id)),
              kcId: In(topics.map((t) => t.kcId)),
              attemptsCount: MoreThan(0),
            },
          });
    const byStudent = groupBy(rows, (r) => r.studentId);
    const topicOrder = new Map(topics.map((t, i) => [t.kcId, i]));
    return {
      topics,
      students: roster.map((s) => ({
        id: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        cells: (byStudent.get(s.id) ?? [])
          .map((r) => ({ kcId: r.kcId, pMastery: r.pMastery, attemptsCount: r.attemptsCount }))
          .sort((a, b) => (topicOrder.get(a.kcId) ?? 0) - (topicOrder.get(b.kcId) ?? 0)),
      })),
    };
  }

  /**
   * Với mỗi topic, các lớp sinh viên đang học (còn hoạt động) có tài liệu hiển thị gắn topic đó.
   * Điều kiện hiển thị giống trang dashboard của sinh viên: section và item còn hiển thị, chưa bị xoá.
   * Sắp xếp theo mã lớp để thứ tự ổn định giữa các lần gọi.
   */
  private async loadCourses(
    studentId: string,
    kcIds: readonly string[],
  ): Promise<Map<string, KcCourseRef[]>> {
    const rows = await this.mastery.query<CourseRow[]>(
      `SELECT DISTINCT d.kc_id AS "kcId", c.id AS "id", c.class_code AS "code", c.name AS "name"
         FROM class_students cs
         JOIN classes c ON c.id = cs.class_id AND c.deleted_at IS NULL AND c.is_active = true
         JOIN sections sec ON sec.class_id = c.id AND sec.is_visible = true
         JOIN section_items si ON si.section_id = sec.id
                              AND si.document_id IS NOT NULL
                              AND si.is_visible = true
                              AND si.deleted_at IS NULL
         JOIN documents d ON d.id = si.document_id
        WHERE cs.student_id = $1 AND d.kc_id = ANY($2::uuid[])
        ORDER BY c.class_code ASC`,
      [studentId, [...kcIds]],
    );
    const byKc = groupBy(rows, (r) => r.kcId);
    return new Map(
      [...byKc].map(([kcId, list]) => [kcId, list.map((r) => ({ id: r.id, code: r.code, name: r.name }))]),
    );
  }

  private async loadStats(studentId: string): Promise<Map<string, KcStats>> {
    const [correct, recent] = await Promise.all([
      this.mastery.query<CorrectRow[]>(
        `SELECT h.kc_id AS "kcId", COUNT(*) FILTER (WHERE a.is_correct)::int AS "correct"
           FROM student_kc_mastery_history h
           JOIN quiz_instance_answers a ON a.id = h.answer_id
          WHERE h.student_id = $1
          GROUP BY h.kc_id`,
        [studentId],
      ),
      this.mastery.query<RecentRow[]>(
        `SELECT t."kcId", t."pAfter", t."isCorrect" FROM (
           SELECT h.kc_id AS "kcId", h.p_after AS "pAfter", a.is_correct AS "isCorrect",
                  ROW_NUMBER() OVER (PARTITION BY h.kc_id ORDER BY a.answered_at DESC) AS rn
             FROM student_kc_mastery_history h
             JOIN quiz_instance_answers a ON a.id = h.answer_id
            WHERE h.student_id = $1
         ) t
          WHERE t.rn <= $2
          ORDER BY t."kcId", t.rn DESC`,
        [studentId, RECENT_POINTS_LIMIT],
      ),
    ]);
    const correctByKc = new Map(correct.map((r) => [r.kcId, r.correct]));
    const recentByKc = groupBy(recent, (r) => r.kcId);
    const stats = new Map<string, KcStats>();
    for (const [kcId, list] of recentByKc) {
      stats.set(kcId, {
        correctCount: correctByKc.get(kcId) ?? 0,
        recentPoints: list.map((r) => Number(r.pAfter)),
        recentResults: list.map((r) => r.isCorrect),
      });
    }
    return stats;
  }
}
