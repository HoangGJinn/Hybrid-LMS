import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Lecturer } from '../../user/entities/lecturer.entity.js';
import { Subject } from '../../academic/entities/subject.entity.js';
import { QuestionImportBatchStatus } from '../enums/question-import-batch-status.enum.js';

/** Một lần import ngân hàng câu hỏi từ Excel/CSV (có bước xem trước rồi mới xác nhận). */
@Entity('question_import_batches')
export class QuestionImportBatch {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'uploaded_by' })
  uploadedBy: string;

  @ManyToOne(() => Lecturer)
  @JoinColumn({ name: 'uploaded_by' })
  lecturer: Lecturer;

  @Column({ name: 'subject_id' })
  subjectId: string;

  @ManyToOne(() => Subject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subject_id' })
  subject: Subject;

  @Column({ name: 'file_name', length: 255 })
  fileName: string;

  @Column({ name: 'total_rows', type: 'int', default: 0 })
  totalRows: number;

  @Column({ name: 'valid_rows', type: 'int', default: 0 })
  validRows: number;

  @Column({ name: 'error_rows', type: 'int', default: 0 })
  errorRows: number;

  @Column({ name: 'duplicate_rows', type: 'int', default: 0 })
  duplicateRows: number;

  /** Danh sách lỗi theo dòng, ví dụ [{ row: 5, reason: '...' }]. */
  @Column({ name: 'error_report', type: 'jsonb', nullable: true })
  errorReport: Array<{ row: number; reason: string }> | null;

  @Column({
    type: 'enum',
    enum: QuestionImportBatchStatus,
    default: QuestionImportBatchStatus.PREVIEW,
  })
  status: QuestionImportBatchStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  readonly createdAt: Date;
}