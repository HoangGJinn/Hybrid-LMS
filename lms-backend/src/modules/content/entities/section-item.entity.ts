import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Section } from './section.entity.js';
import { ItemType } from '../enums/item-type.enum.js';

@Entity('section_items')
export class SectionItem {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'section_id' })
  sectionId: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'section_id' })
  section: Section;

  @Column({ name: 'item_type', type: 'enum', enum: ItemType })
  itemType: ItemType;

  @Column({ length: 255 })
  title: string;

  @Column({
    name: 'external_url',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  externalUrl: string | null;

  @Column({ name: 'order_index', type: 'int' })
  orderIndex: number;

  // Keep document_id, assignment_id, and exam_id as plain UUID strings
  // to avoid tight coupling between Content and Document/Assignment/Exam.
  @Column({ name: 'document_id', type: 'uuid', nullable: true })
  documentId: string | null;

  @Column({ name: 'assignment_id', type: 'uuid', nullable: true })
  assignmentId: string | null;

  @Column({ name: 'exam_id', type: 'uuid', nullable: true })
  examId: string | null;

  @Column({ name: 'is_visible', type: 'boolean' })
  isVisible: boolean;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  /** Who deleted the item; null while it is not deleted. */
  @Column({ name: 'deleted_by', type: 'uuid', nullable: true })
  deletedBy: string | null;
}
