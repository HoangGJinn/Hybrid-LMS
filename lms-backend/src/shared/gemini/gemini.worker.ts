import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { GeminiConfig } from './gemini.config.js';
import { GeminiPermanentError, GeminiRateLimitError } from './gemini.errors.js';
import { GeminiService } from './gemini.service.js';
import { GEMINI_TASKS } from './gemini.tasks.js';
import { GEMINI_QUEUE, type GeminiJobData } from './gemini-queue.service.js';
import { GeminiMetricsStore } from './gemini-metrics.store.js';
import { redisConnection } from './gemini-redis.util.js';
import { msUntilPtMidnight } from './gemini-time.util.js';

/**
 * Worker xử lý mọi lần gọi Gemini:
 *  - limiter theo RPM thật của project (GEMINI_RPM × headroom)
 *  - gặp 429: worker.rateLimit(retryDelay) rồi trả job về hàng đợi (KHÔNG tốn số lần attempts)
 *  - chạm RPD: tạm dừng tới khi reset (nửa đêm giờ Pacific)
 */
@Injectable()
export class GeminiWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GeminiWorker.name);
  private worker!: Worker<GeminiJobData>;

  constructor(
    private readonly cfg: GeminiConfig,
    private readonly gemini: GeminiService,
    private readonly metrics: GeminiMetricsStore,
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

    if (this.cfg.rpd) {
      const used = await this.metrics.todayRequests();
      if (used >= Math.floor(this.cfg.rpd * this.cfg.headroom)) {
        const wait = msUntilPtMidnight(Date.now()) + 1_000;
        this.logger.warn(`Gần chạm RPD (${used}/${this.cfg.rpd}); tạm dừng ${Math.round(wait / 60000)} phút`);
        await this.worker.rateLimit(wait);
        throw Worker.RateLimitError();
      }
    }

    try {
      return await this.gemini.callJson(prompt, task.schema, { kind, systemInstruction: task.systemInstruction, file });
    } catch (err) {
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
}
