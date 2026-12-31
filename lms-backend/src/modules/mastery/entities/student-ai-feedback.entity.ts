import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Student } from '../../user/entities/student.entity.js';
import { KnowledgeComponent } from '../../document/entities/knowledge-component.entity.js';
import { QuizInstance } from '../../assessment-generation/entities/quiz-instance.entity.js';
import type { FeedbackWeakPoint } from '../types/feedback.type.js';

/**
 * Stores Gemini feedback snapshots generated after enough practice answers on a topic.
 */
@Entity('student_ai_feedbacks')
@Index('idx_feedback_student_kc_created', ['studentId', 'kcId', 'createdAt'])
export class StudentAiFeedback {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'student_id' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Student;

  @Column({ name: 'quiz_instance_id' })
  quizInstanceId: string;

  @ManyToOne(() => QuizInstance, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quiz_instance_id' })
  quizInstance: QuizInstance;

  @Column({ name: 'kc_id' })
  kcId: string;

  @ManyToOne(() => KnowledgeComponent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'kc_id' })
  knowledgeComponent: KnowledgeComponent;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

  @Column({ type: 'text', nullable: true })
  strengths: string | null;

  @Column({ type: 'text', nullable: true })
  weaknesses: string | null;

  @Column({ name: 'weak_points', type: 'jsonb', default: () => "'[]'" })
  weakPoints: FeedbackWeakPoint[];

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  suggestions: string[];

  @Column({ name: 'performance_level', type: 'varchar', length: 20, nullable: true })
  performanceLevel: string | null;

  @Column({ name: 'answered_count', type: 'int', default: 0 })
  answeredCount: number;

  @Column({ name: 'correct_count', type: 'int', default: 0 })
  correctCount: number;

  @Column({
    name: 'recommended_segment_ids',
    type: 'uuid',
    array: true,
    default: () => "'{}'",
  })
  recommendedSegmentIds: string[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  readonly createdAt: Date;
}
