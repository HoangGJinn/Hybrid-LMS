import { Controller, Get, Query } from '@nestjs/common';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { emptyToUndefined } from '../../../common/utils/string.util.js';
import { LecturerDashboardService } from '../services/lecturer-dashboard.service.js';
import type { LecturerDashboardOverview } from '../types/lecturer-dashboard-overview.type.js';

@Controller('lecturer/dashboard')
@Auth(Role.LECTURER)
export class LecturerDashboardController {
  constructor(
    private readonly lecturerDashboardService: LecturerDashboardService,
  ) {}

  /** `from`/`to` (`YYYY-MM-DD`, Asia/Ho_Chi_Minh) select the trend range; otherwise `days` (7, 14 or 30, default 14) is used. */
  @Get('overview')
  getOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Query('days') days?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<LecturerDashboardOverview> {
    const trimmedDays = days?.trim();
    const parsedDays =
      trimmedDays && /^\d+$/.test(trimmedDays)
        ? Number(trimmedDays)
        : undefined;
    return this.lecturerDashboardService.getOverview(user.id, new Date(), {
      days: parsedDays,
      from: emptyToUndefined(from),
      to: emptyToUndefined(to),
    });
  }
}
