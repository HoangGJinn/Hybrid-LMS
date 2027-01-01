import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsEnum, IsInt, IsUUID, Max, Min } from 'class-validator';
import { MAX_DIFFICULTY, MIN_DIFFICULTY } from '../constants/difficulty-scale.constant.js';
import { QuestionType } from '../enums/question-type.enum.js';

export const MAX_QUESTIONS_PER_JOB = 20;

export class StartGenerationDto {
  @IsUUID()
  readonly classId: string;

  @IsUUID()
  readonly documentId: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_QUESTIONS_PER_JOB)
  readonly numQuestions: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(QuestionType, { each: true })
  readonly types: QuestionType[];

  /** Target difficulty levels (1-5); generated questions are split evenly across them. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_DIFFICULTY)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(MIN_DIFFICULTY, { each: true })
  @Max(MAX_DIFFICULTY, { each: true })
  readonly difficulties: number[];
}
