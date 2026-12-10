import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import { QuizInstanceQuestion } from './quiz-instance-question.entity.js';
import { QuestionOption } from './question-option.entity.js';
import { Student } from '../../user/entities/student.entity.js';

/** = "attempt" trong báo cáo. Mỗi câu được phát có tối đa một câu trả lời. */
@Entity('quiz_instance_answers')
@Unique('uq_answer_question_student', ['questionId', 'studentId'])
@Index('idx_answer_student_answered', ['studentId', 'answeredAt'])
export class QuizInstanceAnswer {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'question_id' })
  questionId: string;

  @ManyToOne(() => QuizInstanceQuestion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'question_id' })
  question: QuizInstanceQuestion;

  @Column({ name: 'student_id' })
  studentId: string;

  @ManyToOne(() => Student)
  @JoinColumn({ name: 'student_id' })
  student: Student;

  @Column({ name: 'selected_option_id', type: 'uuid', nullable: true })
  selectedOptionId: string | null;

  @ManyToOne(() => QuestionOption, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'selected_option_id' })
  selectedOptionRef: QuestionOption | null;

  @Column({ name: 'is_correct' })
  isCorrect: boolean;

  @CreateDateColumn({ name: 'answered_at', type: 'timestamptz' })
  readonly answeredAt: Date;

  /** @deprecated Luồng cũ lưu chuỗi đáp án; dùng selected_option_id. */
  @Column({ name: 'selected_option', type: 'varchar', length: 255, nullable: true })
  selectedOption: string | null;
}