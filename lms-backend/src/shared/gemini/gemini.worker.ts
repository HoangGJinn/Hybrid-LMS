import { randomInt } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { GeminiConfig } from './gemini.config.js';
import {
  GeminiOverloadedError, GeminiPermanentError, GeminiQuotaExhaustedError, GeminiRateLimitError,
} from './gemini.errors.js';
import { GeminiService } from './gemini.service.js';
import { GEMINI_TASKS } from './gemini.tasks.js';
import { GEMINI_QUEUE, type GeminiJobData } from './gemini-queue.service.js';
import { redisConnection } from './gemini-redis.util.js';

/**
 * Worker xử lý mọi lần gọi Gemini:
 *  - limiter theo RPM thật của project (GEMINI_RPM × headroom)
 *  - 429 theo phút: worker.rateLimit(retryDelay) rồi trả job về hàng đợi (KHÔNG tốn attempts)
 *  - 503 quá tải: GeminiService đã thử model dự phòng; nếu vẫn quá tải thì nghỉ ~45s rồi trả job về hàng đợi
 *    (tối đa GEMINI_OVERLOAD_MAX_REQUEUES lần, mỗi lần quay lại KHÔNG gọi Google nếu model còn đang nghỉ)
 *  - Hết hạn mức ngày (RPD): job báo lỗi ngay với thời gian reset – KHÔNG khoá hàng đợi tới nửa đêm,
 *    nên qua 00:00 giờ Pacific là chạy lại bình thường, không cần xoá Redis/Postgres.
 */
@Injectable()
export class GeminiWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GeminiWorker.name);
  private worker!: Worker<GeminiJobData>;

  constructor(
    private readonly cfg: GeminiConfig,
    private readonly gemini: GeminiService,
  ) {}

  onModuleInit() {
    this.worker = new Worker<GeminiJobData>(GEMINI_QUEUE, (job) => this.process(job), {
      connection: redisConnection(this.cfg.redisUrl),
      concurrency: this.cfg.concurrency,
      limiter: { max: this.cfg.effectiveRpm, duration: 60_000 },
    });
    this.worker.on('failed', (job, err) => this.logger.error(`Job ${job?.id} (${job?.name}) thất bại: ${err.message}`));
  }

  async onModuleDestroy() {
    await this.worker?.close();
  }

  private async process(job: Job<GeminiJobData>): Promise<unknown> {
    const { kind, prompt, file } = job.data;
    const task = GEMINI_TASKS[kind];

    try {
      return await this.gemini.callJson(prompt, task.schema, { kind, systemInstruction: task.systemInstruction, file });
    } catch (err) {
      if (err instanceof GeminiQuotaExhaustedError) throw new UnrecoverableError(err.message);
      if (err instanceof GeminiOverloadedError) return this.requeueOverloaded(job, err);
      if (err instanceof GeminiRateLimitError) {
        const wait = Math.min(err.retryAfterMs ?? 60_000, this.cfg.max429WaitMs);
        this.logger.warn(`429 từ Gemini – chờ ${wait}ms rồi thử lại job ${job.id}`);
        await this.worker.rateLimit(wait);
        throw Worker.RateLimitError();
      }
      if (err instanceof GeminiPermanentError) throw new UnrecoverableError(err.message);
      throw err;
    }
  }

  private async requeueOverloaded(job: Job<GeminiJobData>, err: GeminiOverloadedError): Promise<never> {
    const n = (job.data.overloads ?? 0) + 1;
    if (n > this.cfg.overloadMaxRequeues) {
      throw new UnrecoverableError(
        `Gemini quá tải kéo dài (đã thử lại ${n - 1} đợt, ~${Math.round((this.cfg.overloadWaitMs * (n - 1)) / 1000)}s). ` +
          'Vui lòng thử lại sau ít phút hoặc đặt GEMINI_FALLBACK_MODEL.',
      );
    }
    await job.updateData({ ...job.data, overloads: n });
    const jitterMs = Math.round(this.cfg.overloadWaitMs * 0.3);
    const wait = this.cfg.overloadWaitMs + (jitterMs > 0 ? randomInt(0, jitterMs + 1) : 0);
    this.logger.warn(`503 – job ${job.id} quay lại hàng đợi sau ${wait}ms (đợt ${n}/${this.cfg.overloadMaxRequeues}): ${err.message}`);
    await this.worker.rateLimit(wait);
    throw Worker.RateLimitError();
  }
}