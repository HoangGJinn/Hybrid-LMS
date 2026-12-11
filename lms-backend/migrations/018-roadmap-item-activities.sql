-- 018-roadmap-item-activities.sql
-- Lộ trình học do LLM sinh: mỗi bước có thêm danh sách hoạt động học gợi ý.
-- Idempotent và an toàn khi bảng `roadmap_items` chưa tồn tại (môi trường dev tự tạo bảng bằng synchronize).

DO $$
BEGIN
  IF to_regclass('public.roadmap_items') IS NULL THEN
    RETURN;
  END IF;

  ALTER TABLE roadmap_items
    ADD COLUMN IF NOT EXISTS activities text[] NOT NULL DEFAULT '{}';
END
$$;
