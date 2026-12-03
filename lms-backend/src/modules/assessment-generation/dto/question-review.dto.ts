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

/** Giảng viên sửa câu nháp trước khi duyệt; chỉ gửi các trường cần đổi. */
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

  /** Thay toàn bộ 4 đáp án (đúng 1 đáp án đúng). */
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

  /** Lọc theo lớp (khoá học): chỉ câu của tài liệu thuộc lớp này. */
  @IsOptional()
  @IsUUID()
  readonly classId?: string;

  /** Lọc theo một tài liệu (qua đoạn nguồn của câu hỏi). */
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

/** Import/export câu hỏi Excel của một tài liệu trong một lớp. */
export class QuestionExcelScopeDto {
  @IsUUID()
  readonly classId: string;

  @IsUUID()
  readonly documentId: string;
}
