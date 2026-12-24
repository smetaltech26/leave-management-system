-- LMS Annual Reset Retention Update (Approved by user on 2026-12-24)
-- Changes:
--   Updates public.lms_reset_leave_requests_for_new_year(p_confirmation) to:
--     1. Normalize Buddhist Era years (year > 2400 -> year - 543) in all date_start
--        comparisons so rows like '2569-10-12' (= '2026-10-12') are classified accurately.
--     2. Retain ALL leave requests from 21 March of (target_year - 1) onwards
--        (so both Salary Review cycle 21/03-20/03 and Bonus cycle 21/11-20/11
--        keep complete data across New Year reset), along with their approval_steps
--        and attachments.
--     3. Delete only leave requests strictly before 21 March of (target_year - 1)
--        (i.e. <= 20 March), cascading their approval_steps & attachments.
--     4. Archive retained prior-year requests (21 Mar .. 31 Dec of target_year - 1):
--        prefix LEV-xxxx IDs with calendar year (e.g. 2026-LEV-0250) and child PKs,
--        and set exclude_from_quota = true so they never count toward the new year's quota.
--     5. Prefix advance target-year requests created in a prior year (e.g. LEV-1056
--        created in Dec 2026 for 2027-01-06) with their created_at Bangkok year while
--        keeping exclude_from_quota = false so active target-year usage still counts
--        and new IDs cleanly restart at LEV-0001.
--     6. Reset user_policies for target_year (used_days = 0 starting Jan 1) and return
--        retain_start_date in the JSON summary alongside all existing fields.
BEGIN;

