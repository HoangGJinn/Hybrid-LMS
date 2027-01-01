import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MAX_DIFFICULTY, MIN_DIFFICULTY } from '../constants/difficulty-scale.constant.js';
import { BloomLevel } from '../enums/bloom-level.enum.js';
import { QuestionStatus } from '../enums/question-status.enum.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class QuestionOptionInputDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  readonly text: string;

  @IsBoolean()
  readonly isCorrect: boolean;
}

export class UpdateQuestionDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  readonly stem?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  readonly codeSnippet?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  readonly explanation?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_DIFFICULTY)
  @Max(MAX_DIFFICULTY)
  readonly difficulty?: number;

  @IsOptional()
  @IsEnum(BloomLevel)
  readonly bloom?: BloomLevel;

  /** Replaces all 4 options (must contain exactly 1 correct answer). */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionInputDto)
  readonly options?: QuestionOptionInputDto[];
}

export enum ReviewDecision {
  APPROVE = 'approve',
  REJECT = 'reject',
}

export class ReviewQuestionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  readonly ids: string[];

  @IsEnum(ReviewDecision)
  readonly decision: ReviewDecision;
}

export class ListQuestionsQueryDto {
  @IsOptional()
  @IsUUID()
  readonly kcId?: string;

  @IsOptional()
  @IsUUID()
  readonly jobId?: string;

  @IsOptional()
  @IsUUID()
  readonly classId?: string;

  @IsOptional()
  @IsUUID()
  readonly documentId?: string;

  @IsOptional()
  @IsEnum(QuestionStatus)
  readonly status?: QuestionStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  readonly limit?: number;
}

export class ListJobsQueryDto {
  @IsUUID()
  readonly classId: string;
}

export class BankScopeQueryDto {
  @IsOptional()
  @IsUUID()
  readonly classId?: string;
}

export class BankDocumentsQueryDto {
  @IsUUID()
  readonly classId: string;
}

export class QuestionExcelScopeDto {
  @IsUUID()
  readonly classId: string;

  @IsUUID()
  readonly documentId: string;
}
