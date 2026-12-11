import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Redis } from 'ioredis';
import { GeminiConfig } from './gemini.config.js';
import { GeminiQuotaExhaustedError } from './gemini.errors.js';
import { GeminiMetricsStore } from './gemini-metrics.store.js';
import { formatWait, msUntilPtMidnight } from './gemini-time.util.js';

const FP_KEY = 'gemini:api-key-fp';
const SINCE_KEY = 'gemini:quota-since';

/**
 * Theo dõi hạn mức ngày (RPD) theo TỪNG MODEL. Không khoá cứng tới nửa đêm:
 *  - Mỗi lần gọi đều đếm lại từ Postgres theo ngày Pacific => qua 00:00 PT tự về 0, không cần xoá gì.
 *  - Chỉ đếm call mà Google thực sự xử lý (2xx/4xx, trừ 429); 5xx và timeout KHÔNG tính.
 *  - Đổi GEMINI_API_KEY (sang project khác) => tự phát hiện qua fingerprint trong Redis và đếm lại từ lúc đổi.
 */
@Injectable()
export class GeminiQuotaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GeminiQuotaService.name);
  private redis?: Redis;
  private since = 0;

  constructor(
    private readonly cfg: GeminiConfig,
    private readonly metrics: GeminiMetricsStore,
  ) {}

  /** Mốc (ms) bắt đầu đếm quota cho key hiện tại; 0 = đếm cả ngày. */
  get sinceMs(): number {
    return this.since;
  }

  async onModuleInit(): Promise<void> {
    const fp = createHash('sha256').update(this.cfg.apiKey).digest('hex').slice(0, 16);
    try {
      this.redis = new Redis(this.cfg.redisUrl, { maxRetriesPerRequest: 2 });
      this.redis.on('error', (e) => this.logger.warn(`Redis (quota): ${e.message}`));
      const [prevFp, prevSince] = await this.redis.mget(FP_KEY, SINCE_KEY);
      if (prevFp && prevFp !== fp) {
        this.since = Date.now();
        await this.redis.mset(FP_KEY, fp, SINCE_KEY, String(this.since));
        this.logger.log('Phát hiện đổi GEMINI_API_KEY – bộ đếm hạn mức ngày được tính lại từ bây giờ');
      } else {
        if (!prevFp) await this.redis.set(FP_KEY, fp);
        this.since = Number(prevSince) || 0;
      }
    } catch (err) {
      this.logger.warn(`Không đọc được fingerprint API key từ Redis: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis?.quit().catch(() => undefined);
  }

  limitFor(model: string): number | null {
    if (model === this.cfg.model) return this.cfg.rpd;
    if (model === this.cfg.fallbackModel) return this.cfg.fallbackRpd;
    return null;
  }

  used(model: string): Promise<number> {
    return this.metrics.countQuotaUsed(model, this.since);
  }

  async isExhausted(model: string): Promise<boolean> {
    const limit = this.limitFor(model);
    if (!limit) return false;
    return (await this.used(model)) >= limit;
  }

  async exhaustedError(model: string): Promise<GeminiQuotaExhaustedError> {
    const limit = this.limitFor(model);
    const used = await this.used(model);
    const resetIn = msUntilPtMidnight(Date.now()) + 1_000;
    return new GeminiQuotaExhaustedError(
      `Đã dùng hết hạn mức ngày của model ${model} (${used}/${limit ?? '?'} request). ` +
        `Hạn mức tự reset sau ${formatWait(resetIn)} (00:00 giờ Pacific). ` +
        'Có thể đặt GEMINI_FALLBACK_MODEL, đổi project/bậc trả phí hoặc thử lại sau.',
      resetIn,
    );
  }

  /** Fail-fast ở cửa vào: nếu mọi model đã hết hạn mức thì báo ngay, không xếp job vào hàng đợi. */
  async assertAnyAvailable(): Promise<void> {
    for (const model of this.cfg.models) {
      if (!(await this.isExhausted(model))) return;
    }
    throw await this.exhaustedError(this.cfg.model);
  }
}