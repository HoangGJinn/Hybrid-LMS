import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import {
  ListJobsQueryDto,
  ListQuestionsQueryDto,
  ReviewQuestionsDto,
  UpdateQuestionDto,
} from '../dto/question-review.dto.js';
import { StartGenerationDto } from '../dto/start-generation.dto.js';
import { QuestionGenerationService } from '../services/question-generation.service.js';
import { QuestionReviewService } from '../services/question-review.service.js';
import { GenerationJobView, QuestionDraftView } from '../types/generation-views.type.js';

/** Sinh câu hỏi từ PDF bằng Gemini, rồi giảng viên duyệt trước khi vào ngân hàng câu hỏi. */
@Controller('assessment-generation')
export class QuestionGenerationController {
  constructor(
    private readonly generation: QuestionGenerationService,
    private readonly review: QuestionReviewService,
  ) {}

  @Post('jobs')
  @Auth(Role.LECTURER, Role.ADMIN)
  @HttpCode(HttpStatus.ACCEPTED)
  startJob(@Body() dto: StartGenerationDto, @CurrentUser() user: AuthenticatedUser): Promise<GenerationJobView> {
    return this.generation.start(dto, user);
  }

  @Get('jobs')
  @Auth(Role.LECTURER, Role.ADMIN)
  listJobs(@Query() query: ListJobsQueryDto, @CurrentUser() user: AuthenticatedUser): Promise<GenerationJobView[]> {
    return this.generation.findByClass(query.classId, user);
  }

  @Get('jobs/:jobId')
  @Auth(Role.LECTURER, Role.ADMIN)
  getJob(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<GenerationJobView> {
    return this.generation.findOne(jobId, user);
  }

  @Get('questions')
  @Auth(Role.LECTURER, Role.ADMIN)
  listQuestions(
    @Query() query: ListQuestionsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ items: QuestionDraftView[]; total: number }> {
    return this.review.list(query, user);
  }

  /** Chủ đề (KC) có câu đã duyệt trong ngân hàng, để lọc ngân hàng câu hỏi. */
  @Get('questions/topics')
  @Auth(Role.LECTURER, Role.ADMIN)
  listBankTopics(@CurrentUser() user: AuthenticatedUser): Promise<{ kcId: string; name: string; count: number }[]> {
    return this.review.listBankTopics(user);
  }

  /** Duyệt (approve) hoặc loại (reject) một hay nhiều câu nháp. */
  @Post('questions/review')
  @Auth(Role.LECTURER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  reviewQuestions(
    @Body() dto: ReviewQuestionsDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ updated: number }> {
    return this.review.review(dto, user);
  }

  @Patch('questions/:questionId')
  @Auth(Role.LECTURER, Role.ADMIN)
  updateQuestion(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() dto: UpdateQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<QuestionDraftView> {
    return this.review.update(questionId, dto, user);
  }
}