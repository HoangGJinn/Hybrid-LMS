import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, type EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { safeFileName, type ExportedFile } from '../../../shared/excel/workbook.util.js';
import { DocumentTextSegment } from '../../document/entities/document-text-segment.entity.js';
import { DocumentFacade } from '../../document/facades/document.facade.js';
import { QuestionOption } from '../entities/question-option.entity.js';
import { Question } from '../entities/question.entity.js';
import { QuestionSource } from '../enums/question-source.enum.js';
import { QuestionStatus } from '../enums/question-status.enum.js';
import {
  buildQuestionTemplate,
  buildQuestionWorkbook,
  parseQuestionSheet,
  type ImportRow,
} from '../utils/question-excel.util.js';

export const MAX_EXCEL_BYTES = 2 * 1024 * 1024;
/** Đoạn nguồn chung của câu import: gắn câu vào tài liệu mà không có số trang. */
const IMPORT_SEGMENT_HEADING = 'Câu hỏi import từ Excel';

export interface UploadedExcel {
  readonly originalname: string;
  readonly size: number;
  readonly buffer: Buffer;
}

export interface ImportResult {
  readonly total: number;
  readonly imported: number;
  readonly duplicates: number;
  readonly errors: { row: number; reason: string }[];
}

const normalize = (text: string): string => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** Import/export ngân hàng câu hỏi bằng Excel, theo từng tài liệu (và topic của tài liệu đó). */
@Injectable()
export class QuestionExcelService {
  constructor(
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    private readonly documents: DocumentFacade,
  ) {}

  async template(): Promise<ExportedFile> {
    return { fileName: 'Mau-import-cau-hoi.xlsx', buffer: await buildQuestionTemplate() };
  }

  /** Các câu đã duyệt của tài liệu, cùng cột với file import nên export xong có thể import lại. */
  async export(classId: string, documentId: string, user: AuthenticatedUser): Promise<ExportedFile> {
    const target = await this.documents.getQuestionTarget(classId, documentId, user);
    const rows = await this.questions
      .createQueryBuilder('q')
      .innerJoin('q.sourceSegment', 'segment')
      .leftJoinAndSelect('q.options', 'option')
      .where('q.status = :status', { status: QuestionStatus.APPROVED })
      .andWhere('segment.documentId = :documentId', { documentId })
      .orderBy('q.createdAt', 'ASC')
      .addOrderBy('q.id', 'ASC')
      .addOrderBy('option.orderIndex', 'ASC')
      .getMany();
    return { fileName: `Cau-hoi-${safeFileName(target.title)}.xlsx`, buffer: await buildQuestionWorkbook(rows) };
  }

  /** Câu hợp lệ vào thẳng ngân hàng (APPROVED, gắn với tài liệu); dòng lỗi và câu trùng được báo lại, không chặn các dòng còn lại. */
  async import(
    file: UploadedExcel | undefined,
    classId: string,
    documentId: string,
    user: AuthenticatedUser,
  ): Promise<ImportResult> {
    if (!file) throw new BadRequestException('Chưa chọn file Excel');
    if (!file.originalname.toLowerCase().endsWith('.xlsx')) throw new BadRequestException('Chỉ nhận file .xlsx');
    if (file.size > MAX_EXCEL_BYTES) throw new BadRequestException('File quá lớn (tối đa 2MB)');
    const target = await this.documents.getQuestionTarget(classId, documentId, user);
    const parsed = await parseQuestionSheet(file.buffer);

    const existing = await this.questions
      .createQueryBuilder('q')
      .select('q.stem', 'stem')
      .where('q.kcId = :kcId', { kcId: target.kcId })
      .andWhere('q.status != :rejected', { rejected: QuestionStatus.REJECTED })
      .getRawMany<{ stem: string }>();
    const seen = new Set(existing.map((r) => normalize(r.stem)));
    const fresh: ImportRow[] = [];
    let duplicates = 0;
    for (const row of parsed.rows) {
      const key = normalize(row.stem);
      if (seen.has(key)) duplicates++;
      else {
        seen.add(key);
        fresh.push(row);
      }
    }

    if (fresh.length > 0) {
      await this.questions.manager.transaction(async (manager) => {
        const segmentId = await this.findOrCreateImportSegment(manager, target.documentId);
        for (const row of fresh) {
          await manager.save(
            manager.create(Question, {
              kcId: target.kcId,
              sourceSegmentId: segmentId,
              questionType: row.type,
              difficulty: row.difficulty,
              bloom: row.bloom,
              stem: row.stem,
              codeSnippet: row.codeSnippet,
              codeLanguage: row.codeLanguage,
              explanation: row.explanation,
              status: QuestionStatus.APPROVED,
              source: QuestionSource.IMPORTED,
              isEdited: false,
              createdBy: user.id,
              options: row.options.map((o, index) =>
                manager.create(QuestionOption, { optionText: o.text, isCorrect: o.isCorrect, orderIndex: index }),
              ),
            }),
          );
        }
      });
    }
    return { total: parsed.total, imported: fresh.length, duplicates, errors: parsed.errors };
  }

  private async findOrCreateImportSegment(manager: EntityManager, documentId: string): Promise<string> {
    const existing = await manager.findOne(DocumentTextSegment, {
      where: { documentId, heading: IMPORT_SEGMENT_HEADING },
    });
    if (existing) return existing.id;
    const row = await manager
      .createQueryBuilder(DocumentTextSegment, 'segment')
      .select('COALESCE(MAX(segment.segmentIndex), -1)', 'max')
      .where('segment.documentId = :documentId', { documentId })
      .getRawOne<{ max: string }>();
    const segment = await manager.save(
      manager.create(DocumentTextSegment, {
        documentId,
        segmentIndex: Number(row?.max ?? -1) + 1,
        rawText: '',
        heading: IMPORT_SEGMENT_HEADING,
        textHash: null,
        pageFrom: null,
        pageTo: null,
      }),
    );
    return segment.id;
  }
}
