import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { sendXlsx } from '../../../shared/excel/workbook.util.js';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import {
  BankDocumentsQueryDto,
  BankScopeQueryDto,
  ListJobsQueryDto,
  ListQuestionsQueryDto,
  QuestionExcelScopeDto,
  ReviewQuestionsDto,
  UpdateQuestionDto,
} from '../dto/question-review.dto.js';
import { StartGenerationDto } from '../dto/start-generation.dto.js';
import { MAX_EXCEL_BYTES, QuestionExcelService, type ImportResult, type UploadedExcel } from '../services/question-excel.service.js';
import { QuestionGenerationService } from '../services/question-generation.service.js';
import { QuestionReviewService } from '../services/question-review.service.js';
import { GenerationJobView, QuestionDraftView } from '../types/generation-views.type.js';

/** Generates draft questions from lecture PDFs via Gemini for lecturer review. */
@Controller('assessment-generation')
export class QuestionGenerationController {
  constructor(
    private readonly generation: QuestionGenerationService,
    private readonly review: QuestionReviewService,
    private readonly excel: QuestionExcelService,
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

  @Get('questions/topics')
  @Auth(Role.LECTURER, Role.ADMIN)
  listBankTopics(
    @Query() query: BankScopeQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ kcId: string; name: string; count: number }[]> {
    return this.review.listBankTopics(user, query.classId);
  }

  @Get('questions/documents')
  @Auth(Role.LECTURER, Role.ADMIN)
  listBankDocuments(
    @Query() query: BankDocumentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ documentId: string; title: string; count: number }[]> {
    return this.review.listBankDocuments(query.classId, user);
  }

  @Get('questions/template')
  @Auth(Role.LECTURER, Role.ADMIN)
  async downloadTemplate(@Res() response: Response): Promise<void> {
    sendXlsx(response, await this.excel.template());
  }

  /** Exports approved document questions as Excel directly to the HTTP response. */
  @Get('questions/export')
  @Auth(Role.LECTURER, Role.ADMIN)
  async exportQuestions(
    @Query() query: QuestionExcelScopeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ): Promise<void> {
    sendXlsx(response, await this.excel.export(query.classId, query.documentId, user));
  }

  /** Imports questions from Excel into a document; valid rows go live immediately. */
  @Post('questions/import')
  @Auth(Role.LECTURER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_EXCEL_BYTES } }))
  importQuestions(
    @UploadedFile() file: UploadedExcel | undefined,
    @Body() body: QuestionExcelScopeDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ImportResult> {
    return this.excel.import(file, body.classId, body.documentId, user);
  }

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