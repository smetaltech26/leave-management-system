-- LMS only. Approved by user on 2026-12-15.
-- Backfills legacy 'ลาป่วย' leave_requests (date_start >= 2026-01-01) into:
--   - 'ลาป่วยมีใบรับรองแพทย์' when at least one non-empty attachment exists in public.attachments
--   - 'ลาป่วยไม่มีใบรับรองแพทย์' otherwise
-- Does NOT modify user_policies, approval_steps, attachments, or leave_duration.
BEGIN;

UPDATE public.leave_requests r
SET leave_type = CASE
  WHEN EXISTS (
    SELECT 1
    FROM public.attachments a
    WHERE a.request_id = r.id
      AND COALESCE(btrim(a.file_url), '') <> ''
  ) THEN 'ลาป่วยมีใบรับรองแพทย์'
  ELSE 'ลาป่วยไม่มีใบรับรองแพทย์'
END
WHERE btrim(r.leave_type) = 'ลาป่วย'
  AND r.date_start >= DATE '2026-01-01';

COMMIT;
