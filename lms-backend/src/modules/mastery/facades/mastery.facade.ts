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
  readonly answerId: string;
  readonly isCorrect: boolean;
}

export interface KcMasteryProfile {
  readonly level: MasteryLevelKey;
  readonly confident: boolean;
}

export interface KcMasteryPoint {
  readonly pMastery: number;
  readonly attemptsCount: number;
  readonly level: MasteryLevelKey;
  readonly confident: boolean;
}

/** Public facade for reading and updating student BKT mastery. */
@Injectable()
export class MasteryFacade {
  constructor(
    @InjectRepository(StudentKcMastery) private readonly mastery: Repository<StudentKcMastery>,
    @InjectRepository(StudentAiFeedback) private readonly feedbacks: Repository<StudentAiFeedback>,
  ) {}

  /**
   * Updates BKT p_know and appends a history row within the caller transaction.
   * Locks the mastery row during update so concurrent answers stay ordered.
   */
  async recordAnswer(manager: EntityManager, input: RecordedAnswer): Promise<void> {
    const { studentId, kcId, answerId, isCorrect } = input;

    // Upsert and lock mastery row in one query.
    const [current] = await manager.query<{ id: string; pMastery: string; attemptsCount: number }[]>(
      `INSERT INTO student_kc_mastery (student_id, kc_id, p_mastery, attempts_count, last_updated)
       VALUES ($1, $2, $3, 0, now())
       ON CONFLICT (student_id, kc_id) DO UPDATE SET last_updated = now()
       RETURNING id, p_mastery AS "pMastery", attempts_count AS "attemptsCount"`,
      [studentId, kcId, BKT_PARAMS.pInit],
    );

    const pBefore = Number(current.pMastery);
    const pAfter = round3(updateKnowledge(pBefore, isCorrect, BKT_PARAMS));

    // Update mastery and append history in one query.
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

  async getFeedbackCheckpoints(studentId: string, kcIds: readonly string[]): Promise<Map<string, Date>> {
    const latest = await this.getLatestFeedbackByKc(studentId, kcIds);
    return new Map([...latest].map(([kcId, view]) => [kcId, view.createdAt]));
  }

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

  async getFeedbackOfQuiz(studentId: string, quizInstanceId: string): Promise<KcFeedbackView[]> {
    const rows = await this.feedbacks.find({
      where: { studentId, quizInstanceId },
      order: { createdAt: 'ASC' },
    });
    return rows.map(toKcFeedbackView);
  }
}