import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
  Check,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { KnowledgeComponent } from '../../document/entities/knowledge-component.entity.js';
import { DocumentTextSegment } from '../../document/entities/document-text-segment.entity.js';
import { GenerationJob } from './generation-job.entity.js';
import { QuestionImportBatch } from './question-import-batch.entity.js';
import { QuestionOption } from './question-option.entity.js';
import { QuestionStatus } from '../enums/question-status.enum.js';
import { QuestionSource } from '../enums/question-source.enum.js';
import { QuestionType } from '../enums/question-type.enum.js';
import { BloomLevel } from '../enums/bloom-level.enum.js';

/** Ngân hàng câu hỏi. Sinh viên chỉ được làm câu có status = approved. */
@Entity('questions')
@Index('idx_question_kc_status', ['kcId', 'status'])
@Check('"difficulty" BETWEEN 1 AND 5')
export class Question {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'kc_id' })
  kcId: string;

  @ManyToOne(() => KnowledgeComponent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'kc_id' })
  knowledgeComponent: Relation<KnowledgeComponent>;

  /** Đoạn tài liệu nguồn; null với câu import hoặc nhập tay. */
  @Column({ name: 'source_segment_id', type: 'uuid', nullable: true })
  sourceSegmentId: string | null;

  @ManyToOne(() => DocumentTextSegment, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'source_segment_id' })
  sourceSegment: Relation<DocumentTextSegment> | null;

  /** 1–5. Do LLM gán lúc đầu, hiệu chỉnh theo dữ liệu làm bài thật. */
  @Column({ type: 'smallint' })
  difficulty: number;

  @Column({ type: 'enum', enum: BloomLevel, nullable: true })
  bloom: BloomLevel | null;

  @Column({
    name: 'question_type',
    type: 'enum',
    enum: QuestionType,
    default: QuestionType.MULTIPLE_CHOICE,
  })
  questionType: QuestionType;

  @Column({ type: 'text' })
  stem: string;

  /** Chỉ có ở câu điền khuyết code: đoạn code chứa đúng một chỗ trống `____`. */
  @Column({ name: 'code_snippet', type: 'text', nullable: true })
  codeSnippet: string | null;

  @Column({ name: 'code_language', type: 'varchar', length: 30, nullable: true })
  codeLanguage: string | null;

  /** Trích nguyên văn từ tài liệu làm căn cứ, để giảng viên đối chiếu khi duyệt. */
  @Column({ name: 'source_quote', type: 'text', nullable: true })
  sourceQuote: string | null;

  @Column({ type: 'text', nullable: true })
  explanation: string | null;

  /** Vì sao các đáp án sai nghe hợp lý; gửi cho Gemini khi chẩn đoán lỗi hiểu sai. */
  @Column({ name: 'distractor_notes', type: 'text', nullable: true })
  distractorNotes: string | null;

  @Column({
    type: 'enum',
    enum: QuestionStatus,
    default: QuestionStatus.DRAFT,
  })
  status: QuestionStatus;

  @Column({ type: 'enum', enum: QuestionSource, default: QuestionSource.AI })
  source: QuestionSource;

  /** Giảng viên đã sửa trước khi duyệt (để thống kê tỉ lệ sửa). */
  @Column({ name: 'is_edited', default: false })
  isEdited: boolean;

  @Column({ name: 'import_batch_id', type: 'uuid', nullable: true })
  importBatchId: string | null;

  @ManyToOne(() => QuestionImportBatch, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch: Relation<QuestionImportBatch> | null;

  @Column({ name: 'generation_job_id', type: 'uuid', nullable: true })
  generationJobId: string | null;

  @ManyToOne(() => GenerationJob, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'generation_job_id' })
  generationJob: Relation<GenerationJob> | null;

  /** lecturers.user_id (uuid thường, không ràng buộc FK). */
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @OneToMany(() => QuestionOption, (option) => option.question, {
    cascade: true,
  })
  options: QuestionOption[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  readonly createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  readonly updatedAt: Date;
}