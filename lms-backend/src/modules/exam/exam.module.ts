import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileModule } from '../../shared/file/file.module.js';
import { AcademicModule } from '../academic/academic.module.js';
import { ContentModule } from '../content/content.module.js';
import { ExamController } from './controllers/exam.controller.js';
import { LecturerExamController } from './controllers/lecturer-exam.controller.js';
import { StudentExamController } from './controllers/student-exam.controller.js';
import { ExamQuestionOption } from './entities/exam-question-option.entity.js';
import { ExamQuestion } from './entities/exam-question.entity.js';
import { ExamSchedule } from './entities/exam-schedule.entity.js';
import { ExamSection } from './entities/exam-section.entity.js';
import { ExamSessionAnswer } from './entities/exam-session-answer.entity.js';
import { ExamSessionFile } from './entities/exam-session-file.entity.js';
import { ExamSession } from './entities/exam-session.entity.js';
import { ExamRepository } from './repositories/exam.repository.js';
import { ExamSessionRepository } from './repositories/exam-session.repository.js';
import { ExamCleanupService } from './services/exam-cleanup.service.js';
import { ExamGradingService } from './services/exam-grading.service.js';
import { ExamService } from './services/exam.service.js';
import { StudentExamService } from './services/student-exam.service.js';
import { ExamFacade } from './facades/exam.facade.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExamQuestion,
      ExamQuestionOption,
      ExamSchedule,
      ExamSection,
      ExamSession,
      ExamSessionAnswer,
      ExamSessionFile,
    ]),
    AcademicModule,
    forwardRef(() => ContentModule),
    FileModule,
  ],
  controllers: [ExamController, StudentExamController, LecturerExamController],
  providers: [
    ExamRepository,
    ExamSessionRepository,
    ExamService,
    StudentExamService,
    ExamGradingService,
    ExamCleanupService,
    ExamFacade,
  ],
  exports: [ExamFacade],
})
export class ExamModule {}
