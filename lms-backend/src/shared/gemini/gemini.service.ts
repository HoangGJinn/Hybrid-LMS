import { randomInt } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import type { z } from 'zod';
import { GeminiConfig } from './gemini.config.js';
import {
  GeminiInvalidResponseError, GeminiOverloadedError, GeminiPermanentError, GeminiQuotaExhaustedError,
  GeminiRateLimitError, GeminiTransientError,
} from './gemini.errors.js';
import { GeminiMetricsStore } from './gemini-metrics.store.js';
import type { GeminiQuotaService } from './gemini-quota.service.js';
import { formatWait, msUntilPtMidnight } from './gemini-time.util.js';
import { toGeminiSchema } from './gemini-schema.util.js';
import type { GeminiFileRef, GeminiUsage } from './gemini.types.js';

export interface CallJsonOptions {
  kind?: string;
  systemInstruction?: string;
  temperature?: number;
  file?: GeminiFileRef;
}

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

const isKnownGeminiError = (err: unknown): boolean =>
  err instanceof GeminiRateLimitError ||
  err instanceof GeminiPermanentError ||
  err instanceof GeminiTransientError ||
  err instanceof GeminiOverloadedError ||
  err instanceof GeminiQuotaExhaustedError;

interface GeminiRawUsage {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

interface GeminiApiPayload {
  error?: { message?: string; details?: unknown[] };
  usageMetadata?: GeminiRawUsage;
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

const buildGenerateBody = (
  prompt: string,
  responseSchema: Record<string, unknown>,
  opts: CallJsonOptions,
): Record<string, unknown> => ({
  contents: [
    {
      role: 'user',
      parts: [
        ...(opts.file
          ? [{ fileData: { mimeType: opts.file.mimeType, fileUri: opts.file.uri } }]
          : []),
        { text: prompt },
      ],
    },
  ],
  ...(opts.systemInstruction && {
    systemInstruction: { parts: [{ text: opts.systemInstruction }] },
  }),
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema,
    temperature: opts.temperature ?? 0.4,
  },
});

const applyUsageMetadata = (usage: GeminiUsage, raw?: GeminiRawUsage): void => {
  if (!raw) return;
  usage.promptTokens = raw.promptTokenCount ?? 0;
  usage.outputTokens = raw.candidatesTokenCount ?? 0;
  usage.thoughtsTokens = raw.thoughtsTokenCount ?? 0;
  usage.totalTokens =
    raw.totalTokenCount ??
    usage.promptTokens + usage.outputTokens + usage.thoughtsTokens;
};

const extractCandidateText = (
  data: GeminiApiPayload,
  status: number,
): { text: string } | { error: string; exception: Error } => {
  const block = data.promptFeedback?.blockReason;
  if (block) {
    return {
      error: `blocked:${block}`,
      exception: new GeminiPermanentError(`Prompt bị chặn (${block})`, status),
    };
  }
  const cand = data.candidates?.[0];
  const text = cand?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (text) return { text };
  const reason = cand?.finishReason ?? 'unknown';
  const isBlocked = reason === 'SAFETY' || reason === 'PROHIBITED_CONTENT';
  return {
    error: `empty:${reason}`,
    exception: isBlocked
      ? new GeminiPermanentError(`Phản hồi bị chặn (${reason})`, status)
      : new GeminiTransientError(`Phản hồi rỗng (${reason})`, status),
  };
};

const wrapNetworkError = (err: unknown, timeoutMs: number): Error => {
  if (isKnownGeminiError(err)) return err as Error;
  const e = err as Error;
  if (e.name === 'TimeoutError' || e.name === 'AbortError') {
    return new GeminiTransientError(`Timeout sau ${timeoutMs}ms`);
  }
  return new GeminiTransientError(`Lỗi mạng: ${e.message}`);
};

/** Core Gemini HTTP client used by the BullMQ worker. */
@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);

  private readonly cooldown = new Map<string, number>();
  private readonly exhaustedUntil = new Map<string, number>();

  constructor(
    private readonly cfg: GeminiConfig,
    private readonly metrics: GeminiMetricsStore,
    @Optional() private readonly quota?: GeminiQuotaService,
  ) {}

  private get overloadMs(): number {
    return Math.max(5_000, this.cfg.overloadWaitMs ?? 45_000);
  }

  private get models(): string[] {
    return this.cfg.models ?? [this.cfg.model];
  }

  /**
   * Picks an available model not in 503 cooldown or daily quota exhaustion.
   */
  private async pickModel(): Promise<string> {
    const now = Date.now();
    let overloaded = false;
    let exhausted: GeminiQuotaExhaustedError | undefined;
    for (const model of this.models) {
      const until = this.exhaustedUntil.get(model) ?? 0;
      if (until > now) {
        exhausted ??= new GeminiQuotaExhaustedError(
          `Model ${model} đã hết hạn mức ngày. Tự reset sau ${formatWait(until - now)} (00:00 giờ Pacific).`,
          until - now,
        );
        continue;
      }
      if (this.quota && (await this.quota.isExhausted(model))) {
        exhausted ??= await this.quota.exhaustedError(model);
        continue;
      }
      if ((this.cooldown.get(model) ?? 0) > now) {
        overloaded = true;
        continue;
      }
      return model;
    }
    if (overloaded) throw new GeminiOverloadedError('Model Gemini đang quá tải (503), sẽ thử lại sau');
    throw exhausted ?? new GeminiQuotaExhaustedError('Không còn model Gemini khả dụng', msUntilPtMidnight(now));
  }

  /**
   * Calls Gemini with JSON responseSchema from Zod, validates the result, and retries transient errors.
   */
  async callJson<T>(prompt: string, schema: z.ZodType<T>, opts: CallJsonOptions = {}): Promise<T> {
    const responseSchema = toGeminiSchema(schema);
    const kind = opts.kind ?? 'adhoc';
    let hint = '';
    let attempt = 0;
    while (true) {
      const model = await this.pickModel();
      try {
        const text = await this.request(model, prompt + hint, responseSchema, kind, opts);
        return await this.parseAndValidate(text, schema, kind);
      } catch (err) {
        if (this.recordModelUnavailable(model, err)) continue;
        if (!(err instanceof GeminiTransientError) || attempt >= this.cfg.maxRetries) throw err;
        if (err instanceof GeminiInvalidResponseError) {
          hint = `\n\nPhản hồi trước không hợp lệ (${err.message}). Hãy trả về JSON đúng schema.`;
        }
        const delay = this.backoffMs(attempt);
        attempt += 1;
        this.logger.warn(`Retry ${attempt}/${this.cfg.maxRetries} sau ${delay}ms: ${(err as Error).message}`);
        await sleep(delay);
      }
    }
  }

  /**
   * On 503 or RPD exhaustion, cool down the model and try the fallback before requeuing.
   */
  private recordModelUnavailable(model: string, err: unknown): boolean {
    if (err instanceof GeminiOverloadedError) {
      this.cooldown.set(model, Date.now() + this.overloadMs);
      this.logger.warn(`Model ${model} quá tải (503) - nghỉ ${Math.round(this.overloadMs / 1000)}s`);
      return true;
    }
    if (err instanceof GeminiQuotaExhaustedError) {
      this.exhaustedUntil.set(model, Date.now() + Math.max(err.resetInMs, 60_000));
      this.logger.warn(`Model ${model} hết hạn mức ngày: ${err.message}`);
      return true;
    }
    return false;
  }

  /**
   * Uploads a file via Gemini Files API (resumable) and polls until ACTIVE.
   * Returns only the file reference so binary payloads stay out of Redis.
   */
  async uploadFile(data: Buffer, mimeType: string, displayName: string): Promise<GeminiFileRef> {
    const base = new URL(this.cfg.baseUrl);
    const startUrl = `${base.origin}/upload${base.pathname.replace(/\/$/, '')}/files`;
    const signal = AbortSignal.timeout(Math.max(this.cfg.timeoutMs, FILE_CALL_MIN_TIMEOUT_MS));
    const authHeader = { 'x-goog-api-key': this.cfg.apiKey };
    try {
      const uploadUrl = await this.startFileUpload(startUrl, authHeader, data.length, mimeType, displayName, signal);
      const initialMeta = await this.finalizeFileUpload(uploadUrl, data, signal);
      const activeMeta = await this.waitForActiveFile(initialMeta, authHeader, signal);
      return { uri: activeMeta.uri!, mimeType: activeMeta.mimeType ?? mimeType };
    } catch (err) {
      if (isKnownGeminiError(err)) throw err;
      throw new GeminiTransientError(`Upload file lên Gemini thất bại: ${(err as Error).message}`);
    }
  }

  private async startFileUpload(
    startUrl: string,
    authHeader: Record<string, string>,
    byteLength: number,
    mimeType: string,
    displayName: string,
    signal: AbortSignal,
  ): Promise<string> {
    const start = await fetch(startUrl, {
      method: 'POST',
      headers: {
        ...authHeader,
        'content-type': 'application/json',
        'x-goog-upload-protocol': 'resumable',
        'x-goog-upload-command': 'start',
        'x-goog-upload-header-content-length': String(byteLength),
        'x-goog-upload-header-content-type': mimeType,
      },
      body: JSON.stringify({ file: { display_name: displayName.slice(0, 120) } }),
      signal,
    });
    if (!start.ok) throw await this.uploadError(start);
    const uploadUrl = start.headers.get('x-goog-upload-url');
    if (!uploadUrl) throw new GeminiTransientError('Files API không trả về upload URL');
    return uploadUrl;
  }

  private async finalizeFileUpload(
    uploadUrl: string,
    data: Buffer,
    signal: AbortSignal,
  ): Promise<GeminiFileMeta> {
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
    return uploaded.file;
  }

  private async waitForActiveFile(
    initialMeta: GeminiFileMeta,
    authHeader: Record<string, string>,
    signal: AbortSignal,
  ): Promise<GeminiFileMeta> {
    let meta = initialMeta;
    for (let i = 0; meta.state === 'PROCESSING' && i < FILE_POLL_ATTEMPTS; i++) {
      await sleep(FILE_POLL_INTERVAL_MS);
      const res = await fetch(`${this.cfg.baseUrl}/${meta.name}`, { headers: authHeader, signal });
      if (!res.ok) throw await this.uploadError(res);
      meta = (await res.json()) as GeminiFileMeta;
    }
    if (meta.state === 'PROCESSING') throw new GeminiTransientError('Gemini xử lý file quá lâu');
    if (meta.state === 'FAILED') throw new GeminiPermanentError('Gemini không đọc được file này');
    return meta;
  }

  private async uploadError(res: Response): Promise<Error> {
    const data: GeminiApiPayload = await res.json().catch(() => ({}));
    return this.mapHttpError(
      res.status,
      data.error?.message ?? `HTTP ${res.status}`,
      data,
      res.headers.get('retry-after'),
    );
  }

  /** Exponential backoff + full jitter. */
  private backoffMs(attempt: number): number {
    const cap = Math.min(this.cfg.backoffMaxMs, this.cfg.backoffBaseMs * 2 ** attempt);
    const half = Math.floor(cap / 2);
    const span = Math.max(0, Math.round(cap - half));
    return half + (span > 0 ? randomInt(0, span + 1) : 0);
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
      throw new GeminiInvalidResponseError(`sai schema - ${msg}`);
    }
    return parsed.data;
  }

  private async request(
    model: string,
    prompt: string,
    responseSchema: Record<string, unknown>,
    kind: string,
    opts: CallJsonOptions,
  ): Promise<string> {
    const url = `${this.cfg.baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
    const body = buildGenerateBody(prompt, responseSchema, opts);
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
      const data: GeminiApiPayload = await res.json().catch(() => ({}));
      applyUsageMetadata(usage, data.usageMetadata);
      if (!res.ok) {
        const message = data.error?.message ?? `HTTP ${status}`;
        error = message;
        throw this.mapHttpError(status, message, data, res.headers.get('retry-after'), model);
      }
      const extracted = extractCandidateText(data, status);
      if ('exception' in extracted) {
        error = extracted.error;
        throw extracted.exception;
      }
      return extracted.text;
    } catch (err) {
      error ??= (err as Error).message;
      throw wrapNetworkError(err, timeoutMs);
    } finally {
      const latencyMs = Date.now() - started;
      const errorSuffix = error ? ` error="${error.slice(0, 120)}"` : '';
      this.logger.log(
        `kind=${kind} model=${model} status=${status} latency=${latencyMs}ms ` +
          `tokens(prompt=${usage.promptTokens} out=${usage.outputTokens} thoughts=${usage.thoughtsTokens} total=${usage.totalTokens})` +
          errorSuffix,
      );
      await this.metrics.record({
        ts: Date.now(), kind, model, status, latencyMs, ok: !error, error, ...usage,
      });
    }
  }

  private mapHttpError(
    status: number, message: string, data: any, retryAfterHeader: string | null, model?: string, // eslint-disable-line @typescript-eslint/no-explicit-any
  ): Error {
    if (status === 429) {
      if (this.isDailyQuota(data, message)) {
        return new GeminiQuotaExhaustedError(message, msUntilPtMidnight(Date.now()) + 1_000);
      }
      return new GeminiRateLimitError(message, this.parseRetryDelay(data, retryAfterHeader));
    }
    // Treat 503 on generateContent as model overload; treat upload 503 as transient.
    if (status === 503 && model) return new GeminiOverloadedError(message, model);
    if (status === 408 || status >= 500) return new GeminiTransientError(message, status);
    return new GeminiPermanentError(message, status);
  }

  /** Distinguishes daily RPD 429 (PerDay) from per-minute rate limits. */
  private isDailyQuota(data: any, message: string): boolean { // eslint-disable-line @typescript-eslint/no-explicit-any
    const details: any[] = data?.error?.details ?? []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const violations = details.flatMap((d) => d?.violations ?? []);
    if (violations.some((v) => /PerDay/i.test(`${v?.quotaId ?? ''} ${v?.quotaMetric ?? ''}`))) return true;
    return /per\s*day|perday/i.test(message);
  }

  private parseRetryDelay(data: any, header: string | null): number | null { // eslint-disable-line @typescript-eslint/no-explicit-any
    const info = (data?.error?.details ?? []).find((d: { '@type'?: string }) => d['@type']?.includes('RetryInfo'));
    const m = /^([\d.]+)s$/.exec(info?.retryDelay ?? '');
    if (m) return Math.ceil(Number(m[1]) * 1000);
    const h = Number(header);
    return Number.isFinite(h) && h > 0 ? h * 1000 : null;
  }
}