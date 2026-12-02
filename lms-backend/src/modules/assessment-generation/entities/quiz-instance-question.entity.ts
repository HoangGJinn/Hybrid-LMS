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

/** Một câu được phát cho sinh viên trong phiên (chọn từ ngân hàng, từng câu một). */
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

  /** Câu trong ngân hàng. nullable chỉ vì dữ liệu luồng cũ chưa có. */
  @Column({ name: 'question_id', type: 'uuid', nullable: true })
  questionId: string | null;

  @ManyToOne(() => Question, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'question_id' })
  question: Question | null;

  /** Thứ tự đã xáo trộn của các question_options.id khi hiển thị. */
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

  // ---- Cột của luồng cũ (nội dung câu lưu thẳng trong phiên), giờ để nullable ----

  /** @deprecated Dùng question_id. */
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