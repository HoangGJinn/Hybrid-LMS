import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GeminiCallLog } from './entities/gemini-call-log.entity.js';
import { GeminiConfig } from './gemini.config.js';
import { msUntilPtMidnight, ptDate, QUOTA_TZ } from './gemini-time.util.js';
import type { GeminiCallEvent, GeminiStatsDay, GeminiStatsResponse } from './gemini.types.js';

const n = (v: unknown) => Number(v ?? 0) || 0;

/** Lưu số liệu token/lưu lượng vào Postgres (bảng gemini_call_logs). Lỗi ghi metric không làm hỏng lệnh gọi. */
@Injectable()
export class GeminiMetricsStore {
  private readonly logger = new Logger(GeminiMetricsStore.name);

  constructor(
    @InjectRepository(GeminiCallLog) private readonly repo: Repository<GeminiCallLog>,
    private readonly cfg: GeminiConfig,
  ) {}

  async record(e: GeminiCallEvent): Promise<void> {
    try {
      await this.repo.insert({
        occurredAt: new Date(e.ts), quotaDate: ptDate(e.ts), eventType: 'call', kind: e.kind, model: e.model,
        status: e.status, ok: e.ok, latencyMs: Math.round(e.latencyMs), promptTokens: e.promptTokens,
        outputTokens: e.outputTokens, thoughtsTokens: e.thoughtsTokens, totalTokens: e.totalTokens,
        error: e.error ? e.error.slice(0, 500) : null,
      });
    } catch (err) {
      this.logger.warn(`Không ghi được metric: ${(err as Error).message}`);
    }
  }

  async recordInvalid(kind = 'adhoc'): Promise<void> {
    try {
      const now = Date.now();
      await this.repo.insert({
        occurredAt: new Date(now), quotaDate: ptDate(now), eventType: 'invalid', kind, model: this.cfg.model,
        status: 200, ok: false, latencyMs: 0, promptTokens: 0, outputTokens: 0, thoughtsTokens: 0, totalTokens: 0,
        error: 'invalid_json_or_schema',
      });
    } catch {
      /* bỏ qua */
    }
  }

  async todayRequests(): Promise<number> {
    try {
      return await this.repo.count({ where: { quotaDate: ptDate(Date.now()), eventType: 'call' } });
    } catch {
      return 0;
    }
  }

  /**
   * Số request tính vào hạn mức ngày (RPD) của một model: chỉ call Google đã xử lý (2xx/4xx, trừ 429).
   * 5xx (503 quá tải) và timeout/lỗi mạng KHÔNG tính. sinceMs > 0 = chỉ đếm từ lúc đổi API key.
   */
  async countQuotaUsed(model: string, sinceMs = 0): Promise<number> {
    try {
      const qb = this.repo
        .createQueryBuilder('l')
        .where('l.quotaDate = :d', { d: ptDate(Date.now()) })
        .andWhere("l.eventType = 'call'")
        .andWhere('l.model = :m', { m: model })
        .andWhere('l.status >= 200 AND l.status < 500 AND l.status <> 429');
      if (sinceMs > 0) qb.andWhere('l.occurredAt >= :s', { s: new Date(sinceMs) });
      return await qb.getCount();
    } catch {
      return 0;
    }
  }

