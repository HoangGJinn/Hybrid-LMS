import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { GenerationJob } from './generation-job.entity.js';
import { Student } from '../../user/entities/student.entity.js';
import { Subject } from '../../academic/entities/subject.entity.js';
import { KnowledgeComponent } from '../../document/entities/knowledge-component.entity.js';
import { QuizInstanceStatus } from '../enums/quiz-instance-status.enum.js';
import { QuizInstanceType } from '../enums/quiz-instance-type.enum.js';
import { numericTransformer } from '../../../common/transformers/numeric.transformer.js';

@Entity('quiz_instances')
@Index('idx_quiz_student_kc_type_created', ['studentId', 'kcId', 'type', 'createdAt'])
export class QuizInstance {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'student_id' })
  studentId: string;

  @ManyToOne(() => Student)
  @JoinColumn({ name: 'student_id' })
  student: Student;

  @Column({
    type: 'enum',
    enum: QuizInstanceType,
    default: QuizInstanceType.PRACTICE_COURSE, // các dòng cũ nhận giá trị này
  })
  type: QuizInstanceType;

  @Column({ name: 'subject_id', type: 'uuid', nullable: true })
  subjectId: string | null;

  @ManyToOne(() => Subject, { nullable: true })
  @JoinColumn({ name: 'subject_id' })
  subject: Subject | null;

  /** Populated for practice_topic sessions only. */
  @Column({ name: 'kc_id', type: 'uuid', nullable: true })
  kcId: string | null;

  @ManyToOne(() => KnowledgeComponent, { nullable: true })
  @JoinColumn({ name: 'kc_id' })
  knowledgeComponent: KnowledgeComponent | null;

  /** Null means unlimited questions until the student finishes manually. */
  @Column({ name: 'num_questions', type: 'int', nullable: true })
  numQuestions: number | null;

  /** Used for mock_exam sessions only. */
  @Column({ name: 'time_limit_seconds', type: 'int', nullable: true })
  timeLimitSeconds: number | null;

  @Column({
    type: 'enum',
    enum: QuizInstanceStatus,
    default: QuizInstanceStatus.CREATED,
  })
  status: QuizInstanceStatus;

  @Column({
    type: 'numeric',
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  score: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  readonly createdAt: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @Column({ name: 'student_notified', default: false })
  studentNotified: boolean;

  // Legacy columns kept nullable for backwards compatibility

  /** @deprecated Practice sessions now draw directly from the question bank. */
  @Column({ name: 'generation_job_id', type: 'uuid', nullable: true })
  generationJobId: string | null;

  @ManyToOne(() => GenerationJob, { nullable: true })
  @JoinColumn({ name: 'generation_job_id' })
  generationJob: GenerationJob | null;

  /** @deprecated */
  @Column({
    name: 'generation_strategy',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  generationStrategy: string | null;

  /** @deprecated */
  @Column({
    name: 'target_difficulty',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  targetDifficulty: string | null;

  /** @deprecated */
  @Column({ name: 'random_seed', type: 'varchar', length: 100, nullable: true })
  randomSeed: string | null;
}