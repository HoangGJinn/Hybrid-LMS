import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { Auth } from '../../common/decorators/auth.decorator.js';
import { Role } from '../../common/enums/role.enum.js';
import { GeminiMetricsStore } from './gemini-metrics.store.js';
import { GeminiQueueService } from './gemini-queue.service.js';
import { GeminiQuotaService } from './gemini-quota.service.js';
import { SAMPLE_PROMPTS } from './gemini-samples.js';
import { GEMINI_KINDS, type GeminiKind } from './gemini.tasks.js';
import type { GeminiStatsResponse } from './gemini.types.js';

class TestGeminiDto {
  @IsIn(GEMINI_KINDS as unknown as string[])
  kind: GeminiKind;
}

@ApiTags('Admin Gemini')
@Controller('admin/gemini')
@Auth(Role.ADMIN)
export class GeminiAdminController {
  constructor(
    private readonly metrics: GeminiMetricsStore,
    private readonly queue: GeminiQueueService,
    private readonly quota: GeminiQuotaService,
  ) {}

  @Get('stats')
  @ApiOperation({ summary: 'Token, lưu lượng, độ trễ, hàng đợi và hạn mức Gemini' })
  async stats(@Query('days') days?: string): Promise<GeminiStatsResponse> {
    const n = Math.min(30, Math.max(1, Number(days) || 7));
    const [snapshot, queue] = await Promise.all([this.metrics.getSnapshot(n, this.quota.sinceMs), this.queue.counts()]);
    return { enabled: true, ...snapshot, queue };
  }

  @Post('test')
  @ApiOperation({ summary: 'Chạy thử một lần gọi Gemini với prompt giả lập (đi qua hàng đợi)' })
  async test(@Body() dto: TestGeminiDto) {
    const started = Date.now();
    const result = await this.queue.run(dto.kind, SAMPLE_PROMPTS[dto.kind], { synthetic: true });
    return { kind: dto.kind, elapsedMs: Date.now() - started, result };
  }
}

/** Khi chưa cấu hình GEMINI_API_KEY, trang admin vẫn nhận được phản hồi rõ ràng. */
@ApiTags('Admin Gemini')
@Controller('admin/gemini')
@Auth(Role.ADMIN)
export class GeminiDisabledController {
  @Get('stats')
  stats(): GeminiStatsResponse {
    return { enabled: false };
  }
}