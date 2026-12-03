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

/** Sinh câu hỏi từ PDF bằng Gemini, rồi giảng viên duyệt trước khi vào ngân hàng câu hỏi. */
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

  /** Chủ đề (KC) có câu đã duyệt trong ngân hàng, để lọc ngân hàng câu hỏi. */
  @Get('questions/topics')
  @Auth(Role.LECTURER, Role.ADMIN)
  listBankTopics(
    @Query() query: BankScopeQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ kcId: string; name: string; count: number }[]> {
    return this.review.listBankTopics(user, query.classId);
  }

  /** Tài liệu của lớp kèm số câu đã duyệt, để lọc/hiển thị ngân hàng theo tài liệu. */
  @Get('questions/documents')
  @Auth(Role.LECTURER, Role.ADMIN)
  listBankDocuments(
    @Query() query: BankDocumentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ documentId: string; title: string; count: number }[]> {
    return this.review.listBankDocuments(query.classId, user);
  }

  /** File Excel mẫu để import câu hỏi. */
  @Get('questions/template')
  @Auth(Role.LECTURER, Role.ADMIN)
  async downloadTemplate(@Res() response: Response): Promise<void> {
    sendXlsx(response, await this.excel.template());
  }

  /** Câu đã duyệt của một tài liệu, xuất ra Excel (ghi thẳng vào response để không bị bọc JSON). */
  @Get('questions/export')
  @Auth(Role.LECTURER, Role.ADMIN)
  async exportQuestions(
    @Query() query: QuestionExcelScopeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ): Promise<void> {
    sendXlsx(response, await this.excel.export(query.classId, query.documentId, user));
  }

  /** Import câu hỏi từ Excel vào tài liệu; câu hợp lệ vào ngân hàng ngay, dòng lỗi được báo lại. */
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