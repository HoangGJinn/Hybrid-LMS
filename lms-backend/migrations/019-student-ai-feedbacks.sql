-- 019-student-ai-feedbacks.sql
-- Nhận xét của Gemini sau khi sinh viên ôn tập một topic (một chương = một tài liệu PDF), làm căn cứ bổ sung cho BKT khi sinh lộ trình.
-- Idempotent và an toàn khi các bảng tham chiếu chưa tồn tại (môi trường dev tự tạo bảng bằng synchronize).

DO $$
BEGIN
  IF to_regclass('public.students') IS NULL
     OR to_regclass('public.quiz_instances') IS NULL
     OR to_regclass('public.knowledge_components') IS NULL THEN
    RETURN;
  END IF;

  CREATE TABLE IF NOT EXISTS student_ai_feedbacks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES students (user_id) ON DELETE CASCADE,
    quiz_instance_id uuid NOT NULL REFERENCES quiz_instances (id) ON DELETE CASCADE,
    kc_id uuid NOT NULL REFERENCES knowledge_components (id) ON DELETE CASCADE,
    summary text NULL,
    strengths text NULL,
    weaknesses text NULL,
    weak_points jsonb NOT NULL DEFAULT '[]',
    suggestions text[] NOT NULL DEFAULT '{}',
    performance_level varchar(20) NULL,
    answered_count int NOT NULL DEFAULT 0,
    correct_count int NOT NULL DEFAULT 0,
    recommended_segment_ids uuid[] NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
  );

  -- Bảng có thể đã được tạo từ entity cũ (chưa có các cột nhận xét có cấu trúc).
  ALTER TABLE student_ai_feedbacks
    ADD COLUMN IF NOT EXISTS summary text NULL,
    ADD COLUMN IF NOT EXISTS weak_points jsonb NOT NULL DEFAULT '[]',
    ADD COLUMN IF NOT EXISTS suggestions text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS performance_level varchar(20) NULL,
    ADD COLUMN IF NOT EXISTS answered_count int NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS correct_count int NOT NULL DEFAULT 0;

  CREATE INDEX IF NOT EXISTS idx_feedback_student_kc_created
    ON student_ai_feedbacks (student_id, kc_id, created_at);
END
$$;
