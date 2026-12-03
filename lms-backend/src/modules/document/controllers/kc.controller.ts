// controllers/kc.controller.ts
import { Body, Controller, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { Auth } from '../../../common/decorators/auth.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Role } from '../../../common/enums/role.enum.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { UpdateKcDto } from '../dto/update-kc.dto.js';
import { KcService } from '../services/kc.service.js';

@Controller('kcs')
export class KcController {
  constructor(private readonly kcService: KcService) {}

  @Patch(':id')
  @Auth(Role.LECTURER, Role.ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateKcDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.kcService.update(id, dto, user);
  }
}