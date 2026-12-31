import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ClassService } from '../services/class.service.js';
import { CreateClassDto } from '../dto/create-class.dto.js';
import { UpdateClassDto } from '../dto/update-class.dto.js';
import { ImportClassesDto } from '../dto/import-classes.dto.js';
import { ImportClassDataDto } from '../dto/import-class-data.dto.js';
import { ClassDataImportService } from '../services/class-data-import.service.js';
import { ClassDataImportResult } from '../types/class-data-import.type.js';
import { ClassExportService } from '../services/class-export.service.js';
import type { ClassListExportRow } from '../utils/class-list-export.builder.js';
import { ClassImportService } from '../services/class-import.service.js';
import { sendXlsx } from '../../../shared/excel/workbook.util.js';
import { ClassImportResult } from '../types/class-import.type.js';
import { ClassView } from '../types/class-view.type.js';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { AcademicFacade } from '../facades/academic.facade.js';
import { Role } from '../../../common/enums/role.enum.js';
import { ClassmateView } from '../types/classmate-view.type.js';
import { RosterStudentView } from '../types/roster-student-view.type.js';
import { QueryMyClassesDto } from '../dto/query-my-classes.dto.js';
import { PaginatedResult } from '../../../common/types/paginated-result.type.js';

@Controller('classes')
@Auth(Role.ADMIN)
export class ClassController {
  constructor(
    private readonly classService: ClassService,
    private readonly importService: ClassImportService,
    private readonly dataImportService: ClassDataImportService,
    private readonly exportService: ClassExportService,
    private readonly academicFacade: AcademicFacade,
  ) {}

  /**
   * Returns classes belonging to the current user:
   * - STUDENT -> classes they are enrolled in
   * - LECTURER -> classes they teach
   * - Other roles -> empty list
   */
  @Get('my')
  @Auth(Role.STUDENT, Role.LECTURER, Role.ADMIN)
  async getMyClasses(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryMyClassesDto = {},
  ): Promise<PaginatedResult<ClassView> | ClassView[]> {
    if (
      query.page !== undefined ||
      query.limit !== undefined ||
      query.search !== undefined ||
      query.status !== undefined ||
      query.sort !== undefined
    ) {
      return this.classService.findMyClasses(user.id, user.role, query);
    }
    if (user.role === Role.STUDENT) {
      return this.academicFacade.getClassesByStudent(user.id);
    }
    if (user.role === Role.LECTURER) {
      return this.academicFacade.getClassesByLecturer(user.id);
    }
    return [];
  }

  @Post()
  async create(@Body() dto: CreateClassDto): Promise<ClassView> {
    return this.classService.create(dto);
  }

  /**
   * Bulk create from the rows of an Excel file. With `dryRun` it only reports, per row, whether the
   * class would be created, skipped as a duplicate (code already in use or repeated in the file) or
   * rejected; without it the valid rows are created.
   */
  @Post('import')
  async importClasses(
    @Body() dto: ImportClassesDto,
  ): Promise<ClassImportResult> {
    return this.importService.importClasses(dto);
  }

  /**
   * Creates the classes of several roster files and adds their students. With `dryRun` it only
   * reports, per file and row, what would happen; without it everything valid is created in one
   * transaction.
   */
  @Post('import-data')
  async importClassData(
    @Body() dto: ImportClassDataDto,
  ): Promise<ClassDataImportResult> {
    return this.dataImportService.importData(dto);
  }

  /** JSON list of every class the lecturer teaches (ended ones included), for admin user details. */
  @Get('lecturers/:lecturerId')
  async getLecturerClasses(
    @Param('lecturerId', ParseUUIDPipe) lecturerId: string,
  ): Promise<ClassListExportRow[]> {
    return this.exportService.getLecturerClasses(lecturerId);
  }

  /** JSON list of every class the student is enrolled in (ended ones included), for admin user details. */
  @Get('students/:studentId')
  async getStudentClasses(
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ): Promise<ClassListExportRow[]> {
    return this.exportService.getStudentClasses(studentId);
  }

  /**
   * Excel list of every class the lecturer teaches (ended ones included). Written to `response`
   * directly so the JSON envelope does not wrap the file.
   */
  @Get('export/lecturers/:lecturerId')
  async exportLecturerClasses(
    @Param('lecturerId', ParseUUIDPipe) lecturerId: string,
    @Res() response: Response,
  ): Promise<void> {
    sendXlsx(response, await this.exportService.exportLecturerClasses(lecturerId));
  }

  /** Excel list of every class the student is enrolled in (ended ones included). */
  @Get('export/students/:studentId')
  async exportStudentClasses(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Res() response: Response,
  ): Promise<void> {
    sendXlsx(response, await this.exportService.exportStudentClasses(studentId));
  }

  @Get()
  async getAll(
    @Query('isActive', new ParseBoolPipe({ optional: true }))
    isActive?: boolean,
    @Query('semesterId') semesterId?: string,
    @Query('search') search?: string,
    @Query('isDeleted', new ParseBoolPipe({ optional: true }))
    isDeleted?: boolean,
  ): Promise<ClassView[]> {
    return this.classService.findAll({
      isActive,
      semesterId,
      search,
      ...(isDeleted !== undefined ? { isDeleted } : {}),
    });
  }

  @Get(':id')
  @Auth(Role.STUDENT, Role.LECTURER, Role.ADMIN)
  async getById(@Param('id') id: string): Promise<ClassView> {
    const cls = await this.classService.findById(id);
    const count = await this.classService.countStudents(id);
    return ClassView.fromEntity(cls, count);
  }

  @Get(':id/classmates')
  @Auth(Role.STUDENT, Role.LECTURER, Role.ADMIN)
  async getClassmates(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ClassmateView[]> {
    return this.classService.getClassmates(id, user);
  }

  @Get(':id/students')
  @Auth(Role.LECTURER, Role.ADMIN)
  async getRoster(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RosterStudentView[]> {
    return this.classService.getRoster(id, user);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateClassDto,
  ): Promise<ClassView> {
    return this.classService.update(id, dto);
  }

  @Patch(':id/deactivate')
  async deactivate(@Param('id') id: string): Promise<ClassView> {
    return this.classService.deactivate(id);
  }

  @Delete(':id')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<ClassView> {
    return this.classService.remove(id, actor?.id ?? null);
  }
}