-- =====================================================================
-- Add 'absent' (ขาดงาน) to employee_discipline_records.record_type CHECK
-- Date: 2026-12-23
-- =====================================================================
BEGIN;

ALTER TABLE public.employee_discipline_records
  DROP CONSTRAINT IF EXISTS employee_discipline_records_record_type_check;

ALTER TABLE public.employee_discipline_records
  ADD CONSTRAINT employee_discipline_records_record_type_check
  CHECK (record_type IN ('late', 'absent', 'verbal_warning', 'written_warning', 'suspension'));

COMMIT;
