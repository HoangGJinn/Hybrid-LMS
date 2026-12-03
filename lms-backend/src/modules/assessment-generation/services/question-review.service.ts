import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Role } from '../../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { bloomForDifficulty } from '../constants/difficulty-scale.constant.js';
import {
  ReviewDecision,
  type ListQuestionsQueryDto,
  type ReviewQuestionsDto,
  type UpdateQuestionDto,
} from '../dto/question-review.dto.js';
import { QuestionOption } from '../entities/question-option.entity.js';
import { Question } from '../entities/question.entity.js';
import { QuestionStatus } from '../enums/question-status.enum.js';
import { QuestionType } from '../enums/question-type.enum.js';
import { QuestionDraftView } from '../types/generation-views.type.js';
import { countBlanks, findOptionProblem } from '../utils/question-draft.util.js';

const DEFAULT_PAGE_SIZE = 50;

/** Giảng viên xem, sửa và duyệt câu hỏi nháp; chỉ câu APPROVED mới thuộc ngân hàng câu hỏi. */
@Injectable()
export class QuestionReviewService {
  constructor(@InjectRepository(Question) private readonly questions: Repository<Question>) {}

  async list(
    query: ListQuestionsQueryDto,
    user: AuthenticatedUser,
  ): Promise<{ items: QuestionDraftView[]; total: number }> {
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const qb = this.questions
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.options', 'option')
      .leftJoinAndSelect('q.sourceSegment', 'segment')
      .where('q.status = :status', { status: query.status ?? QuestionStatus.DRAFT });
    if (query.kcId) qb.andWhere('q.kcId = :kcId', { kcId: query.kcId });
    if (query.jobId) qb.andWhere('q.generationJobId = :jobId', { jobId: query.jobId });
    if (user.role !== Role.ADMIN) qb.andWhere('q.createdBy = :userId', { userId: user.id });
    const [rows, total] = await qb
      .orderBy('q.createdAt', 'ASC')
      .addOrderBy('q.id', 'ASC')
      .addOrderBy('option.orderIndex', 'ASC')
      .skip(((query.page ?? 1) - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items: rows.map((q) => QuestionDraftView.from(q)), total };
  }

  async update(id: string, dto: UpdateQuestionDto, user: AuthenticatedUser): Promise<QuestionDraftView> {
    return this.questions.manager.transaction(async (manager) => {
      const question = await manager.findOne(Question, { where: { id }, relations: { options: true, sourceSegment: true } });
      if (!question || !this.canReview(question, user)) throw new NotFoundException('Question not found');
      if (question.status !== QuestionStatus.DRAFT) {
        throw new ConflictException('Chỉ sửa được câu hỏi đang chờ duyệt');
      }
      if (dto.stem !== undefined) question.stem = dto.stem;
      if (dto.explanation !== undefined) question.explanation = dto.explanation;
      if (dto.codeSnippet !== undefined) {
        if (question.questionType !== QuestionType.CODE_FILL) {
          throw new BadRequestException('Chỉ câu điền khuyết code mới có đoạn code');
        }
        question.codeSnippet = dto.codeSnippet.trim();
      }
      if (dto.difficulty !== undefined) question.difficulty = dto.difficulty;
      if (dto.difficulty !== undefined || dto.bloom !== undefined) {
        question.bloom = bloomForDifficulty(question.difficulty, dto.bloom ?? question.bloom);
      }
      if (dto.options) {
        const problem = findOptionProblem(dto.options);
        if (problem) throw new BadRequestException(`Đáp án không hợp lệ: ${problem}`);
        await manager.delete(QuestionOption, { questionId: id });
        question.options = dto.options.map((o, index) =>
          manager.create(QuestionOption, { questionId: id, optionText: o.text, isCorrect: o.isCorrect, orderIndex: index }),
        );
        await manager.save(question.options);
      }
      this.assertApprovable(question);
      question.isEdited = true;
      await manager.update(
        Question,
        { id },
        {
          stem: question.stem,
          explanation: question.explanation,
          codeSnippet: question.codeSnippet,
          difficulty: question.difficulty,
          bloom: question.bloom,
          isEdited: true,
        },
      );
      return QuestionDraftView.from(question);
    });
  }

  /** Duyệt hoặc loại hàng loạt; hoặc tất cả cùng đổi trạng thái, hoặc không câu nào đổi. */
  async review(dto: ReviewQuestionsDto, user: AuthenticatedUser): Promise<{ updated: number }> {
    return this.questions.manager.transaction(async (manager) => {
      const found = await manager.find(Question, { where: { id: In(dto.ids) }, relations: { options: true } });
      const reviewable = found.filter((q) => this.canReview(q, user));
      if (reviewable.length !== dto.ids.length) throw new NotFoundException('Một số câu hỏi không tồn tại');
      if (reviewable.some((q) => q.status !== QuestionStatus.DRAFT)) {
        throw new ConflictException('Một số câu hỏi không còn ở trạng thái chờ duyệt');
      }
      const approving = dto.decision === ReviewDecision.APPROVE;
      if (approving) reviewable.forEach((q) => this.assertApprovable(q));
      await manager.update(
        Question,
        { id: In(dto.ids) },
        { status: approving ? QuestionStatus.APPROVED : QuestionStatus.REJECTED },
      );
      return { updated: dto.ids.length };
    });
  }

  private canReview(question: Question, user: AuthenticatedUser): boolean {
    return user.role === Role.ADMIN || question.createdBy === user.id;
  }

  /** Câu vào ngân hàng phải toàn vẹn: 4 đáp án (1 đúng) và, với điền khuyết, đúng 1 chỗ trống. */
  private assertApprovable(question: Question): void {
    const problem = findOptionProblem(
      (question.options ?? []).map((o) => ({ text: o.optionText, isCorrect: o.isCorrect })),
    );
    if (problem) throw new BadRequestException(`Câu hỏi chưa hợp lệ: ${problem}`);
    if (question.questionType === QuestionType.CODE_FILL && countBlanks(question.codeSnippet ?? '') !== 1) {
      throw new BadRequestException('Câu điền khuyết code phải có đúng 1 chỗ trống ____');
    }
  }
}
