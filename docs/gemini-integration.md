# Tích hợp Gemini (NestJS + BullMQ)

## Trước khi chạy (BẮT BUỘC – tự làm, vì code không đọc được tài khoản của bạn)
1. **Hạn mức thật**: AI Studio → project → *Rate limits* → ghi RPM / TPM / RPD của đúng model vào `.env`
   (`GEMINI_RPM`, `GEMINI_TPM`, `GEMINI_RPD`). Hạn mức bậc free đổi theo thời gian – đọc lại định kỳ.
   Worker giới hạn tốc độ = `GEMINI_RPM × GEMINI_RATE_HEADROOM` (mặc định 0.9).
2. **Điều khoản dữ liệu** (Gemini API Additional Terms): với *Unpaid Services* Google dùng prompt/response để
   cải tiến sản phẩm, có thể có người đọc, và yêu cầu không gửi dữ liệu nhạy cảm/cá nhân. EEA/Thụy Sĩ/Anh bắt buộc dùng
   Paid Services khi phát hành cho người dùng; dịch vụ hướng tới người dưới 18 tuổi bị cấm. Đọc bản hiện hành tại
   https://ai.google.dev/gemini-api/terms trước khi gửi nội dung thật.
   Code chặn sẵn: `GEMINI_TIER=free` + `GEMINI_ALLOW_REAL_CONTENT=false` ⇒ `GeminiQueueService.run(..., {synthetic:false})` ném `GeminiDataPolicyError`.
3. Chạy migration 016 trên production, rồi chạy Redis (`docker run -p 6379:6379 redis:7`) và đặt `REDIS_URL`.
4. `GEMINI_API_KEY`, `GEMINI_MODEL` lấy từ AI Studio, chỉ đặt trong env.

## Luồng
`GeminiQueueService.run(kind, prompt)` → BullMQ (`gemini-calls`) → `GeminiWorker` (limiter RPM) → `GeminiService.callJson(prompt, zodSchema)`.
- Zod là nguồn sự thật: sinh `responseSchema` + `responseMimeType=application/json`, rồi `safeParse` lại.
- Lỗi 5xx/mạng/timeout/JSON sai: retry backoff mũ + jitter. 429: worker `rateLimit(retryDelay)` rồi trả job về hàng đợi, không tốn attempts.
- Schema: `schemas/question.schema.ts`, `roadmap.schema.ts`, `feedback.schema.ts`; đăng ký ở `gemini.tasks.ts`.
- Redis chỉ chứa job BullMQ. Số liệu token/lưu lượng lưu Postgres, bảng `gemini_call_logs` (chạy `migrations/016-gemini-call-logs.sql`; dev có `synchronize` tự tạo). Không lưu prompt/response.

## Admin
Backend: `GET /admin/gemini/stats?days=7`, `POST /admin/gemini/test {kind}`. Frontend: trang **Gemini** (`/gemini`).
