import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { PDFDocument } from 'pdf-lib';
import { DataSource, MoreThan, Repository, type EntityManager } from 'typeorm';
import { Role } from '../../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { FileFacade } from '../../../shared/file/facades/file.facade.js';
import { GeminiQueueService } from '../../../shared/gemini/gemini-queue.service.js';
import { GeminiService } from '../../../shared/gemini/gemini.service.js';
import type { PdfGeneratedQuestion } from '../../../shared/gemini/schemas/pdf-question.schema.js';
import { DocumentFacade } from '../../document/facades/document.facade.js';
import type { GenerationSource } from '../../document/types/generation-source.type.js';
import { DocumentTextSegment } from '../../document/entities/document-text-segment.entity.js';
import type { StartGenerationDto } from '../dto/start-generation.dto.js';
import { GenerationJob } from '../entities/generation-job.entity.js';
import { QuestionOption } from '../entities/question-option.entity.js';
import { Question } from '../entities/question.entity.js';
import { GenerationJobStatus } from '../enums/generation-job-status.enum.js';
import { QuestionSource } from '../enums/question-source.enum.js';
import { QuestionStatus } from '../enums/question-status.enum.js';
import { GenerationJobView } from '../types/generation-views.type.js';
import { checkGeneratedQuestion, type ValidDraft } from '../utils/question-draft.util.js';
import { buildGenerationPlan, buildGenerationPrompt } from '../utils/generation-prompt.util.js';

export const GENERATE_QUIZ_METHOD = 'generate_quiz';
const MAX_PDF_BYTES = 50 * 1024 * 1024;
const MAX_PDF_PAGES = 1000; // giới hạn số trang của Gemini
const PDF_MIME = 'application/pdf';
/** Job chạy nền trong tiến trình; quá thời gian này coi như đã chết (vd. server khởi động lại). */
const STALE_JOB_MS = 15 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;

interface Outcome {
  readonly created: number;
  readonly skipped: number;
  readonly reasons: readonly string[];
}

/**
 * Luồng: PDF của giảng viên → Gemini Files API → sinh câu hỏi (kèm trang nguồn) → lưu ở trạng thái DRAFT.
 * Câu hỏi chỉ vào ngân hàng (APPROVED) sau khi giảng viên duyệt ở QuestionReviewService.
 */
@Injectable()
export class QuestionGenerationService {
  private readonly logger = new Logger(QuestionGenerationService.name);

  constructor(
    @InjectRepository(GenerationJob) private readonly jobs: Repository<GenerationJob>,
    private readonly dataSource: DataSource,
    private readonly documentFacade: DocumentFacade,
    private readonly fileFacade: FileFacade,
    private readonly config: ConfigService,
    @Optional() private readonly gemini?: GeminiService,
    @Optional() private readonly geminiQueue?: GeminiQueueService,
  ) {}

  /** Tạo job rồi chạy nền; trả về ngay để giao diện hỏi lại trạng thái bằng GET /jobs/:id. */
  async start(dto: StartGenerationDto, user: AuthenticatedUser): Promise<GenerationJobView> {
    if (!this.gemini || !this.geminiQueue) {
      throw new ServiceUnavailableException('Tích hợp Gemini chưa được bật (thiếu GEMINI_API_KEY)');
    }
    const source = await this.documentFacade.getGenerationSource(dto.classId, dto.documentId, user);
    await this.assertNoActiveJob(dto.documentId);

    const job = await this.jobs.save(
      this.jobs.create({
        method: GENERATE_QUIZ_METHOD,
        modelName: (this.config.get<string>('GEMINI_MODEL') ?? 'unknown').slice(0, 100),
        methodConfig: { numQuestions: dto.numQuestions, types: dto.types, difficulties: dto.difficulties },
        payload: {
          classId: dto.classId,
          documentId: source.documentId,
          kcId: source.kcId,
          requestedBy: user.id,
        },
        status: GenerationJobStatus.PENDING,
      }),
    );
    void this.run(job, source, dto, user.id);
    return GenerationJobView.from(job);
  }

