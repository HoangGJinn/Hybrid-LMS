import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { GenerateRoadmapDto, UpdateRoadmapItemStatusDto } from '../dto/roadmap.dto.js';
import { RoadmapService } from '../services/roadmap.service.js';
import type { SubjectRoadmapView } from '../types/roadmap-views.type.js';

/** Lộ trình học cá nhân hoá theo từng môn, do LLM sinh từ mastery của sinh viên ở từng topic. */
@Controller('roadmaps')
export class RoadmapController {
  constructor(private readonly roadmaps: RoadmapService) {}

  /** Mỗi môn đang học: mastery từng topic và lộ trình mới nhất (null khi chưa sinh). */
  @Get('me')
  @Auth(Role.STUDENT)
  listMine(@CurrentUser() user: AuthenticatedUser): Promise<SubjectRoadmapView[]> {
    return this.roadmaps.listMine(user.id);
  }

  /** Sinh phiên bản lộ trình mới của một môn từ mastery hiện tại (có thể mất vài chục giây). */
  @Post('me/subjects/:subjectId/generate')
  @Auth(Role.STUDENT)
  generate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
    @Body() dto: GenerateRoadmapDto,
  ): Promise<SubjectRoadmapView> {
    return this.roadmaps.generate(user.id, subjectId, dto.horizonDays);
  }

  @Patch('items/:itemId/status')
  @Auth(Role.STUDENT)
  updateItemStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateRoadmapItemStatusDto,
  ) {
    return this.roadmaps.updateItemStatus(user.id, itemId, dto.status);
  }
}
