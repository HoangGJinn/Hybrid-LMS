import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Lecturer } from '../../user/entities/lecturer.entity.js';
import { FileAttachment } from '../../../shared/file/entities/file-attachment.entity.js';
import { KnowledgeComponent } from './knowledge-component.entity.js';
import { DocumentFileType } from '../enums/document-file-type.enum.js';
import { DocumentStatus } from '../enums/document-status.enum.js';
import { ChunkMethod } from '../enums/chunk-method.enum.js';

@Entity('documents')
export class Document {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'uploaded_by' })
  uploadedBy: string;

  @ManyToOne(() => Lecturer)
  @JoinColumn({ name: 'uploaded_by' })
  lecturer: Lecturer;

  @Column({ length: 255 })
  title: string;

  @Column({ name: 'file_id' })
  fileId: string;

  @ManyToOne(() => FileAttachment)
  @JoinColumn({ name: 'file_id' })
  file: FileAttachment;

  @Column({ name: 'is_seen', default: false })
  isSeen: boolean;

  @Column({ name: 'kc_id', type: 'uuid', nullable: true })
  kcId: string | null;

  @ManyToOne(() => KnowledgeComponent, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'kc_id' })
  knowledgeComponent: KnowledgeComponent | null;

  @Column({
    name: 'file_type',
    type: 'enum',
    enum: DocumentFileType,
    default: DocumentFileType.OTHER,
  })
  fileType: DocumentFileType;

  @Column({ name: 'content_hash', type: 'varchar', length: 64, nullable: true })
  contentHash: string | null;

  @Column({
    name: 'chunk_method',
    type: 'enum',
    enum: ChunkMethod,
    nullable: true,
  })
  chunkMethod: ChunkMethod | null;

  @Column({
    type: 'enum',
    enum: DocumentStatus,
    default: DocumentStatus.UPLOADED,
  })
  status: DocumentStatus;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;
}