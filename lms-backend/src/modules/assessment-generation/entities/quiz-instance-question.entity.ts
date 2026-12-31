import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { QuizInstance } from './quiz-instance.entity.js';
import { Question } from './question.entity.js';
import { DocumentTextSegment } from '../../document/entities/document-text-segment.entity.js';

@Entity('quiz_instance_questions')
@Index('uq_quiz_instance_question', ['quizInstanceId', 'questionId'], {
  unique: true,
  where: '"question_id" IS NOT NULL',
})
export class QuizInstanceQuestion {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'quiz_instance_id' })
  quizInstanceId: string;

  @ManyToOne(() => QuizInstance, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quiz_instance_id' })
  quizInstance: QuizInstance;

  /** Bank question reference; nullable for legacy rows. */
  @Column({ name: 'question_id', type: 'uuid', nullable: true })
  questionId: string | null;

  @ManyToOne(() => Question, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'question_id' })
  question: Question | null;

  /** Shuffled option IDs displayed to the student. */
  @Column({
    name: 'option_order',
    type: 'uuid',
    array: true,
    default: () => "'{}'",
  })
  optionOrder: string[];

  @Column({ name: 'order_index', type: 'int' })
  orderIndex: number;

  @CreateDateColumn({ name: 'served_at', type: 'timestamptz' })
  readonly servedAt: Date;

  // Legacy columns kept nullable for backwards compatibility

  /** @deprecated Use question_id instead. */
  @Column({ name: 'segment_id', type: 'uuid', nullable: true })
  segmentId: string | null;

  /** @deprecated */
  @ManyToOne(() => DocumentTextSegment, { nullable: true })
  @JoinColumn({ name: 'segment_id' })
  segment: DocumentTextSegment | null;

  /** @deprecated */
  @Column({ name: 'question_text', type: 'text', nullable: true })
  questionText: string | null;

  /** @deprecated */
  @Column({ name: 'correct_answer', type: 'text', nullable: true })
  correctAnswer: string | null;

  /** @deprecated */
  @Column({
    name: 'estimate_difficulty',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  estimateDifficulty: string | null;
}