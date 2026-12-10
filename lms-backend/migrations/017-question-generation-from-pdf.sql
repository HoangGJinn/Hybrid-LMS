-- 017-question-generation-from-pdf.sql
-- Sinh câu hỏi từ PDF: thêm loại câu hỏi (trắc nghiệm / điền khuyết code), đoạn code và trích dẫn nguồn.
-- Idempotent và an toàn khi bảng `questions` chưa tồn tại (môi trường dev tự tạo bảng bằng synchronize).

DO $$
BEGIN
  IF to_regclass('public.questions') IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'questions_question_type_enum') THEN
    CREATE TYPE questions_question_type_enum AS ENUM ('multiple_choice', 'code_fill');
  END IF;

  ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS question_type questions_question_type_enum NOT NULL DEFAULT 'multiple_choice',
    ADD COLUMN IF NOT EXISTS code_snippet text NULL,
    ADD COLUMN IF NOT EXISTS code_language varchar(30) NULL,
    ADD COLUMN IF NOT EXISTS source_quote text NULL;
END
$$;
