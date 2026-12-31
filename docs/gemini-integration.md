# Gemini AI Integration (NestJS + BullMQ)

## Setup Notes

1. Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env` from Google AI Studio.
2. Check your project rate limits in AI Studio and set `GEMINI_RPM`, `GEMINI_TPM`, and `GEMINI_RPD` accordingly. The BullMQ worker throttles requests using `GEMINI_RPM * GEMINI_RATE_HEADROOM` (default `0.9`).
3. Make sure Redis is running (`REDIS_URL`) and migration `016-gemini-call-logs.sql` has been applied in production.
4. When `GEMINI_TIER=free` and `GEMINI_ALLOW_REAL_CONTENT=false`, calls marked as non-synthetic are blocked by `GeminiDataPolicyError`. Review https://ai.google.dev/gemini-api/terms before sending real user content.

## Request Flow

`GeminiQueueService.run(kind, prompt)` -> BullMQ queue (`gemini-calls`) -> `GeminiWorker` (RPM rate limiter) -> `GeminiService.callJson(prompt, zodSchema)`

- Zod schemas (`question.schema.ts`, `roadmap.schema.ts`, `feedback.schema.ts`, registered in `gemini.tasks.ts`) define the expected JSON output and validate every response with `safeParse`.
- Transient 5xx, network, timeout, or malformed JSON errors retry with exponential backoff and jitter. HTTP 429 responses requeue the job after the suggested retry delay without consuming attempts.
- Redis stores only BullMQ jobs. Token usage, latency, and error stats are recorded in PostgreSQL (`gemini_call_logs`), without storing raw prompts or responses.

## Admin Endpoints

- `GET /api/admin/gemini/stats?days=7`
- `POST /api/admin/gemini/test`
- Admin UI: `/gemini`
