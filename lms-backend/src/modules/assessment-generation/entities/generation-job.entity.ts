import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';
import { GenerationJobStatus } from '../enums/generation-job-status.enum.js';

/**
 * Dùng chung cho mọi job nền gọi Gemini. `method` đóng vai trò loại job,
 * ví dụ: 'process_document' | 'generate_quiz' | 'feedback' | 'roadmap'.
 */
@Entity('generation_jobs')
export class GenerationJob {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ length: 100 })
  method: string;

  @Column({ name: 'model_name', length: 100 })
  modelName: string;

  @Column({ name: 'method_config', type: 'jsonb', nullable: true })
  methodConfig: Record<string, any> | null;

  /** Đầu vào của job, ví dụ { documentId } hoặc { kcId }. */
  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any> | null;

  @Column({
    type: 'enum',
    enum: GenerationJobStatus,
    default: GenerationJobStatus.PENDING,
  })
  status: GenerationJobStatus;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  readonly createdAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  @Column({ name: 'needs_attention', default: false })
  needsAttention: boolean;
}
