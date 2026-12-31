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
import type { QuizFeedbackResult } from '../types/quiz-feedback-result.type.js';
import { QuizFeedbackService } from '../services/quiz-feedback.service.js';
import { QuizSessionService } from '../services/quiz-session.service.js';
import type { PracticeInfoView, QuizSessionQuestionView, QuizSessionView } from '../types/quiz-session-views.type.js';

/** Student practice quiz endpoints backed by approved question bank items. */
@Controller('quiz-sessions')
export class QuizSessionController {
  constructor(
    private readonly sessions: QuizSessionService,
    private readonly feedback: QuizFeedbackService,
  ) {}

  /** Document practice summary. Declared before `:quizId` so "practice" is not matched as an id. */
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

  /** Adaptive class review prioritizing weak and low-confidence topics. */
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
   * Gemini feedback status for this session: READY, GENERATING (poll again),
   * or INSUFFICIENT (not enough new answers yet).
   */
  @Get(':quizId/feedback')
  @Auth(Role.STUDENT)
  getFeedback(@Param('quizId', ParseUUIDPipe) quizId: string, @CurrentUser() user: AuthenticatedUser): Promise<QuizFeedbackResult> {
    return this.feedback.getForQuiz(quizId, user);
  }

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

  @Post(':quizId/finish')
  @Auth(Role.STUDENT)
  @HttpCode(HttpStatus.OK)
  finish(@Param('quizId', ParseUUIDPipe) quizId: string, @CurrentUser() user: AuthenticatedUser): Promise<QuizSessionView> {
    return this.sessions.finish(quizId, user);
  }
}