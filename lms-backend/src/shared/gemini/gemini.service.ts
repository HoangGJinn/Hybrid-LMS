import { Injectable, Logger } from '@nestjs/common';
import type { z } from 'zod';
import { GeminiConfig } from './gemini.config.js';
import {
  GeminiInvalidResponseError, GeminiPermanentError, GeminiRateLimitError, GeminiTransientError,
} from './gemini.errors.js';
import { GeminiMetricsStore } from './gemini-metrics.store.js';
import { toGeminiSchema } from './gemini-schema.util.js';
import type { GeminiUsage } from './gemini.types.js';

export interface CallJsonOptions {
  /** Nhãn để thống kê theo giai đoạn (question | roadmap | feedback ...). */
  kind?: string;
  systemInstruction?: string;
  temperature?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mọi giai đoạn dùng Gemini đều gọi qua lớp này (thường qua hàng đợi BullMQ). */
@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);

  constructor(
    private readonly cfg: GeminiConfig,
    private readonly metrics: GeminiMetricsStore,
  ) {}

  /**
   * Gọi Gemini với responseMimeType=application/json + responseSchema (sinh từ Zod),
   * rồi validate lại bằng chính Zod schema đó. Retry có backoff cho lỗi tạm thời / JSON sai.
   * 429 ném GeminiRateLimitError để hàng đợi chờ rồi thử lại.
   */
  async callJson<T>(prompt: string, schema: z.ZodType<T>, opts: CallJsonOptions = {}): Promise<T> {
    const responseSchema = toGeminiSchema(schema);
    const kind = opts.kind ?? 'adhoc';
    let hint = '';
    for (let attempt = 0; ; attempt++) {
      try {
        const text = await this.request(prompt + hint, responseSchema, kind, opts);
        return await this.parseAndValidate(text, schema, kind);
      } catch (err) {
        const retryable = err instanceof GeminiTransientError;
        if (!retryable || attempt >= this.cfg.maxRetries) throw err;
        if (err instanceof GeminiInvalidResponseError) {
          hint = `\n\nPhản hồi trước không hợp lệ (${err.message}). Hãy trả về JSON đúng schema.`;
        }
        const delay = this.backoffMs(attempt);
        this.logger.warn(`Retry ${attempt + 1}/${this.cfg.maxRetries} sau ${delay}ms: ${(err as Error).message}`);
        await sleep(delay);
      }
    }
  }

  /** Exponential backoff + full jitter. */
  private backoffMs(attempt: number): number {
    const cap = Math.min(this.cfg.backoffMaxMs, this.cfg.backoffBaseMs * 2 ** attempt);
    return Math.round(cap / 2 + Math.random() * (cap / 2));
  }

  private async parseAndValidate<T>(text: string, schema: z.ZodType<T>, kind: string): Promise<T> {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      await this.metrics.recordInvalid(kind);
      throw new GeminiInvalidResponseError('JSON không parse được');
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      await this.metrics.recordInvalid(kind);
      const msg = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new GeminiInvalidResponseError(`sai schema – ${msg}`);
    }
    return parsed.data;
  }

  private async request(
    prompt: string,
    responseSchema: Record<string, unknown>,
    kind: string,
    opts: CallJsonOptions,
  ): Promise<string> {
    const url = `${this.cfg.baseUrl}/models/${encodeURIComponent(this.cfg.model)}:generateContent`;
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      ...(opts.systemInstruction && { systemInstruction: { parts: [{ text: opts.systemInstruction }] } }),
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        temperature: opts.temperature ?? 0.4,
      },
    };
    const started = Date.now();
    const usage: GeminiUsage = { promptTokens: 0, outputTokens: 0, thoughtsTokens: 0, totalTokens: 0 };
    let status = 0;
    let error: string | undefined;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.cfg.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
      status = res.status;
      const data = (await res.json().catch(() => ({}))) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      const um = data?.usageMetadata;
      if (um) {
        usage.promptTokens = um.promptTokenCount ?? 0;
        usage.outputTokens = um.candidatesTokenCount ?? 0;
        usage.thoughtsTokens = um.thoughtsTokenCount ?? 0;
        usage.totalTokens = um.totalTokenCount ?? usage.promptTokens + usage.outputTokens + usage.thoughtsTokens;
      }
      if (!res.ok) {
        error = data?.error?.message ?? `HTTP ${status}`;
        throw this.mapHttpError(status, error!, data, res.headers.get('retry-after'));
      }
      const block = data?.promptFeedback?.blockReason;
      if (block) {
        error = `blocked:${block}`;
        throw new GeminiPermanentError(`Prompt bị chặn (${block})`, status);
      }
      const cand = data?.candidates?.[0];
      const text: string | undefined = cand?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('');
      if (!text) {
        error = `empty:${cand?.finishReason ?? 'unknown'}`;
        if (cand?.finishReason === 'SAFETY' || cand?.finishReason === 'PROHIBITED_CONTENT') {
          throw new GeminiPermanentError(`Phản hồi bị chặn (${cand.finishReason})`, status);
        }
        throw new GeminiTransientError(`Phản hồi rỗng (${cand?.finishReason ?? 'unknown'})`, status);
      }
      return text;
    } catch (err) {
      if (!error) error = (err as Error).message;
      if (err instanceof GeminiRateLimitError || err instanceof GeminiPermanentError || err instanceof GeminiTransientError) {
        throw err;
      }
      const name = (err as Error).name;
      throw new GeminiTransientError(name === 'TimeoutError' || name === 'AbortError' ? `Timeout sau ${this.cfg.timeoutMs}ms` : `Lỗi mạng: ${(err as Error).message}`);
    } finally {
      const latencyMs = Date.now() - started;
      this.logger.log(
        `kind=${kind} model=${this.cfg.model} status=${status} latency=${latencyMs}ms ` +
          `tokens(prompt=${usage.promptTokens} out=${usage.outputTokens} thoughts=${usage.thoughtsTokens} total=${usage.totalTokens})` +
          (error ? ` error="${error.slice(0, 120)}"` : ''),
      );
      await this.metrics.record({
        ts: Date.now(), kind, model: this.cfg.model, status, latencyMs, ok: !error, error, ...usage,
      });
    }
  }

  private mapHttpError(status: number, message: string, data: any, retryAfterHeader: string | null): Error { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (status === 429) return new GeminiRateLimitError(message, this.parseRetryDelay(data, retryAfterHeader));
    if (status === 408 || status >= 500) return new GeminiTransientError(message, status);
    return new GeminiPermanentError(message, status);
  }

  /** Đọc thời gian chờ từ RetryInfo ("34s") hoặc header Retry-After. */
  private parseRetryDelay(data: any, header: string | null): number | null { // eslint-disable-line @typescript-eslint/no-explicit-any
    const info = (data?.error?.details ?? []).find((d: { '@type'?: string }) => d['@type']?.includes('RetryInfo'));
    const m = /^([\d.]+)s$/.exec(info?.retryDelay ?? '');
    if (m) return Math.ceil(Number(m[1]) * 1000);
    const h = Number(header);
    return Number.isFinite(h) && h > 0 ? h * 1000 : null;
  }
}
