-- =====================================================================
-- Add optional attachment columns to employee_discipline_records
-- (for verbal_warning, written_warning, and suspension)
-- Date: 2026-12-23
-- =====================================================================
BEGIN;

ALTER TABLE public.employee_discipline_records
  ADD COLUMN IF NOT EXISTS attachment_url TEXT NULL,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT NULL;

COMMIT;
