import { DynamicModule, Logger, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GeminiCallLog } from './entities/gemini-call-log.entity.js';
import { GeminiAdminController, GeminiDisabledController } from './gemini-admin.controller.js';
import { GeminiMetricsStore } from './gemini-metrics.store.js';
import { GeminiQueueService } from './gemini-queue.service.js';
import { GeminiQuotaService } from './gemini-quota.service.js';
import { GeminiConfig } from './gemini.config.js';
import { GeminiService } from './gemini.service.js';
import { GeminiWorker } from './gemini.worker.js';

@Module({})
export class GeminiModule {
  /** Chỉ bật khi có GEMINI_API_KEY (ConfigModule.forRoot phải được import trước). */
  static register(): DynamicModule {
    if (!process.env.GEMINI_API_KEY) {
      new Logger(GeminiModule.name).warn('GEMINI_API_KEY chưa đặt – tích hợp Gemini đang TẮT');
      return { module: GeminiModule, controllers: [GeminiDisabledController] };
    }
    return {
      module: GeminiModule,
      // Global để các module nghiệp vụ inject GeminiService/GeminiQueueService mà không import lại.
      global: true,
      imports: [TypeOrmModule.forFeature([GeminiCallLog])],
      controllers: [GeminiAdminController],
      providers: [GeminiConfig, GeminiMetricsStore, GeminiQuotaService, GeminiService, GeminiQueueService, GeminiWorker],
      exports: [GeminiQueueService, GeminiService],
    };
  }
}