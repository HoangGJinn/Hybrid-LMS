import { Logger } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileFacade } from '../../../shared/file/facades/file.facade.js';
import type { ContentFacade } from '../../content/facades/content.facade.js';
import type { ExamRepository } from '../repositories/exam.repository.js';
import { ExamCleanupService } from './exam-cleanup.service.js';

type Mock = ReturnType<typeof vi.fn>;

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-08T08:00:00Z');

describe('ExamCleanupService', () => {
  let examRepo: { hasSessions: Mock; findById: Mock; deleteById: Mock };
  let contentFacade: { purgeDeletedExamItems: Mock; findReferencedExamIds: Mock };
  let fileFacade: { deleteFile: Mock };
  let service: ExamCleanupService;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    examRepo = {
      hasSessions: vi.fn().mockResolvedValue(false),
      findById: vi.fn().mockImplementation(async (id: string) => ({
        id,
        fileQuestionId: `file-${id}`,
      })),
      deleteById: vi.fn().mockResolvedValue(undefined),
    };
    contentFacade = {
      purgeDeletedExamItems: vi.fn().mockResolvedValue([]),
      findReferencedExamIds: vi.fn().mockResolvedValue(new Set<string>()),
    };
    fileFacade = { deleteFile: vi.fn().mockResolvedValue(undefined) };
    service = new ExamCleanupService(
      examRepo as unknown as ExamRepository,
      contentFacade as unknown as ContentFacade,
      fileFacade as unknown as FileFacade,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('purges items deleted 30 days ago and does nothing else when none expired', async () => {
    await expect(service.run(NOW)).resolves.toBe(0);

    expect(contentFacade.purgeDeletedExamItems).toHaveBeenCalledWith(
      new Date(NOW.getTime() - 30 * DAY_MS),
    );
    expect(contentFacade.findReferencedExamIds).not.toHaveBeenCalled();
  });

  it('removes an unused exam and its question file', async () => {
    contentFacade.purgeDeletedExamItems.mockResolvedValue(['e1']);

    await expect(service.run(NOW)).resolves.toBe(1);

    expect(examRepo.deleteById).toHaveBeenCalledWith('e1');
    expect(fileFacade.deleteFile).toHaveBeenCalledWith('file-e1');
  });

  it('does not delete a file when the exam has none', async () => {
    contentFacade.purgeDeletedExamItems.mockResolvedValue(['e1']);
    examRepo.findById.mockResolvedValue({ id: 'e1', fileQuestionId: null });

    await expect(service.run(NOW)).resolves.toBe(1);
    expect(fileFacade.deleteFile).not.toHaveBeenCalled();
  });

  it('keeps an exam another class still shows', async () => {
    contentFacade.purgeDeletedExamItems.mockResolvedValue(['e1']);
    contentFacade.findReferencedExamIds.mockResolvedValue(new Set(['e1']));

    await expect(service.run(NOW)).resolves.toBe(0);
    expect(examRepo.deleteById).not.toHaveBeenCalled();
  });

  it('never removes an exam a student has started', async () => {
    contentFacade.purgeDeletedExamItems.mockResolvedValue(['e1', 'e2']);
    examRepo.hasSessions.mockImplementation(async (id: string) => id === 'e1');

    await expect(service.run(NOW)).resolves.toBe(1);

    expect(examRepo.deleteById).not.toHaveBeenCalledWith('e1');
    expect(examRepo.deleteById).toHaveBeenCalledWith('e2');
  });

  it('keeps the file when a session appears during deletion and carries on', async () => {
    contentFacade.purgeDeletedExamItems.mockResolvedValue(['e1', 'e2']);
    examRepo.deleteById.mockRejectedValueOnce(
      new QueryFailedError('DELETE', [], { code: '23503' } as never),
    );

    await expect(service.run(NOW)).resolves.toBe(1);

    expect(fileFacade.deleteFile).not.toHaveBeenCalledWith('file-e1');
    expect(fileFacade.deleteFile).toHaveBeenCalledWith('file-e2');
  });

  it('survives a failing pass and reports zero', async () => {
    contentFacade.purgeDeletedExamItems.mockRejectedValue(new Error('db down'));

    await expect(service.run(NOW)).resolves.toBe(0);
  });
});