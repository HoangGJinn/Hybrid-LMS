/** HTTP 429 rate limit error; worker delays and requeues without consuming attempts. */
export class GeminiRateLimitError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number | null,
  ) {
    super(message);
    this.name = 'GeminiRateLimitError';
  }
}

/** HTTP 503 overload error; triggers model cooldown, fallback, or delayed requeue. */
export class GeminiOverloadedError extends Error {
  constructor(
    message: string,
    readonly model?: string,
  ) {
    super(message);
    this.name = 'GeminiOverloadedError';
  }
}

/** Daily RPD exhausted until midnight Pacific Time reset. */
export class GeminiQuotaExhaustedError extends Error {
  constructor(
    message: string,
    readonly resetInMs: number,
  ) {
    super(message);
    this.name = 'GeminiQuotaExhaustedError';
  }
}

/** Retryable transient failure (5xx, network, timeout, invalid JSON). */
export class GeminiTransientError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GeminiTransientError';
  }
}

export class GeminiInvalidResponseError extends GeminiTransientError {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiInvalidResponseError';
  }
}

/** Non-retryable error (4xx or safety block). */
export class GeminiPermanentError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GeminiPermanentError';
  }
}

/** Blocks real user content on free tier unless explicitly enabled. */
export class GeminiDataPolicyError extends Error {
  constructor() {
    super(
      'Bậc miễn phí của Gemini API cho phép Google dùng prompt/response để cải tiến sản phẩm (có thể có người đọc). ' +
        'Không gửi nội dung thật. Chuyển sang bậc trả phí (GEMINI_TIER=paid) hoặc đặt GEMINI_ALLOW_REAL_CONTENT=true nếu đã chấp nhận điều khoản.',
    );
    this.name = 'GeminiDataPolicyError';
  }
}