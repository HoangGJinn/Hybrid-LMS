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
import { Subject } from '../../academic/entities/subject.entity.js';

@Entity('learning_roadmaps')
@Index('idx_roadmap_student_subject_version', [
  'studentId',
  'subjectId',
  'version',
])
export class LearningRoadmap {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column({ name: 'student_id' })
  studentId: string;

  @ManyToOne(() => Student)
  @JoinColumn({ name: 'student_id' })
  student: Student;

  @Column({ name: 'subject_id' })
  subjectId: string;

  @ManyToOne(() => Subject)
  @JoinColumn({ name: 'subject_id' })
  subject: Subject;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

  @Column({ name: 'based_on_mastery', type: 'jsonb', nullable: true })
  basedOnMastery: Record<string, number> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  readonly createdAt: Date;
}