  async getSnapshot(days = 7, quotaSinceMs = 0): Promise<Omit<GeminiStatsResponse, 'enabled' | 'queue'>> {
    const now = Date.now();
    const dates = [...new Set(Array.from({ length: days }, (_, i) => ptDate(now - i * 86_400_000)))];
    const oldest = dates[dates.length - 1];
    const today = dates[0];

    const [dayRows, kindRows, win, recentRows, quotaUsed] = await Promise.all([
      this.repo.query(
        `SELECT quota_date::text AS date,
           COUNT(*) FILTER (WHERE event_type='call') AS requests,
           COUNT(*) FILTER (WHERE event_type='call' AND ok) AS success,
           COUNT(*) FILTER (WHERE event_type='call' AND NOT ok) AS errors,
           COUNT(*) FILTER (WHERE event_type='call' AND status=429) AS rate_limited,
           COUNT(*) FILTER (WHERE event_type='invalid') AS invalid,
           COALESCE(SUM(prompt_tokens),0) AS prompt_tokens, COALESCE(SUM(output_tokens),0) AS output_tokens,
           COALESCE(SUM(thoughts_tokens),0) AS thoughts_tokens, COALESCE(SUM(total_tokens),0) AS total_tokens,
           COALESCE(AVG(latency_ms) FILTER (WHERE event_type='call'),0) AS avg_latency
         FROM gemini_call_logs WHERE quota_date >= $1 GROUP BY quota_date`,
        [oldest],
      ),
      this.repo.query(
        `SELECT kind, COUNT(*) AS requests, COALESCE(SUM(total_tokens),0) AS tokens
         FROM gemini_call_logs WHERE quota_date = $1 AND event_type='call' GROUP BY kind ORDER BY kind`,
        [today],
      ),
      this.repo.query(
        `SELECT COUNT(*) AS c, COALESCE(SUM(total_tokens),0) AS t FROM gemini_call_logs
         WHERE event_type='call' AND occurred_at > now() - interval '60 seconds'`,
      ),
      this.repo.find({ where: { eventType: 'call' }, order: { occurredAt: 'DESC' }, take: 200 }),
      this.countQuotaUsed(this.cfg.model, quotaSinceMs),
    ]);

    const byDate = new Map<string, Record<string, unknown>>(dayRows.map((r: Record<string, unknown>) => [r.date as string, r]));
    const daily: GeminiStatsDay[] = dates.map((date) => {
      const r = byDate.get(date) ?? {};
      return {
        date, requests: n(r.requests), success: n(r.success), errors: n(r.errors), rateLimited: n(r.rate_limited),
        invalid: n(r.invalid), promptTokens: n(r.prompt_tokens), outputTokens: n(r.output_tokens),
        thoughtsTokens: n(r.thoughts_tokens), totalTokens: n(r.total_tokens), avgLatencyMs: Math.round(n(r.avg_latency)),
      };
    });

    const recent: GeminiCallEvent[] = recentRows.map((r) => ({
      ts: r.occurredAt.getTime(), kind: r.kind, model: r.model, status: r.status, latencyMs: r.latencyMs, ok: r.ok,
      error: r.error ?? undefined, promptTokens: r.promptTokens, outputTokens: r.outputTokens,
      thoughtsTokens: r.thoughtsTokens, totalTokens: r.totalTokens,
    }));
    const lat = recent.filter((r) => r.latencyMs > 0).map((r) => r.latencyMs).sort((a, b) => a - b);
    const pct = (q: number) => (lat.length ? lat[Math.min(lat.length - 1, Math.floor(q * lat.length))] : 0);
    const t = daily[0];

    return {
      model: this.cfg.model,
      tier: this.cfg.tier,
      limits: { rpm: this.cfg.rpm, effectiveRpm: this.cfg.effectiveRpm, tpm: this.cfg.tpm, rpd: this.cfg.rpd },
      realtime: { rpmLast60s: n(win[0]?.c), tpmLast60s: n(win[0]?.t) },
      today: { ...t, rpdUsedPct: this.cfg.rpd ? Math.round((quotaUsed / this.cfg.rpd) * 1000) / 10 : null },
      daily,
      byKind: kindRows.map((k: Record<string, unknown>) => ({ kind: k.kind as string, requests: n(k.requests), tokens: n(k.tokens) })),
      latency: {
        avgMs: lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : 0,
        p50Ms: pct(0.5), p95Ms: pct(0.95), maxMs: lat.length ? lat[lat.length - 1] : 0, samples: lat.length,
      },
      recent: recent.slice(0, 20),
      quotaDayTimezone: `${QUOTA_TZ} (reset sau ${Math.round(msUntilPtMidnight(now) / 60000)} phút)`,
    };
  }
}