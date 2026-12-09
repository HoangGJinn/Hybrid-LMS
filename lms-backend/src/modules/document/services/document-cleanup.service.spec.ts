import { Logger } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileFacade } from '../../../shared/file/facades/file.facade.js';
import type { ContentFacade } from '../../content/facades/content.facade.js';
import type { DocumentRepository } from '../repositories/document.repository.js';
import { DocumentCleanupService } from './document-cleanup.service.js';

type Mock = ReturnType<typeof vi.fn>;

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-08T08:00:00Z');

describe('DocumentCleanupService', () => {
  let documentRepo: { findById: Mock; deleteById: Mock };
  let contentFacade: { purgeDeletedDocumentItems: Mock; findReferencedDocumentIds: Mock };
  let fileFacade: { deleteFile: Mock };
  let service: DocumentCleanupService;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    documentRepo = {
      findById: vi.fn().mockImplementation(async (id: string) => ({ id, fileId: `file-${id}` })),
      deleteById: vi.fn().mockResolvedValue(undefined),
    };
    contentFacade = {
      purgeDeletedDocumentItems: vi.fn().mockResolvedValue([]),
      findReferencedDocumentIds: vi.fn().mockResolvedValue(new Set<string>()),
    };
    fileFacade = { deleteFile: vi.fn().mockResolvedValue(undefined) };
    service = new DocumentCleanupService(
      documentRepo as unknown as DocumentRepository,
      contentFacade as unknown as ContentFacade,
      fileFacade as unknown as FileFacade,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('purges items deleted 30 days ago and does nothing else when none expired', async () => {
    await expect(service.run(NOW)).resolves.toBe(0);

    expect(contentFacade.purgeDeletedDocumentItems).toHaveBeenCalledWith(
      new Date(NOW.getTime() - 30 * DAY_MS),
    );
    expect(contentFacade.findReferencedDocumentIds).not.toHaveBeenCalled();
  });

  it('removes unused documents together with their file', async () => {
    contentFacade.purgeDeletedDocumentItems.mockResolvedValue(['d1', 'd2']);

    await expect(service.run(NOW)).resolves.toBe(2);

    expect(documentRepo.deleteById).toHaveBeenCalledWith('d1');
    expect(documentRepo.deleteById).toHaveBeenCalledWith('d2');
    expect(fileFacade.deleteFile).toHaveBeenCalledWith('file-d1');
    expect(fileFacade.deleteFile).toHaveBeenCalledWith('file-d2');
  });

  it('keeps a document another class still shows', async () => {
    contentFacade.purgeDeletedDocumentItems.mockResolvedValue(['d1', 'd2']);
    contentFacade.findReferencedDocumentIds.mockResolvedValue(new Set(['d1']));

    await expect(service.run(NOW)).resolves.toBe(1);

    expect(documentRepo.deleteById).not.toHaveBeenCalledWith('d1');
    expect(documentRepo.deleteById).toHaveBeenCalledWith('d2');
  });

  it('skips a document that is already gone', async () => {
    contentFacade.purgeDeletedDocumentItems.mockResolvedValue(['d1']);
    documentRepo.findById.mockResolvedValue(null);

    await expect(service.run(NOW)).resolves.toBe(0);
    expect(fileFacade.deleteFile).not.toHaveBeenCalled();
  });

  it('keeps the file of a document that generated content still uses and carries on', async () => {
    contentFacade.purgeDeletedDocumentItems.mockResolvedValue(['d1', 'd2']);
    documentRepo.deleteById.mockRejectedValueOnce(
      new QueryFailedError('DELETE', [], { code: '23503' } as never),
    );

    await expect(service.run(NOW)).resolves.toBe(1);

    expect(fileFacade.deleteFile).not.toHaveBeenCalledWith('file-d1');
    expect(fileFacade.deleteFile).toHaveBeenCalledWith('file-d2');
  });

  it('carries on after any other failure on one document', async () => {
    contentFacade.purgeDeletedDocumentItems.mockResolvedValue(['d1', 'd2']);
    fileFacade.deleteFile.mockRejectedValueOnce(new Error('S3 down'));

    await expect(service.run(NOW)).resolves.toBe(1);
    expect(documentRepo.deleteById).toHaveBeenCalledWith('d2');
  });

  it('survives a failing pass and reports zero', async () => {
    contentFacade.purgeDeletedDocumentItems.mockRejectedValue(new Error('db down'));

    await expect(service.run(NOW)).resolves.toBe(0);
  });
});