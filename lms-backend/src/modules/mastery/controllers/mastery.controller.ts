// import { Controller, Get } from '@nestjs/common';
// import { Auth } from '../../../common/decorators/auth.decorator.js';
// import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
// import { Role } from '../../../common/enums/role.enum.js';
// import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
// import { MasteryService } from '../services/mastery.service.js';
// import type { KcMasteryView } from '../types/mastery-views.type.js';

// @Controller('mastery')
// export class MasteryController {
//   constructor(private readonly mastery: MasteryService) {}

//   @Get('kc/me')
//   @Auth(Role.STUDENT)
//   listMyKcMastery(@CurrentUser() user: AuthenticatedUser): Promise<KcMasteryView[]> {
//     return this.mastery.listKcMastery(user.id);
//   }

//   /** Điểm năng lực theo môn thuộc luồng quiz cũ, chưa dùng trong BKT cơ bản nên luôn rỗng. */
//   @Get('competency/me')
//   @Auth(Role.STUDENT)
//   listMyCompetencies(): Promise<never[]> {
//     return Promise.resolve([]);
//   }
// }

import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { MasteryService } from '../services/mastery.service.js';
import type { ClassMasteryView, KcHistoryEntryView, KcMasteryView } from '../types/mastery-views.type.js';

@Controller('mastery')
export class MasteryController {
  constructor(private readonly mastery: MasteryService) {}

  @Get('kc/me')
  @Auth(Role.STUDENT)
  listMyKcMastery(@CurrentUser() user: AuthenticatedUser): Promise<KcMasteryView[]> {
    return this.mastery.listKcMastery(user.id);
  }

  @Get('kc/:kcId/history')
  @Auth(Role.STUDENT)
  getMyKcHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kcId', ParseUUIDPipe) kcId: string,
  ): Promise<KcHistoryEntryView[]> {
    return this.mastery.getKcHistory(user.id, kcId);
  }

  /** Giảng viên quản lý lớp (hoặc admin): bảng sinh viên × topic của lớp. */
  @Get('class/:classId')
  @Auth(Role.LECTURER, Role.ADMIN)
  getClassMastery(
    @CurrentUser() user: AuthenticatedUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<ClassMasteryView> {
    return this.mastery.getClassMastery(classId, user);
  }
}