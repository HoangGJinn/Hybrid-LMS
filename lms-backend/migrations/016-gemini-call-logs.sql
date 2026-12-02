-- 016-gemini-call-logs.sql
-- Nhật ký mỗi lần gọi Gemini (token, độ trễ, trạng thái) cho trang admin Gemini.
-- Không lưu prompt/response, chỉ lưu số liệu. Idempotent: an toàn khi chạy lại.

CREATE TABLE IF NOT EXISTS gemini_call_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  quota_date date NOT NULL,            -- ngày theo giờ Pacific (mốc reset RPD của Google)
  event_type varchar(10) NOT NULL DEFAULT 'call',  -- 'call' | 'invalid' (JSON sai schema)
  kind varchar(30) NOT NULL,
  model varchar(100) NOT NULL,
  status int NOT NULL DEFAULT 0,       -- HTTP status, 0 = lỗi mạng/timeout
  ok boolean NOT NULL DEFAULT true,
  latency_ms int NOT NULL DEFAULT 0,
  prompt_tokens int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  thoughts_tokens int NOT NULL DEFAULT 0,
  total_tokens int NOT NULL DEFAULT 0,
  error varchar(500) NULL
);

CREATE INDEX IF NOT EXISTS idx_gemini_call_logs_occurred_at ON gemini_call_logs (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_gemini_call_logs_quota_date ON gemini_call_logs (quota_date, kind);
