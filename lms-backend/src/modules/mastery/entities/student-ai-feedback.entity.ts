import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Student } from '../../user/entities/student.entity.js';
import { KnowledgeComponent } from '../../document/entities/knowledge-component.entity.js';
import { QuizInstance } from '../../assessment-generation/entities/quiz-instance.entity.js';

@Entity('student_ai_feedbacks')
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
  strengths: string | null;

  @Column({ type: 'text', nullable: true })
  weaknesses: string | null;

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