CREATE OR REPLACE FUNCTION public.lms_reset_leave_requests_for_new_year(p_confirmation text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_expected_confirmation CONSTANT text := 'Reset เลขที่คำขอทั้งหมดเป็น LEV-0001';
  v_bangkok_now timestamp;
  v_now_year integer;
  v_now_month integer;
  v_target_year integer;
  v_retain_start date;
  v_target_year_start date;
  v_deleted_requests integer := 0;
  v_deleted_steps integer := 0;
  v_deleted_attachments integer := 0;
  v_retained_requests integer := 0;
  v_archived_requests integer := 0;
  v_reset_policies_count integer := 0;
  v_next_request_id text;
  v_rec record;
  v_req_year integer;
  v_new_id text;
BEGIN
  -- 1. Enforce SuperAdmin role strictly from auth.uid() + public.users.
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.auth_id = auth.uid()
      AND u.role = 'SuperAdmin'
  ) THEN
    RAISE EXCEPTION 'เฉพาะ SuperAdmin เท่านั้นที่สามารถรีเซ็ตข้อมูลคำขอลาขึ้นปีใหม่ได้'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Enforce exact confirmation phrase on the database side.
  IF p_confirmation IS DISTINCT FROM v_expected_confirmation THEN
    RAISE EXCEPTION 'คำยืนยันไม่ถูกต้อง กรุณาพิมพ์ข้อความยืนยันให้ตรงทุกตัวอักษร'
      USING ERRCODE = '22023';
  END IF;

  -- 3. Lock request & quota tables for an atomic annual reset.
  LOCK TABLE public.leave_requests, public.approval_steps, public.attachments, public.user_policies IN ACCESS EXCLUSIVE MODE;

  v_bangkok_now := timezone('Asia/Bangkok', now());
  v_now_year := extract(year FROM v_bangkok_now)::integer;
  v_now_month := extract(month FROM v_bangkok_now)::integer;
  -- If reset is triggered in Nov/Dec preparing for next year, target year is next year;
  -- if triggered on/after Jan 1, target year is the current calendar year.
  v_target_year := CASE WHEN v_now_month >= 11 THEN v_now_year + 1 ELSE v_now_year END;
  -- Retain from 21 March of (target_year - 1) onwards so both Salary Review (21/03-20/03)
  -- and Bonus (21/11-20/11) evaluation cycles stay complete across New Year reset.
  v_retain_start := make_date(v_target_year - 1, 3, 21);
  v_target_year_start := make_date(v_target_year, 1, 1);

  -- 4. Count rows to be deleted (normalized date_start strictly before 21 March of target_year - 1).
  SELECT count(*) INTO v_deleted_requests
  FROM public.leave_requests r
  WHERE (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) < v_retain_start;

  SELECT count(*) INTO v_deleted_steps
  FROM public.approval_steps s
  JOIN public.leave_requests r ON r.id = s.request_id
  WHERE (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) < v_retain_start;

  SELECT count(*) INTO v_deleted_attachments
  FROM public.attachments a
  JOIN public.leave_requests r ON r.id = a.request_id
  WHERE (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) < v_retain_start;

  -- 5. Delete requests before 21 March of (target_year - 1) (steps & attachments cascade automatically).
  DELETE FROM public.leave_requests r
  WHERE (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) < v_retain_start;

  -- 6a. Archive retained prior-year requests (21 Mar .. 31 Dec of target_year - 1, normalized):
  --     - Mark exclude_from_quota = true so they never count toward the new year's quota.
  --     - Prefix LEV-xxxx IDs with their calendar year (e.g. 2026-LEV-0250) so new year restarts at LEV-0001.
  FOR v_rec IN
    SELECT
      r.id,
      (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) AS norm_date_start
    FROM public.leave_requests r
    WHERE (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) >= v_retain_start
      AND (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) < v_target_year_start
    ORDER BY r.id
  LOOP
    v_req_year := extract(year FROM v_rec.norm_date_start)::integer;

    IF v_rec.id LIKE 'LEV-%' THEN
      v_new_id := v_req_year::text || '-' || v_rec.id;

      -- Update parent ID (FK ON UPDATE CASCADE automatically updates request_id in approval_steps & attachments)
      UPDATE public.leave_requests
      SET id = v_new_id,
          exclude_from_quota = true
      WHERE id = v_rec.id;

      -- Prefix child PKs to prevent future PK collisions when new year creates LEV-0001-STEP1 / LEV-0001-ATT-1
      UPDATE public.approval_steps
      SET id = v_req_year::text || '-' || id
      WHERE request_id = v_new_id
        AND id LIKE 'LEV-%';

      UPDATE public.attachments
      SET id = v_req_year::text || '-' || id
      WHERE request_id = v_new_id
        AND id LIKE 'LEV-%';

      v_archived_requests := v_archived_requests + 1;
    ELSE
      UPDATE public.leave_requests
      SET exclude_from_quota = true
      WHERE id = v_rec.id
        AND exclude_from_quota IS DISTINCT FROM true;
    END IF;
  END LOOP;

  -- 6b. Prefix advance target-year requests created in a prior year (e.g. LEV-1056 created in 2026 for 2027-01-06)
  --     while keeping exclude_from_quota = false so active target-year usage still counts & IDs restart at LEV-0001.
  FOR v_rec IN
    SELECT
      r.id,
      extract(year FROM timezone('Asia/Bangkok', r.created_at))::integer AS created_year
    FROM public.leave_requests r
    WHERE r.id LIKE 'LEV-%'
      AND (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) >= v_target_year_start
      AND timezone('Asia/Bangkok', r.created_at) < v_target_year_start::timestamp
    ORDER BY r.id
  LOOP
    v_req_year := v_rec.created_year;
    IF v_req_year > 2400 THEN
      v_req_year := v_req_year - 543;
    END IF;
    v_new_id := v_req_year::text || '-' || v_rec.id;

    UPDATE public.leave_requests
    SET id = v_new_id
    WHERE id = v_rec.id;

    UPDATE public.approval_steps
    SET id = v_req_year::text || '-' || id
    WHERE request_id = v_new_id
      AND id LIKE 'LEV-%';

    UPDATE public.attachments
    SET id = v_req_year::text || '-' || id
    WHERE request_id = v_new_id
      AND id LIKE 'LEV-%';
  END LOOP;

  SELECT count(*) INTO v_retained_requests
  FROM public.leave_requests r
  WHERE (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) >= v_retain_start
    AND (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) < v_target_year_start;

  -- 7. Reset / carry over user_policies for v_target_year starting January 1 with used_days = 0
  --    (preserves each employee's max_days & effective_date).
  WITH latest_policies AS (
    SELECT DISTINCT ON (user_id, leave_type)
      user_id,
      leave_type,
      max_days,
      effective_date
    FROM public.user_policies
    WHERE year <= v_target_year
    ORDER BY user_id, leave_type, year DESC
  ),
  upserted AS (
    INSERT INTO public.user_policies (user_id, leave_type, max_days, used_days, year, effective_date)
    SELECT
      lp.user_id,
      lp.leave_type,
      lp.max_days,
      0,
      v_target_year,
      lp.effective_date
    FROM latest_policies lp
    ON CONFLICT (user_id, leave_type, year)
    DO UPDATE SET used_days = 0
    RETURNING id
  )
  SELECT count(*) INTO v_reset_policies_count FROM upserted;

  -- If any active future-year requests (normalized date_start >= Jan 1 of v_target_year) already exist,
  -- reflect only their usage in v_target_year quotas.
  WITH future_usage AS (
    SELECT
      r.user_id,
      CASE
        WHEN btrim(r.leave_type) IN ('ลาป่วย', 'ลาป่วยมีใบรับรองแพทย์', 'ลาป่วยไม่มีใบรับรองแพทย์')
          THEN 'ลาป่วย'
        ELSE r.leave_type
      END AS policy_leave_type,
      SUM(r.leave_duration) AS total_days
    FROM public.leave_requests r
    WHERE (CASE WHEN extract(year FROM r.date_start)::integer > 2400 THEN (r.date_start - make_interval(years => 543))::date ELSE r.date_start END) >= v_target_year_start
      AND COALESCE(r.exclude_from_quota, false) = false
      AND r.status IN ('Pending', 'Approved')
    GROUP BY 1, 2
  )
  UPDATE public.user_policies p
  SET used_days = fu.total_days
  FROM future_usage fu
  WHERE p.user_id = fu.user_id
    AND p.leave_type = fu.policy_leave_type
    AND p.year = v_target_year;

  -- 8. Verify next generated request ID.
  IF to_regprocedure('public.get_next_leave_request_id()') IS NOT NULL THEN
    SELECT public.get_next_leave_request_id() INTO v_next_request_id;
  ELSE
    v_next_request_id := 'LEV-0001';
  END IF;

  -- When no active target-year LEV-% request exists yet, next ID must be LEV-0001.
  IF NOT EXISTS (
    SELECT 1 FROM public.leave_requests
    WHERE id LIKE 'LEV-%'
      AND (CASE WHEN extract(year FROM date_start)::integer > 2400 THEN (date_start - make_interval(years => 543))::date ELSE date_start END) >= v_target_year_start
  ) AND v_next_request_id IS DISTINCT FROM 'LEV-0001' THEN
    RAISE EXCEPTION 'ไม่สามารถรีเซ็ตเลขที่คำขอลาให้เริ่มที่ LEV-0001 ได้ (ค่าที่ได้: %)', COALESCE(v_next_request_id, 'NULL')
      USING ERRCODE = 'P0001';
  END IF;

  RETURN jsonb_build_object(
    'deleted_requests', v_deleted_requests,
    'deleted_approval_steps', v_deleted_steps,
    'deleted_attachments', v_deleted_attachments,
    'retained_requests', v_retained_requests,
    'archived_requests', v_archived_requests,
    'retain_start_date', to_char(v_retain_start, 'YYYY-MM-DD'),
    'reset_quota_year', v_target_year,
    'reset_policies_count', v_reset_policies_count,
    'next_request_id', v_next_request_id,
    'reset_at', timezone('utc'::text, now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.lms_reset_leave_requests_for_new_year(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lms_reset_leave_requests_for_new_year(text) TO authenticated;
COMMENT ON FUNCTION public.lms_reset_leave_requests_for_new_year(text) IS
  'SuperAdmin annual reset: normalizes BE years (>2400), deletes requests before 21 Mar of (target_year - 1), retains & archives prior-year requests from 21 Mar..31 Dec (year-prefixed, exclude_from_quota=true), prefixes prior-year-created advance target-year IDs (keeping exclude_from_quota=false), resets new-year quotas to 0 starting Jan 1, and restarts new IDs at LEV-0001.';

COMMIT;
