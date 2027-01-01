import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository, type SelectQueryBuilder } from 'typeorm';
import { Role } from '../../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { bloomForDifficulty } from '../constants/difficulty-scale.constant.js';
import {
  ReviewDecision,
  type ListQuestionsQueryDto,
  type ReviewQuestionsDto,
  type UpdateQuestionDto,
} from '../dto/question-review.dto.js';
import { DocumentFacade } from '../../document/facades/document.facade.js';
import { QuestionOption } from '../entities/question-option.entity.js';
import { Question } from '../entities/question.entity.js';
import { QuestionStatus } from '../enums/question-status.enum.js';
import { QuestionType } from '../enums/question-type.enum.js';
import { QuestionDraftView } from '../types/generation-views.type.js';
import { countBlanks, findOptionProblem } from '../utils/question-draft.util.js';

const DEFAULT_PAGE_SIZE = 50;

/** Review, edit, and approve/reject generated draft questions. */
@Injectable()
export class QuestionReviewService {
  constructor(
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    private readonly documents: DocumentFacade,
  ) {}

  async list(
    query: ListQuestionsQueryDto,
    user: AuthenticatedUser,
  ): Promise<{ items: QuestionDraftView[]; total: number }> {
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const status = query.status ?? QuestionStatus.DRAFT;
    // Question bank shows newest first; review queue preserves generation order.
    const direction = status === QuestionStatus.APPROVED ? 'DESC' : 'ASC';
    const qb = this.questions
      .createQueryBuilder('q')
      .leftJoin('q.sourceSegment', 'segment')
      .where('q.status = :status', { status });
    if (query.kcId) qb.andWhere('q.kcId = :kcId', { kcId: query.kcId });
    if (query.jobId) qb.andWhere('q.generationJobId = :jobId', { jobId: query.jobId });
    const scoped = await this.applyClassScope(qb, query, user);
    if (!scoped) return { items: [], total: 0 };
    // Paginate IDs before joining options so skip/take counts questions accurately.
    const [page, total] = await qb
      .orderBy('q.createdAt', direction)
      .addOrderBy('q.id', direction)
      .skip(((query.page ?? 1) - 1) * limit)
      .take(limit)
      .getManyAndCount();
    if (page.length === 0) return { items: [], total };
    const ids = page.map((q) => q.id);
    const full = await this.questions.find({
      where: { id: In(ids) },
      relations: { options: true, sourceSegment: true, knowledgeComponent: true },
    });
    const byId = new Map(full.map((q) => [q.id, q]));
    const items = ids.flatMap((id) => {
      const question = byId.get(id);
      return question ? [QuestionDraftView.from(question)] : [];
    });
    return { items, total };
  }

  /**
   * Scopes queries by class/document. Class lecturers see all class questions;
   * without classId, only own questions are returned. Returns false if guaranteed empty.
   */
  private async applyClassScope(
    qb: SelectQueryBuilder<Question>,
    scope: { classId?: string; documentId?: string },
    user: AuthenticatedUser,
  ): Promise<boolean> {
    if (!scope.classId) {
      if (user.role !== Role.ADMIN) qb.andWhere('q.createdBy = :userId', { userId: user.id });
      if (scope.documentId) qb.andWhere('segment.documentId = :documentId', { documentId: scope.documentId });
      return true;
    }
    const docs = await this.documents.getClassDocuments(scope.classId, user);
    if (scope.documentId) {
      if (!docs.some((d) => d.id === scope.documentId)) return false;
      qb.andWhere('segment.documentId = :documentId', { documentId: scope.documentId });
      return true;
    }
    if (docs.length === 0) return false;
    const kcIds = [...new Set(docs.map((d) => d.kcId).filter((id): id is string => !!id))];
    // Match via source segment document or fallback to KC for legacy rows.
    qb.andWhere(
      new Brackets((w) => {
        w.where('segment.documentId IN (:...docIds)', { docIds: docs.map((d) => d.id) });
        if (kcIds.length > 0) {
          w.orWhere('(q.sourceSegmentId IS NULL AND q.kcId IN (:...kcIds))', { kcIds });
        }
      }),
    );
    return true;
  }

  async listBankTopics(
    user: AuthenticatedUser,
    classId?: string,
  ): Promise<{ kcId: string; name: string; count: number }[]> {
    const qb = this.questions
      .createQueryBuilder('q')
      .leftJoin('q.sourceSegment', 'segment')
      .innerJoin('q.knowledgeComponent', 'kc')
      .select('kc.id', 'kcId')
      .addSelect('kc.name', 'name')
      .addSelect('COUNT(q.id)', 'count')
      .where('q.status = :status', { status: QuestionStatus.APPROVED })
      .groupBy('kc.id')
      .addGroupBy('kc.name')
      .orderBy('kc.name', 'ASC');
    if (!(await this.applyClassScope(qb, { classId }, user))) return [];
    const rows = await qb.getRawMany<{ kcId: string; name: string; count: string }>();
    return rows.map((r) => ({ kcId: r.kcId, name: r.name, count: Number(r.count) }));
  }

  async listBankDocuments(
    classId: string,
    user: AuthenticatedUser,
  ): Promise<{ documentId: string; title: string; count: number }[]> {
    const docs = await this.documents.getClassDocuments(classId, user);
    if (docs.length === 0) return [];
    const rows = await this.questions
      .createQueryBuilder('q')
      .innerJoin('q.sourceSegment', 'segment')
      .select('segment.documentId', 'documentId')
      .addSelect('COUNT(q.id)', 'count')
      .where('q.status = :status', { status: QuestionStatus.APPROVED })
      .andWhere('segment.documentId IN (:...ids)', { ids: docs.map((d) => d.id) })
      .groupBy('segment.documentId')
      .getRawMany<{ documentId: string; count: string }>();
    const counts = new Map(rows.map((r) => [r.documentId, Number(r.count)]));
    return docs
      .map((d) => ({ documentId: d.id, title: d.title, count: counts.get(d.id) ?? 0 }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  async update(id: string, dto: UpdateQuestionDto, user: AuthenticatedUser): Promise<QuestionDraftView> {
    return this.questions.manager.transaction(async (manager) => {
      const question = await manager.findOne(Question, { where: { id }, relations: { options: true, sourceSegment: true } });
      if (!question || !this.canReview(question, user)) throw new NotFoundException('Question not found');
      // Both DRAFT and APPROVED questions can be edited; REJECTED cannot.
      if (question.status === QuestionStatus.REJECTED) {
        throw new ConflictException('Không sửa được câu hỏi đã bị loại');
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

  /** Atomically approves or rejects a batch of draft questions. */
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

  /** Bank questions require 4 options (1 correct) and a single blank for code-fill. */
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