  async findOne(jobId: string, user: AuthenticatedUser): Promise<GenerationJobView> {
    const job = await this.jobs.findOne({ where: { id: jobId, method: GENERATE_QUIZ_METHOD } });
    if (!job || !this.canSee(job, user)) throw new NotFoundException('Generation job not found');
    return GenerationJobView.from(job);
  }

  async findByClass(classId: string, user: AuthenticatedUser): Promise<GenerationJobView[]> {
    const query = this.jobs
      .createQueryBuilder('job')
      .where('job.method = :method', { method: GENERATE_QUIZ_METHOD })
      .andWhere("job.payload ->> 'classId' = :classId", { classId });
    if (user.role !== Role.ADMIN) {
      query.andWhere("job.payload ->> 'requestedBy' = :userId", { userId: user.id });
    }
    const jobs = await query.orderBy('job.createdAt', 'DESC').take(50).getMany();
    return jobs.map((job) => GenerationJobView.from(job));
  }

  private canSee(job: GenerationJob, user: AuthenticatedUser): boolean {
    return user.role === Role.ADMIN || job.payload?.requestedBy === user.id;
  }

  private async assertNoActiveJob(documentId: string): Promise<void> {
    const active = await this.jobs
      .createQueryBuilder('job')
      .where('job.method = :method', { method: GENERATE_QUIZ_METHOD })
      .andWhere('job.status IN (:...statuses)', {
        statuses: [GenerationJobStatus.PENDING, GenerationJobStatus.PROCESSING],
      })
      .andWhere("job.payload ->> 'documentId' = :documentId", { documentId })
      .andWhere({ createdAt: MoreThan(new Date(Date.now() - STALE_JOB_MS)) })
      .getCount();
    if (active > 0) throw new ConflictException('Tài liệu này đang được sinh câu hỏi, vui lòng chờ xong');
  }

  private async run(
    job: GenerationJob,
    source: GenerationSource,
    dto: StartGenerationDto,
    userId: string,
  ): Promise<void> {
    try {
      await this.jobs.update(job.id, { status: GenerationJobStatus.PROCESSING });
      const { buffer, pageCount } = await this.readPdf(source.fileId);
      const file = await this.gemini!.uploadFile(buffer, PDF_MIME, source.title);
      const plan = buildGenerationPlan(dto.numQuestions, dto.types, dto.difficulties);
      const prompt = buildGenerationPrompt({ plan, topicName: source.title, pageCount });
      const result = await this.geminiQueue!.run('pdf_question', prompt, { file });

      const outcome = await this.dataSource.transaction((manager) =>
        this.persist(manager, {
          job,
          source,
          userId,
          pageCount,
          dto,
          questions: result.questions.slice(0, dto.numQuestions),
        }),
      );
      await this.finish(job, outcome);
    } catch (err) {
      const message = ((err as Error).message ?? 'Lỗi không xác định').slice(0, MAX_ERROR_LENGTH);
      this.logger.error(`Job ${job.id} thất bại: ${message}`);
      await this.jobs.update(job.id, {
        status: GenerationJobStatus.FAILED,
        error: message,
        needsAttention: true,
        finishedAt: new Date(),
      });
    }
  }

  private async finish(job: GenerationJob, outcome: Outcome): Promise<void> {
    if (outcome.reasons.length > 0) {
      this.logger.warn(`Job ${job.id} loại ${outcome.skipped} câu: ${outcome.reasons.join(' | ')}`);
    }
    const failed = outcome.created === 0;
    Object.assign(job, {
      status: failed ? GenerationJobStatus.FAILED : GenerationJobStatus.COMPLETED,
      error: failed ? 'Gemini không trả về câu hỏi hợp lệ nào' : null,
      needsAttention: failed || outcome.skipped > 0,
      payload: { ...job.payload, result: { created: outcome.created, skipped: outcome.skipped } },
      finishedAt: new Date(),
    });
    await this.jobs.save(job);
  }

