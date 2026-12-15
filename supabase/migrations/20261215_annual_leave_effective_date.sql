-- LMS only. Run via Supabase SQL Editor after review.
-- Adds nullable effective_date column to public.user_policies so Admin/HR can set
-- when an employee becomes eligible for annual leave ('ลาพักร้อน').
-- Existing rows remain NULL (eligible immediately), preserving all existing behavior.
BEGIN;

ALTER TABLE public.user_policies
  ADD COLUMN IF NOT EXISTS effective_date DATE;

COMMENT ON COLUMN public.user_policies.effective_date IS
  'Optional eligibility start date (YYYY-MM-DD), e.g. for annual leave. NULL means eligible immediately.';

COMMIT;
