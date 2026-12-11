import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, type EntityManager } from 'typeorm';
import { BKT_PARAMS, MIN_CONFIDENT_ATTEMPTS } from '../constants/bkt.constant.js';
import { StudentAiFeedback } from '../entities/student-ai-feedback.entity.js';
import { StudentKcMastery } from '../entities/student-kc-mastery.entity.js';
import { toKcFeedbackView, type KcFeedbackView, type SaveFeedbackInput } from '../types/feedback.type.js';
import { updateKnowledge } from '../utils/bkt.util.js';
import { masteryLevelOf, type MasteryLevelKey } from '../utils/mastery-level.util.js';

const PRECISION = 1000; // cột numeric(4,3)
const round3 = (value: number): number => Math.round(value * PRECISION) / PRECISION;

export interface RecordedAnswer {
  readonly studentId: string;
  readonly kcId: string;
  /** quiz_instance_answers.id; mỗi câu trả lời chỉ được ghi vào lịch sử mastery một lần. */
  readonly answerId: string;
  readonly isCorrect: boolean;
}

/** Hồ sơ mastery rút gọn của một topic, đủ để module khác quyết định hỏi gì. */
export interface KcMasteryProfile {
  readonly level: MasteryLevelKey;
  /** false khi số lần làm còn ít (dưới MIN_CONFIDENT_ATTEMPTS). */
  readonly confident: boolean;
}

/** Mastery của một (sinh viên, topic): p_know của BKT cùng số lần làm. */
export interface KcMasteryPoint {
  readonly pMastery: number;
  readonly attemptsCount: number;
  readonly level: MasteryLevelKey;
  readonly confident: boolean;
}

/** Cổng để module khác cập nhật và đọc mastery của sinh viên. */
@Injectable()
export class MasteryFacade {
  constructor(
    @InjectRepository(StudentKcMastery) private readonly mastery: Repository<StudentKcMastery>,
    @InjectRepository(StudentAiFeedback) private readonly feedbacks: Repository<StudentAiFeedback>,
  ) {}

  /**
   * Cập nhật p_know của (sinh viên, KC) bằng BKT cơ bản và ghi lịch sử trước/sau.
   * Chạy trong transaction của người gọi (`manager`) để câu trả lời và mastery cùng thành công hoặc cùng bị huỷ.
   * Khoá hàng mastery khi cập nhật, vì BKT phụ thuộc thứ tự nên hai câu đồng thời không được ghi đè nhau.
   */
  async recordAnswer(manager: EntityManager, input: RecordedAnswer): Promise<void> {
    const { studentId, kcId, answerId, isCorrect } = input;

    // 1 câu: tạo dòng nếu chưa có, và khoá hàng (DO UPDATE) rồi trả luôn giá trị hiện tại.
    const [current] = await manager.query<{ id: string; pMastery: string; attemptsCount: number }[]>(
      `INSERT INTO student_kc_mastery (student_id, kc_id, p_mastery, attempts_count, last_updated)
       VALUES ($1, $2, $3, 0, now())
       ON CONFLICT (student_id, kc_id) DO UPDATE SET last_updated = now()
       RETURNING id, p_mastery AS "pMastery", attempts_count AS "attemptsCount"`,
      [studentId, kcId, BKT_PARAMS.pInit],
    );

    const pBefore = Number(current.pMastery);
    const pAfter = round3(updateKnowledge(pBefore, isCorrect, BKT_PARAMS));

    // 1 câu: cập nhật mastery và ghi lịch sử cùng lúc.
    await manager.query(
      `WITH upd AS (
         UPDATE student_kc_mastery
            SET p_mastery = $2, attempts_count = attempts_count + 1, last_updated = now()
          WHERE id = $1
       )
       INSERT INTO student_kc_mastery_history (student_id, kc_id, answer_id, p_before, p_after)
       VALUES ($3, $4, $5, $6, $2)`,
      [current.id, pAfter, studentId, kcId, answerId, pBefore],
    );
  }

