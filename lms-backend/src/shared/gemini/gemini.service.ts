import { Injectable, Logger } from '@nestjs/common';
import type { z } from 'zod';
import { GeminiConfig } from './gemini.config.js';
import {
  GeminiInvalidResponseError, GeminiPermanentError, GeminiRateLimitError, GeminiTransientError,
} from './gemini.errors.js';
import { GeminiMetricsStore } from './gemini-metrics.store.js';
import { toGeminiSchema } from './gemini-schema.util.js';
import type { GeminiFileRef, GeminiUsage } from './gemini.types.js';

export interface CallJsonOptions {
  /** Nhãn để thống kê theo giai đoạn (question | roadmap | feedback ...). */
  kind?: string;
  systemInstruction?: string;
  temperature?: number;
  /** File (PDF...) đã upload qua Files API, được đặt trước prompt trong cùng một lượt. */
  file?: GeminiFileRef;
}

/** Gửi cả file PDF lớn nên cần timeout dài hơn cuộc gọi chỉ có text. */
const FILE_CALL_MIN_TIMEOUT_MS = 120_000;
const FILE_POLL_ATTEMPTS = 10;
const FILE_POLL_INTERVAL_MS = 2_000;

interface GeminiFileMeta {
  name: string;
  uri?: string;
  mimeType?: string;
  state?: 'PROCESSING' | 'ACTIVE' | 'FAILED';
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

  /**
   * Đưa file lên Gemini Files API (resumable upload) rồi chờ file ACTIVE.
   * Chỉ trả về tham chiếu; nội dung file không đi qua Redis/BullMQ. File trên Gemini tự hết hạn,
   * nên mỗi lần sinh câu hỏi upload lại thay vì lưu uri lâu dài.
   */
  async uploadFile(data: Buffer, mimeType: string, displayName: string): Promise<GeminiFileRef> {
    const base = new URL(this.cfg.baseUrl);
    const startUrl = `${base.origin}/upload${base.pathname.replace(/\/$/, '')}/files`;
    const signal = AbortSignal.timeout(Math.max(this.cfg.timeoutMs, FILE_CALL_MIN_TIMEOUT_MS));
    const authHeader = { 'x-goog-api-key': this.cfg.apiKey };
    try {
      const start = await fetch(startUrl, {
        method: 'POST',
        headers: {
          ...authHeader,
          'content-type': 'application/json',
          'x-goog-upload-protocol': 'resumable',
          'x-goog-upload-command': 'start',
          'x-goog-upload-header-content-length': String(data.length),
          'x-goog-upload-header-content-type': mimeType,
        },
        body: JSON.stringify({ file: { display_name: displayName.slice(0, 120) } }),
        signal,
      });
      if (!start.ok) throw await this.uploadError(start);
      const uploadUrl = start.headers.get('x-goog-upload-url');
      if (!uploadUrl) throw new GeminiTransientError('Files API không trả về upload URL');

      const done = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize' },
        body: new Uint8Array(data),
        signal,
      });
      if (!done.ok) throw await this.uploadError(done);
      const uploaded = (await done.json().catch(() => ({}))) as { file?: GeminiFileMeta };
      if (!uploaded.file?.uri || !uploaded.file.name) {
        throw new GeminiTransientError('Files API trả về dữ liệu không hợp lệ');
      }
      let meta = uploaded.file;
      for (let i = 0; meta.state === 'PROCESSING' && i < FILE_POLL_ATTEMPTS; i++) {
        await sleep(FILE_POLL_INTERVAL_MS);
        const res = await fetch(`${this.cfg.baseUrl}/${meta.name}`, { headers: authHeader, signal });
        if (!res.ok) throw await this.uploadError(res);
        meta = (await res.json()) as GeminiFileMeta;
      }
      if (meta.state === 'PROCESSING') throw new GeminiTransientError('Gemini xử lý file quá lâu');
      if (meta.state === 'FAILED') throw new GeminiPermanentError('Gemini không đọc được file này');
      return { uri: meta.uri!, mimeType: meta.mimeType ?? mimeType };
    } catch (err) {
      if (err instanceof GeminiRateLimitError || err instanceof GeminiPermanentError || err instanceof GeminiTransientError) {
        throw err;
      }
      throw new GeminiTransientError(`Upload file lên Gemini thất bại: ${(err as Error).message}`);
    }
  }

  private async uploadError(res: Response): Promise<Error> {
    const data = (await res.json().catch(() => ({}))) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    return this.mapHttpError(res.status, data?.error?.message ?? `HTTP ${res.status}`, data, res.headers.get('retry-after'));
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
      contents: [
        {
          role: 'user',
          parts: [
            ...(opts.file ? [{ fileData: { mimeType: opts.file.mimeType, fileUri: opts.file.uri } }] : []),
            { text: prompt },
          ],
        },
      ],
      ...(opts.systemInstruction && { systemInstruction: { parts: [{ text: opts.systemInstruction }] } }),
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        temperature: opts.temperature ?? 0.4,
      },
    };
    const timeoutMs = opts.file ? Math.max(this.cfg.timeoutMs, FILE_CALL_MIN_TIMEOUT_MS) : this.cfg.timeoutMs;
    const started = Date.now();
    const usage: GeminiUsage = { promptTokens: 0, outputTokens: 0, thoughtsTokens: 0, totalTokens: 0 };
    let status = 0;
    let error: string | undefined;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.cfg.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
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
      throw new GeminiTransientError(name === 'TimeoutError' || name === 'AbortError' ? `Timeout sau ${timeoutMs}ms` : `Lỗi mạng: ${(err as Error).message}`);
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
