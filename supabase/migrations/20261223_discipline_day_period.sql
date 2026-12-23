-- =====================================================================
-- Add day_period ('Full', 'Morning', 'Afternoon') to employee_discipline_records
-- so half-day absences explicitly record morning/afternoon period.
-- Date: 2026-12-23
-- =====================================================================
BEGIN;

ALTER TABLE public.employee_discipline_records
  ADD COLUMN IF NOT EXISTS day_period TEXT NOT NULL DEFAULT 'Full'
  CHECK (day_period IN ('Full', 'Morning', 'Afternoon'));

COMMIT;
