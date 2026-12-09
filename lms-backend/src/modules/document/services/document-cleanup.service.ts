import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { isForeignKeyViolation } from '../../../common/utils/pg-error.util.js';
import { FileFacade } from '../../../shared/file/facades/file.facade.js';
import { ContentFacade } from '../../content/facades/content.facade.js';
import { DocumentRepository } from '../repositories/document.repository.js';

/** A deleted document is kept this long, so an admin can trace and restore it. */
const KEEP_DELETED_DAYS = 30;
const RUN_EVERY_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Hourly clean-up of documents deleted from every class more than 30 days ago: the record and the
 * S3 object are removed once no section item points at them. A document that generated content
 * (quizzes, knowledge components) still depends on is kept.
 */
@Injectable()
export class DocumentCleanupService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(DocumentCleanupService.name);
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(
    private readonly documentRepository: DocumentRepository,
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

  /** One clean-up pass; safe to call by hand. Returns how many documents were removed. */
  async run(now: Date = new Date()): Promise<number> {
    if (this.isRunning) return 0;
    this.isRunning = true;
    try {
      const expired = await this.contentFacade.purgeDeletedDocumentItems(
        new Date(now.getTime() - KEEP_DELETED_DAYS * DAY_MS),
      );
      const removed = await this.removeIfUnused(expired);
      if (removed > 0) this.logger.log(`Removed ${removed} unused document(s)`);
      return removed;
    } catch (error) {
      this.logger.error('Document clean-up failed', error as Error);
      return 0;
    } finally {
      this.isRunning = false;
    }
  }

  /** Removes the documents that no section item points at any more. */
  private async removeIfUnused(documentIds: string[]): Promise<number> {
    if (documentIds.length === 0) return 0;
    const referenced =
      await this.contentFacade.findReferencedDocumentIds(documentIds);
    let removed = 0;
    for (const id of documentIds) {
      if (referenced.has(id)) continue;
      if (await this.removeOne(id)) removed += 1;
    }
    return removed;
  }

  /** One failing document must not stop the rest of the pass. */
  private async removeOne(documentId: string): Promise<boolean> {
    try {
      const document = await this.documentRepository.findById(documentId);
      if (!document) return false;
      await this.documentRepository.deleteById(documentId);
      await this.fileFacade.deleteFile(document.fileId);
      return true;
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        this.logger.warn(`Document ${documentId} kept: generated content still uses it`);
      } else {
        this.logger.error(`Could not remove document ${documentId}`, error as Error);
      }
      return false;
    }
  }
}