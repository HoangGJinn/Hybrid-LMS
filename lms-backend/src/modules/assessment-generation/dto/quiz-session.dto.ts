import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { MAX_PRACTICE_QUESTIONS, MIN_PRACTICE_QUESTIONS } from '../constants/quiz-session.constant.js';

/** Sinh viên bắt đầu một phiên ôn tập từ câu đã duyệt của một tài liệu. */
export class StartQuizSessionDto {
  @IsUUID()
  readonly classId: string;

  @IsUUID()
  readonly documentId: string;

  /** Bỏ trống thì lấy mặc định; nếu tài liệu ít câu hơn thì lấy hết. */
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

/** Trả lời một câu; chấm và trả đáp án ngay (chế độ ôn tập). Mỗi câu chỉ trả lời được một lần. */
export class AnswerQuestionDto {
  /** quiz_instance_questions.id (không phải id câu trong ngân hàng). */
  @IsUUID()
  readonly questionId: string;

  @IsUUID()
  readonly optionId: string;
}