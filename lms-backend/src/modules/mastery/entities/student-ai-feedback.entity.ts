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
 * Nhận xét của Gemini sau khi sinh viên làm đủ số câu ôn tập của một topic (một chương = một tài liệu PDF).
 * Mỗi dòng là một đợt nhận xét; lần mới nhất của (sinh viên, topic) là căn cứ bổ sung cho BKT khi sinh lộ trình.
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

  /** Phiên quiz làm kích hoạt đợt nhận xét này. */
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

  /** Nhận xét tổng quan. */
  @Column({ type: 'text', nullable: true })
  summary: string | null;

  /** Mỗi dòng một điểm mạnh. */
  @Column({ type: 'text', nullable: true })
  strengths: string | null;

  /** Mỗi dòng một tên điểm yếu (bản rút gọn của weak_points). */
  @Column({ type: 'text', nullable: true })
  weaknesses: string | null;

  @Column({ name: 'weak_points', type: 'jsonb', default: () => "'[]'" })
  weakPoints: FeedbackWeakPoint[];

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  suggestions: string[];

  @Column({ name: 'performance_level', type: 'varchar', length: 20, nullable: true })
  performanceLevel: string | null;

  /** Số câu đã trả lời (có chọn đáp án) mà đợt nhận xét này dựa trên. */
  @Column({ name: 'answered_count', type: 'int', default: 0 })
  answeredCount: number;

  @Column({ name: 'correct_count', type: 'int', default: 0 })
  correctCount: number;

  /** Các đoạn tài liệu sinh viên nên đọc lại (gộp từ các điểm yếu). */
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
