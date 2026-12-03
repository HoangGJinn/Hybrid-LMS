import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const num = (v: string | undefined, fallback: number): number => {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Giá trị số không hợp lệ: ${v}`);
  return n;
};

/**
 * Toàn bộ cấu hình Gemini lấy từ biến môi trường – KHÔNG viết cứng key/model/hạn mức.
 * Hạn mức (RPM/TPM/RPD) phải lấy từ trang Rate limits của project trong Google AI Studio.
 */
@Injectable()
export class GeminiConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly backoffBaseMs: number;
  readonly backoffMaxMs: number;
  /** Hạn mức thật của project (AI Studio). */
  readonly rpm: number;
  readonly tpm: number | null;
  readonly rpd: number | null;
  /** Hệ số an toàn (0-1) để không chạm sát hạn mức. */
  readonly headroom: number;
  readonly effectiveRpm: number;
  readonly concurrency: number;
  readonly max429WaitMs: number;
  readonly jobWaitMs: number;
  readonly tier: 'free' | 'paid';
  readonly allowRealContent: boolean;
  readonly redisUrl: string;
  /** Model dự phòng khi model chính quá tải (503) hoặc hết hạn mức ngày. Mỗi model có quota/hàng tải riêng. */
  readonly fallbackModel: string | null;
  /** RPD của model dự phòng (mặc định = RPD của model chính). */
  readonly fallbackRpd: number | null;
  /** Khi 503: tạm nghỉ model đó và đưa job về hàng đợi sau khoảng này. */
  readonly overloadWaitMs: number;
  /** Số lần tối đa job được đưa về hàng đợi vì 503 trước khi báo lỗi. */
  readonly overloadMaxRequeues: number;

  constructor(cfg: ConfigService) {
    const need = (key: string): string => {
      const v = cfg.get<string>(key);
      if (!v) throw new Error(`Thiếu biến môi trường ${key} (xem .env.example)`);
      return v;
    };
    this.apiKey = need('GEMINI_API_KEY');
    this.model = need('GEMINI_MODEL');
    const rpm = num(need('GEMINI_RPM'), 0);
    if (rpm < 1) throw new Error('GEMINI_RPM phải >= 1 (lấy từ AI Studio > Rate limits)');
    this.rpm = rpm;
    this.baseUrl = cfg.get<string>('GEMINI_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta';
    this.timeoutMs = num(cfg.get('GEMINI_TIMEOUT_MS'), 30_000);
    this.maxRetries = num(cfg.get('GEMINI_MAX_RETRIES'), 3);
    this.backoffBaseMs = num(cfg.get('GEMINI_BACKOFF_BASE_MS'), 1_000);
    this.backoffMaxMs = num(cfg.get('GEMINI_BACKOFF_MAX_MS'), 20_000);
    const tpm = num(cfg.get('GEMINI_TPM'), 0);
    const rpd = num(cfg.get('GEMINI_RPD'), 0);
    this.tpm = tpm > 0 ? tpm : null;
    this.rpd = rpd > 0 ? rpd : null;
    this.headroom = Math.min(1, Math.max(0.1, num(cfg.get('GEMINI_RATE_HEADROOM'), 0.9)));
    this.effectiveRpm = Math.max(1, Math.floor(this.rpm * this.headroom));
    this.concurrency = Math.max(1, num(cfg.get('GEMINI_QUEUE_CONCURRENCY'), 2));
    this.max429WaitMs = num(cfg.get('GEMINI_MAX_429_WAIT_MS'), 10 * 60_000);
    this.jobWaitMs = num(cfg.get('GEMINI_JOB_WAIT_MS'), 8 * 60_000);
    this.tier = cfg.get<string>('GEMINI_TIER') === 'paid' ? 'paid' : 'free';
    this.allowRealContent = String(cfg.get('GEMINI_ALLOW_REAL_CONTENT')) === 'true';
    this.redisUrl = cfg.get<string>('REDIS_URL') || 'redis://localhost:6379';
    const fb = (cfg.get<string>('GEMINI_FALLBACK_MODEL') ?? '').trim();
    this.fallbackModel = fb && fb !== this.model ? fb : null;
    this.fallbackRpd = num(cfg.get('GEMINI_FALLBACK_RPD'), 0) || this.rpd;
    this.overloadWaitMs = Math.max(5_000, num(cfg.get('GEMINI_OVERLOAD_WAIT_MS'), 45_000));
    this.overloadMaxRequeues = num(cfg.get('GEMINI_OVERLOAD_MAX_REQUEUES'), 4);
  }

  /** Thứ tự ưu tiên: model chính rồi model dự phòng (nếu có). */
  get models(): string[] {
    return this.fallbackModel ? [this.model, this.fallbackModel] : [this.model];
  }
}