import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, QueueEvents } from 'bullmq';
import { GeminiConfig } from './gemini.config.js';
import { GeminiDataPolicyError } from './gemini.errors.js';
import { GEMINI_TASKS, type GeminiKind } from './gemini.tasks.js';
import { GeminiQuotaService } from './gemini-quota.service.js';
import { redisConnection } from './gemini-redis.util.js';
import type { GeneratedFeedback } from './schemas/feedback.schema.js';
import type { GeminiFileRef } from './gemini.types.js';
import type { GeneratedPdfQuestions } from './schemas/pdf-question.schema.js';
import type { GeneratedQuestions } from './schemas/question.schema.js';
import type { GeneratedRoadmap } from './schemas/roadmap.schema.js';

export const GEMINI_QUEUE = 'gemini-calls';

export interface GeminiJobData {
  kind: GeminiKind;
  prompt: string;
  synthetic: boolean;
  file?: GeminiFileRef;
  overloads?: number;
}

export interface GeminiResultMap {
  question: GeneratedQuestions;
  pdf_question: GeneratedPdfQuestions;
  roadmap: GeneratedRoadmap;
  feedback: GeneratedFeedback;
}

/** Enqueues Gemini calls via BullMQ and awaits the validated response. */
@Injectable()
export class GeminiQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GeminiQueueService.name);
  private queue!: Queue<GeminiJobData>;
  private events!: QueueEvents;

  constructor(
    private readonly cfg: GeminiConfig,
    private readonly quota: GeminiQuotaService,
  ) {}

  async onModuleInit() {
    const connection = redisConnection(this.cfg.redisUrl);
    this.queue = new Queue<GeminiJobData>(GEMINI_QUEUE, {
      connection,
      defaultJobOptions: {
        // Keep BullMQ attempts at 1; GeminiService and the worker handle retries/requeues.
        attempts: 1,
        removeOnComplete: { age: 3600, count: 500 },
        removeOnFail: { age: 24 * 3600, count: 500 },
      },
    });
    this.events = new QueueEvents(GEMINI_QUEUE, { connection });
    await this.events.waitUntilReady();
    this.logger.log(`Hàng đợi ${GEMINI_QUEUE} sẵn sàng (RPM hiệu dụng=${this.cfg.effectiveRpm}/${this.cfg.rpm})`);
  }

  async onModuleDestroy() {
    await this.events?.close();
    await this.queue?.close();
  }

  async run<K extends GeminiKind>(
    kind: K,
    prompt: string,
    opts: { synthetic?: boolean; file?: GeminiFileRef } = {},
  ): Promise<GeminiResultMap[K]> {
    const synthetic = opts.synthetic ?? false;
    if (!synthetic && this.cfg.tier === 'free' && !this.cfg.allowRealContent) {
      throw new GeminiDataPolicyError();
    }
    if (!GEMINI_TASKS[kind]) throw new Error(`Kind không hợp lệ: ${kind}`);
    // Fail fast when daily quota is exhausted instead of queueing.
    await this.quota.assertAnyAvailable();
    const job = await this.queue.add(kind, { kind, prompt, synthetic, file: opts.file });
    try {
      return (await job.waitUntilFinished(this.events, this.cfg.jobWaitMs)) as GeminiResultMap[K];
    } catch (err) {
      // Remove timed-out waiting jobs so they do not burn quota later.
      const state = await job.getState().catch(() => 'unknown');
      if (state === 'waiting' || state === 'delayed' || state === 'prioritized') {
        await job.remove().catch(() => undefined);
      }
      throw err;
    }
  }

  async counts() {
    const c = await this.queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
    return {
      waiting: c.waiting ?? 0, active: c.active ?? 0, delayed: c.delayed ?? 0,
      failed: c.failed ?? 0, completed: c.completed ?? 0,
    };
  }
}