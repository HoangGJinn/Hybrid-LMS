import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Document } from './document.entity.js';

@Entity('document_text_segments')
@Index('uq_segment_document_index', ['documentId', 'segmentIndex'], {
  unique: true,
})
export class DocumentTextSegment {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'document_id' })
  documentId: string;

  @ManyToOne(() => Document, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document: Document;

  @Column({ name: 'segment_index', type: 'int' })
  segmentIndex: number;

  @Column({ name: 'raw_text', type: 'text' })
  rawText: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  heading: string | null;

  @Column({ name: 'text_hash', type: 'varchar', length: 64, nullable: true })
  textHash: string | null;

  @Column({ name: 'page_from', type: 'int', nullable: true })
  pageFrom: number | null;

  @Column({ name: 'page_to', type: 'int', nullable: true })
  pageTo: number | null;
}