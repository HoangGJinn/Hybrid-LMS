import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  OneToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Student } from '../../user/entities/student.entity.js';
import { KnowledgeComponent } from '../../document/entities/knowledge-component.entity.js';
import { QuizInstanceAnswer } from '../../assessment-generation/entities/quiz-instance-answer.entity.js';
import { numericTransformer } from '../../../common/transformers/numeric.transformer.js';

@Entity('student_kc_mastery_history')
@Index('idx_mastery_history_student_kc', ['studentId', 'kcId'])
export class StudentKcMasteryHistory {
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

  @Column({ name: 'answer_id', unique: true })
  answerId: string;

  @OneToOne(() => QuizInstanceAnswer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'answer_id' })
  answer: QuizInstanceAnswer;

  @Column({
    name: 'p_before',
    type: 'numeric',
    precision: 4,
    scale: 3,
    transformer: numericTransformer,
  })
  pBefore: number;

  @Column({
    name: 'p_after',
    type: 'numeric',
    precision: 4,
    scale: 3,
    transformer: numericTransformer,
  })
  pAfter: number;

  @CreateDateColumn({ name: 'recorded_at', type: 'timestamptz' })
  readonly recordedAt: Date;
}