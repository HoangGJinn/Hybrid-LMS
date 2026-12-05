import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, type EntityManager } from 'typeorm';
import { BKT_PARAMS, MIN_CONFIDENT_ATTEMPTS } from '../constants/bkt.constant.js';
import { StudentKcMasteryHistory } from '../entities/student-kc-mastery-history.entity.js';
import { StudentKcMastery } from '../entities/student-kc-mastery.entity.js';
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
  constructor(@InjectRepository(StudentKcMastery) private readonly mastery: Repository<StudentKcMastery>) {}

  /**
   * Cập nhật p_know của (sinh viên, KC) bằng BKT cơ bản và ghi lịch sử trước/sau.
   * Chạy trong transaction của người gọi (`manager`) để câu trả lời và mastery cùng thành công hoặc cùng bị huỷ.
   * Khoá hàng mastery khi cập nhật, vì BKT phụ thuộc thứ tự nên hai câu đồng thời không được ghi đè nhau.
   */
  async recordAnswer(manager: EntityManager, input: RecordedAnswer): Promise<void> {
    const { studentId, kcId, answerId, isCorrect } = input;
    await manager
      .createQueryBuilder()
      .insert()
      .into(StudentKcMastery)
      .values({
        studentId,
        kcId,
        pMastery: BKT_PARAMS.pInit,
        attemptsCount: 0,
        lastUpdated: new Date(),
      })
      .orIgnore()
      .execute();
    const mastery = await manager.findOneOrFail(StudentKcMastery, {
      where: { studentId, kcId },
      lock: { mode: 'pessimistic_write' },
    });

    const pBefore = mastery.pMastery;
    const pAfter = round3(updateKnowledge(pBefore, isCorrect, BKT_PARAMS));
    await manager.update(
      StudentKcMastery,
      { id: mastery.id },
      {
        pMastery: pAfter,
        attemptsCount: mastery.attemptsCount + 1,
        lastUpdated: new Date(),
      },
    );
    await manager.insert(StudentKcMasteryHistory, { studentId, kcId, answerId, pBefore, pAfter });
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
}