  /** Hồ sơ mastery của sinh viên theo từng topic; topic chưa có dòng nào thì không có trong kết quả. */
  async getTopicProfiles(studentId: string, kcIds: readonly string[]): Promise<Map<string, KcMasteryProfile>> {
    if (kcIds.length === 0) return new Map();
    const rows = await this.mastery.find({ where: { studentId, kcId: In([...kcIds]) } });
    return new Map(
      rows.map((row) => [
        row.kcId,
        { level: masteryLevelOf(row.pMastery), confident: row.attemptsCount >= MIN_CONFIDENT_ATTEMPTS },
      ]),
    );
  }

  /** p_know của sinh viên theo từng topic đã làm ít nhất một câu; topic chưa làm thì không có trong kết quả. */
  async getMasteryByKc(studentId: string, kcIds: readonly string[]): Promise<Map<string, KcMasteryPoint>> {
    if (kcIds.length === 0) return new Map();
    const rows = await this.mastery.find({ where: { studentId, kcId: In([...kcIds]) } });
    return new Map(
      rows
        .filter((row) => row.attemptsCount > 0)
        .map((row) => [
          row.kcId,
          {
            pMastery: row.pMastery,
            attemptsCount: row.attemptsCount,
            level: masteryLevelOf(row.pMastery),
            confident: row.attemptsCount >= MIN_CONFIDENT_ATTEMPTS,
          },
        ]),
    );
  }
  /** Lưu một đợt nhận xét sau quiz của (sinh viên, topic). */
  async saveFeedback(input: SaveFeedbackInput): Promise<void> {
    const segmentIds = [...new Set(input.weakPoints.flatMap((point) => point.segmentIds))];
    await this.feedbacks.insert({
      studentId: input.studentId,
      quizInstanceId: input.quizInstanceId,
      kcId: input.kcId,
      summary: input.summary,
      strengths: input.strengths.join('\n'),
      weaknesses: input.weakPoints.map((point) => point.label).join('\n'),
      weakPoints: [...input.weakPoints],
      suggestions: [...input.suggestions],
      performanceLevel: input.performanceLevel,
      answeredCount: input.answeredCount,
      correctCount: input.correctCount,
      recommendedSegmentIds: segmentIds,
    });
  }

  /** Thời điểm nhận xét gần nhất của sinh viên theo từng topic; câu trả lời sau mốc này là "câu mới" cần nhận xét. */
  async getFeedbackCheckpoints(studentId: string, kcIds: readonly string[]): Promise<Map<string, Date>> {
    const latest = await this.getLatestFeedbackByKc(studentId, kcIds);
    return new Map([...latest].map(([kcId, view]) => [kcId, view.createdAt]));
  }

  /** Nhận xét mới nhất của sinh viên theo từng topic; topic chưa có nhận xét thì không có trong kết quả. */
  async getLatestFeedbackByKc(studentId: string, kcIds: readonly string[]): Promise<Map<string, KcFeedbackView>> {
    if (kcIds.length === 0) return new Map();
    const rows = await this.feedbacks
      .createQueryBuilder('f')
      .distinctOn(['f.kcId'])
      .where('f.studentId = :studentId', { studentId })
      .andWhere('f.kcId IN (:...kcIds)', { kcIds: [...kcIds] })
      .orderBy('f.kcId')
      .addOrderBy('f.createdAt', 'DESC')
      .getMany();
    return new Map(rows.map((row) => [row.kcId, toKcFeedbackView(row)]));
  }

  /** Các nhận xét do một phiên quiz kích hoạt (rỗng nếu phiên chưa đủ số câu mới). */
  async getFeedbackOfQuiz(studentId: string, quizInstanceId: string): Promise<KcFeedbackView[]> {
    const rows = await this.feedbacks.find({
      where: { studentId, quizInstanceId },
      order: { createdAt: 'ASC' },
    });
    return rows.map(toKcFeedbackView);
  }
}