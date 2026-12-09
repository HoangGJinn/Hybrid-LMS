import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { isForeignKeyViolation } from '../../../common/utils/pg-error.util.js';
import { FileFacade } from '../../../shared/file/facades/file.facade.js';
import { ContentFacade } from '../../content/facades/content.facade.js';
import { ExamRepository } from '../repositories/exam.repository.js';

/** A deleted exam is kept this long, so an admin can trace and restore it. */
const KEEP_DELETED_DAYS = 30;
const RUN_EVERY_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Hourly clean-up of exams deleted from every class more than 30 days ago: the exam, its questions and
 * its question file are removed once no section item points at it. An exam a student has started is
 * never removed, so their work and score are never lost.
 */
@Injectable()
export class ExamCleanupService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ExamCleanupService.name);
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(
    private readonly examRepository: ExamRepository,
    private readonly contentFacade: ContentFacade,
    private readonly fileFacade: FileFacade,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.run(), RUN_EVERY_MS);
    // Never keep the process alive just for the clean-up.
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** One clean-up pass; safe to call by hand. Returns how many exams were removed. */
  async run(now: Date = new Date()): Promise<number> {
    if (this.isRunning) return 0;
    this.isRunning = true;
    try {
      const expired = await this.contentFacade.purgeDeletedExamItems(
        new Date(now.getTime() - KEEP_DELETED_DAYS * DAY_MS),
      );
      const removed = await this.removeIfUnused(expired);
      if (removed > 0) this.logger.log(`Removed ${removed} unused exam(s)`);
      return removed;
    } catch (error) {
      this.logger.error('Exam clean-up failed', error as Error);
      return 0;
    } finally {
      this.isRunning = false;
    }
  }

  /** Removes the exams that no section item points at and nobody has started. */
  private async removeIfUnused(examIds: string[]): Promise<number> {
    if (examIds.length === 0) return 0;
    const referenced = await this.contentFacade.findReferencedExamIds(examIds);
    let removed = 0;
    for (const id of examIds) {
      if (referenced.has(id)) continue;
      if (await this.removeOne(id)) removed += 1;
    }
    return removed;
  }

  /** One failing exam must not stop the rest of the pass. */
  private async removeOne(examId: string): Promise<boolean> {
    try {
      if (await this.examRepository.hasSessions(examId)) return false;
      const exam = await this.examRepository.findById(examId);
      if (!exam) return false;
      await this.examRepository.deleteById(examId);
      if (exam.fileQuestionId) {
        await this.fileFacade.deleteFile(exam.fileQuestionId);
      }
      return true;
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        this.logger.warn(`Exam ${examId} kept: a student session still uses it`);
      } else {
        this.logger.error(`Could not remove exam ${examId}`, error as Error);
      }
      return false;
    }
  }
}