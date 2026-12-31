import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { MAX_PRACTICE_QUESTIONS, MIN_PRACTICE_QUESTIONS } from '../constants/quiz-session.constant.js';

export class StartQuizSessionDto {
  @IsUUID()
  readonly classId: string;

  @IsUUID()
  readonly documentId: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_PRACTICE_QUESTIONS)
  @Max(MAX_PRACTICE_QUESTIONS)
  readonly numQuestions?: number;
}

export class StartReviewSessionDto {
  @IsUUID()
  readonly classId: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_PRACTICE_QUESTIONS)
  @Max(MAX_PRACTICE_QUESTIONS)
  readonly numQuestions?: number;
}

export class PracticeInfoQueryDto {
  @IsUUID()
  readonly classId: string;

  @IsUUID()
  readonly documentId: string;
}

export class AnswerQuestionDto {
  /** References quiz_instance_questions.id, not the bank question id. */
  @IsUUID()
  readonly questionId: string;

  @IsUUID()
  readonly optionId: string;
}