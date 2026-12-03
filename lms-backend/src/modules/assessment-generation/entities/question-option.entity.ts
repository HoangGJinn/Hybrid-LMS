import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Question } from './question.entity.js';

@Entity('question_options')
@Index('uq_option_question_order', ['questionId', 'orderIndex'], {
  unique: true,
})
// Mỗi câu đúng một đáp án đúng. Khi đổi đáp án đúng: set dòng cũ về false trước, rồi mới set dòng mới.
@Index('uq_option_one_correct', ['questionId'], {
  unique: true,
  where: '"is_correct" = true',
})
export class QuestionOption {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'question_id' })
  questionId: string;

  @ManyToOne(() => Question, (question) => question.options, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'question_id' })
  question: Relation<Question>;

  @Column({ name: 'option_text', type: 'text' })
  optionText: string;

  @Column({ name: 'is_correct', default: false })
  isCorrect: boolean;

  /** Thứ tự gốc A–D (0–3). Thứ tự hiển thị cho sinh viên nằm ở quiz_instance_questions. */
  @Column({ name: 'order_index', type: 'int' })
  orderIndex: number;
}