  /** Đọc PDF từ S3, kiểm tra đúng là PDF còn đọc được và đếm số trang (để kiểm tra trang nguồn). */
  private async readPdf(fileId: string): Promise<{ buffer: Buffer; pageCount: number }> {
    const { stream } = await this.fileFacade.openReadStream(fileId);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of stream) {
      const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      size += part.length;
      if (size > MAX_PDF_BYTES) throw new Error('File PDF quá lớn để sinh câu hỏi (tối đa 50MB)');
      chunks.push(part);
    }
    const buffer = Buffer.concat(chunks);
    if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('File không phải PDF hợp lệ');
    let pageCount: number;
    try {
      pageCount = (await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false })).getPageCount();
    } catch {
      throw new Error('Không đọc được file PDF (hỏng hoặc đặt mật khẩu)');
    }
    if (pageCount < 1 || pageCount > MAX_PDF_PAGES) {
      throw new Error(`PDF có ${pageCount} trang; chỉ hỗ trợ từ 1 đến ${MAX_PDF_PAGES} trang`);
    }
    return { buffer, pageCount };
  }

  private async persist(
    manager: EntityManager,
    input: {
      job: GenerationJob;
      source: GenerationSource;
      userId: string;
      pageCount: number;
      dto: StartGenerationDto;
      questions: readonly PdfGeneratedQuestion[];
    },
  ): Promise<Outcome> {
    const reasons: string[] = [];
    const valid: ValidDraft[] = [];
    input.questions.forEach((raw, i) => {
      const check = checkGeneratedQuestion(raw, { pageCount: input.pageCount, allowedTypes: input.dto.types });
      if (check.ok) valid.push(check.draft);
      else reasons.push(`câu ${i + 1}: ${check.reason}`);
    });

    const segmentIds = new Map<string, string>();
    for (const draft of valid) {
      const key = `${draft.pageFrom}-${draft.pageTo}`;
      if (!segmentIds.has(key)) {
        segmentIds.set(key, await this.findOrCreatePageSegment(manager, input.source.documentId, draft));
      }
    }
    for (const draft of valid) {
      await manager.save(
        manager.create(Question, {
          kcId: input.source.kcId,
          sourceSegmentId: segmentIds.get(`${draft.pageFrom}-${draft.pageTo}`) ?? null,
          questionType: draft.type,
          difficulty: draft.difficulty,
          bloom: draft.bloom,
          stem: draft.stem,
          codeSnippet: draft.codeSnippet,
          codeLanguage: draft.codeLanguage,
          explanation: draft.explanation,
          distractorNotes: draft.distractorNotes,
          sourceQuote: draft.sourceQuote,
          status: QuestionStatus.DRAFT,
          source: QuestionSource.AI,
          isEdited: false,
          generationJobId: input.job.id,
          createdBy: input.userId,
          options: draft.options.map((o, index) =>
            manager.create(QuestionOption, { optionText: o.text, isCorrect: o.isCorrect, orderIndex: index }),
          ),
        }),
      );
    }
    return { created: valid.length, skipped: input.questions.length - valid.length, reasons };
  }

  /** PDF gửi thẳng Gemini không có text: một "chunk" chỉ là một nhóm trang (heading "Trang 4–5"). */
  private async findOrCreatePageSegment(
    manager: EntityManager,
    documentId: string,
    page: Pick<ValidDraft, 'pageFrom' | 'pageTo'>,
  ): Promise<string> {
    const existing = await manager.findOne(DocumentTextSegment, {
      where: { documentId, pageFrom: page.pageFrom, pageTo: page.pageTo },
    });
    if (existing) return existing.id;
    const row = await manager
      .createQueryBuilder(DocumentTextSegment, 'segment')
      .select('COALESCE(MAX(segment.segmentIndex), -1)', 'max')
      .where('segment.documentId = :documentId', { documentId })
      .getRawOne<{ max: string }>();
    const heading =
      page.pageFrom === page.pageTo ? `Trang ${page.pageFrom}` : `Trang ${page.pageFrom}–${page.pageTo}`;
    const segment = await manager.save(
      manager.create(DocumentTextSegment, {
        documentId,
        segmentIndex: Number(row?.max ?? -1) + 1,
        rawText: '',
        heading,
        textHash: null,
        pageFrom: page.pageFrom,
        pageTo: page.pageTo,
      }),
    );
    return segment.id;
  }
}
