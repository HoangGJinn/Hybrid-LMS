import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Question } from '../entities/question.entity.js';
import { QuestionStatus } from '../enums/question-status.enum.js';

/** Public facade for querying approved question bank counts. */
@Injectable()
export class QuestionBankFacade {
  constructor(@InjectRepository(Question) private readonly questions: Repository<Question>) {}

  /** Approved question counts per KC; topics with 0 questions are omitted. */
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
