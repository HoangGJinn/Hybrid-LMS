import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Question } from '../entities/question.entity.js';
import { QuestionStatus } from '../enums/question-status.enum.js';

/** Cổng để module khác hỏi về ngân hàng câu hỏi. Chỉ câu đã duyệt (APPROVED) mới thuộc ngân hàng. */
@Injectable()
export class QuestionBankFacade {
  constructor(@InjectRepository(Question) private readonly questions: Repository<Question>) {}

  /** Số câu đã duyệt của từng topic; topic chưa có câu nào thì không có trong kết quả. */
  async countApprovedByKc(kcIds: readonly string[]): Promise<Map<string, number>> {
    if (kcIds.length === 0) return new Map();
    const rows = await this.questions
      .createQueryBuilder('q')
      .select('q.kcId', 'kcId')
      .addSelect('COUNT(*)', 'count')
      .where('q.status = :status', { status: QuestionStatus.APPROVED })
      .andWhere('q.kcId IN (:...kcIds)', { kcIds: [...kcIds] })
      .groupBy('q.kcId')
      .getRawMany<{ kcId: string; count: string }>();
    return new Map(rows.map((r) => [r.kcId, Number(r.count)]));
  }
}
