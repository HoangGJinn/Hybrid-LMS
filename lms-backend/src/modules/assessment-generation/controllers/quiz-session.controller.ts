import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import {
  AnswerQuestionDto,
  PracticeInfoQueryDto,
  StartQuizSessionDto,
  StartReviewSessionDto,
} from '../dto/quiz-session.dto.js';
import type { KcFeedbackView } from '../../mastery/types/feedback.type.js';
import { QuizFeedbackService } from '../services/quiz-feedback.service.js';
import { QuizSessionService } from '../services/quiz-session.service.js';
import type { PracticeInfoView, QuizSessionQuestionView, QuizSessionView } from '../types/quiz-session-views.type.js';

/** Sinh viên làm quiz ôn tập từ câu hỏi đã duyệt của một tài liệu hoặc của cả lớp. */
@Controller('quiz-sessions')
export class QuizSessionController {
  constructor(
    private readonly sessions: QuizSessionService,
    private readonly feedback: QuizFeedbackService,
  ) {}

  /** Khung "Ôn tập" của trang tài liệu. Khai báo trước `:quizId` để "practice" không bị hiểu là id. */
  @Get('practice')
  @Auth(Role.STUDENT)
  getPracticeInfo(@Query() query: PracticeInfoQueryDto, @CurrentUser() user: AuthenticatedUser): Promise<PracticeInfoView> {
    return this.sessions.getPracticeInfo(query.classId, query.documentId, user);
  }

  @Post()
  @Auth(Role.STUDENT)
  @HttpCode(HttpStatus.CREATED)
  start(@Body() dto: StartQuizSessionDto, @CurrentUser() user: AuthenticatedUser): Promise<QuizSessionView> {
    return this.sessions.start(dto, user);
  }

  /** Ôn tổng hợp nhiều topic của lớp: topic yếu và chưa chắc chắn được hỏi nhiều hơn. */
  @Post('review')
  @Auth(Role.STUDENT)
  @HttpCode(HttpStatus.CREATED)
  startReview(@Body() dto: StartReviewSessionDto, @CurrentUser() user: AuthenticatedUser): Promise<QuizSessionView> {
    return this.sessions.startReview(dto, user);
  }

  @Get(':quizId')
  @Auth(Role.STUDENT)
  findOne(@Param('quizId', ParseUUIDPipe) quizId: string, @CurrentUser() user: AuthenticatedUser): Promise<QuizSessionView> {
    return this.sessions.findOne(quizId, user);
  }

  /**
   * Nhận xét của Gemini do phiên này kích hoạt. Chỉ có khi topic đủ số câu mới kể từ lần nhận xét trước và Gemini đã
   * xử lý xong, nên có thể rỗng; giao diện nên gọi lại sau vài giây khi vừa nộp bài.
   */
  @Get(':quizId/feedback')
  @Auth(Role.STUDENT)
  getFeedback(@Param('quizId', ParseUUIDPipe) quizId: string, @CurrentUser() user: AuthenticatedUser): Promise<KcFeedbackView[]> {
    return this.feedback.getForQuiz(quizId, user);
  }

  /** Trả lời một câu và nhận kết quả đúng/sai kèm giải thích ngay. */
  @Post(':quizId/answers')
  @Auth(Role.STUDENT)
  @HttpCode(HttpStatus.OK)
  answer(
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: AnswerQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<QuizSessionQuestionView> {
    return this.sessions.answer(quizId, dto, user);
  }

  /** Kết thúc bài, chấm điểm; câu chưa làm tính sai. */
  @Post(':quizId/finish')
  @Auth(Role.STUDENT)
  @HttpCode(HttpStatus.OK)
  finish(@Param('quizId', ParseUUIDPipe) quizId: string, @CurrentUser() user: AuthenticatedUser): Promise<QuizSessionView> {
    return this.sessions.finish(quizId, user);
  }
}