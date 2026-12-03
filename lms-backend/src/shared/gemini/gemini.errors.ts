/** Lỗi 429 – hàng đợi sẽ tự chờ rồi thử lại, không tính vào số lần retry của job. */
export class GeminiRateLimitError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number | null,
  ) {
    super(message);
    this.name = 'GeminiRateLimitError';
  }
}

/** Lỗi tạm thời (5xx, mạng, timeout, JSON sai schema) – được retry có backoff. */
export class GeminiTransientError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GeminiTransientError';
  }
}

/** Phản hồi không parse/validate được theo schema. */
export class GeminiInvalidResponseError extends GeminiTransientError {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiInvalidResponseError';
  }
}

/** Lỗi không thể khắc phục bằng retry (400/401/403/404, bị chặn an toàn...). */
export class GeminiPermanentError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GeminiPermanentError';
  }
}

/** Chặn gửi nội dung thật khi đang dùng bậc miễn phí (dữ liệu bị Google dùng để cải tiến sản phẩm). */
export class GeminiDataPolicyError extends Error {
  constructor() {
    super(
      'Bậc miễn phí của Gemini API cho phép Google dùng prompt/response để cải tiến sản phẩm (có thể có người đọc). ' +
        'Không gửi nội dung thật. Chuyển sang bậc trả phí (GEMINI_TIER=paid) hoặc đặt GEMINI_ALLOW_REAL_CONTENT=true nếu đã chấp nhận điều khoản.',
    );
    this.name = 'GeminiDataPolicyError';
  }
}
