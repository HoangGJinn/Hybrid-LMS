import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Student } from '../../user/entities/student.entity.js';
import { KnowledgeComponent } from '../../document/entities/knowledge-component.entity.js';
import { numericTransformer } from '../../../common/transformers/numeric.transformer.js';

/** Current BKT p_know estimate (0..1). */
@Entity('student_kc_mastery')
@Unique('uq_student_kc', ['studentId', 'kcId'])
export class StudentKcMastery {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'student_id' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Student;

  @Column({ name: 'kc_id' })
  kcId: string;

  @ManyToOne(() => KnowledgeComponent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'kc_id' })
  knowledgeComponent: KnowledgeComponent;

  @Column({
    name: 'p_mastery',
    type: 'numeric',
    precision: 4,
    scale: 3,
    transformer: numericTransformer,
  })
  pMastery: number;

  @Column({ name: 'attempts_count', type: 'int', default: 0 })
  attemptsCount: number;

  @Column({ name: 'last_updated', type: 'timestamptz' })
  lastUpdated: Date;
}