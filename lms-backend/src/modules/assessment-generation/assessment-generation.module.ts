import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileModule } from '../../shared/file/file.module.js';
import { DocumentModule } from '../document/document.module.js';
import { MasteryModule } from '../mastery/mastery.module.js';
import { QuestionBankFacade } from './facades/question-bank.facade.js';
import { QuestionGenerationController } from './controllers/question-generation.controller.js';
import { QuizSessionController } from './controllers/quiz-session.controller.js';
import { GenerationJob } from './entities/generation-job.entity.js';
import { LlmPromptLog } from './entities/llm-prompt-log.entity.js';
import { QuestionDistraction } from './entities/question-distraction.entity.js';
import { QuizInstanceAnswer } from './entities/quiz-instance-answer.entity.js';
import { QuizInstanceQuestion } from './entities/quiz-instance-question.entity.js';
import { QuizInstance } from './entities/quiz-instance.entity.js';
import { QuizResultExport } from './entities/quiz-result-export.entity.js';
import { QuestionOption } from './entities/question-option.entity.js';
import { Question } from './entities/question.entity.js';
import { QuestionImportBatch } from './entities/question-import-batch.entity.js';
import { QuestionExcelService } from './services/question-excel.service.js';
import { QuestionGenerationService } from './services/question-generation.service.js';
import { QuestionReviewService } from './services/question-review.service.js';
import { QuizFeedbackService } from './services/quiz-feedback.service.js';
import { QuizSessionService } from './services/quiz-session.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GenerationJob,
      LlmPromptLog,
      Question,
      QuestionDistraction,
      QuestionImportBatch,
      QuestionOption,
      QuizInstanceAnswer,
      QuizInstanceQuestion,
      QuizInstance,
      QuizResultExport,
    ]),
    DocumentModule,
    FileModule,
    MasteryModule,
  ],
  controllers: [QuestionGenerationController, QuizSessionController],
  providers: [
    QuestionGenerationService,
    QuestionReviewService,
    QuestionExcelService,
    QuizSessionService,
    QuizFeedbackService,
    QuestionBankFacade,
  ],
  exports: [QuestionBankFacade],
})
export class AssessmentGenerationModule {}
