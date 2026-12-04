import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { BKT_PARAMS } from '../constants/bkt.constant.js';
import { StudentKcMasteryHistory } from '../entities/student-kc-mastery-history.entity.js';
import { StudentKcMastery } from '../entities/student-kc-mastery.entity.js';
import { updateKnowledge } from '../utils/bkt.util.js';

const PRECISION = 1000; // cột numeric(4,3)
const round3 = (value: number): number => Math.round(value * PRECISION) / PRECISION;

export interface RecordedAnswer {
  readonly studentId: string;
  readonly kcId: string;
  /** quiz_instance_answers.id; mỗi câu trả lời chỉ được ghi vào lịch sử mastery một lần. */
  readonly answerId: string;
  readonly isCorrect: boolean;
}

/** Cổng để module khác cập nhật mastery của sinh viên. */
@Injectable()
export class MasteryFacade {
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
}