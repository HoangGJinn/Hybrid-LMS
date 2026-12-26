import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { emptyToUndefined } from '../../../common/utils/string.util.js';
import { LecturerAnalyticsService } from '../services/lecturer-analytics.service.js';
import type {
  ClassAnalytics,
  LecturerAnalytics,
} from '../types/lecturer-analytics.type.js';

/** `GET /api/lecturer/analytics`: overview of all the lecturer's classes in a semester. */
@Controller('lecturer/analytics')
@Auth(Role.LECTURER)
export class LecturerAnalyticsController {
  constructor(private readonly service: LecturerAnalyticsService) {}

  /** `semesterId` is optional; an unknown value falls back to the newest semester. */
  @Get()
  getOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Query('semesterId') semesterId?: string,
  ): Promise<LecturerAnalytics> {
    return this.service.getOverview(
      user.id,
      emptyToUndefined(semesterId),
      new Date(),
    );
  }
}

/** `GET /api/classes/:id/analytics`: detail of one class (weak knowledge components + students). */
@Controller('classes')
export class ClassAnalyticsController {
  constructor(private readonly service: LecturerAnalyticsService) {}

  @Get(':id/analytics')
  @Auth(Role.LECTURER, Role.ADMIN)
  getClassAnalytics(
    @Param('id', new ParseUUIDPipe()) classId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ClassAnalytics> {
    return this.service.getClassAnalytics(classId, user, new Date());
  }
}