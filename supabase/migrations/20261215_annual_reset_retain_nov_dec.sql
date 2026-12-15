-- LMS Annual Reset Enhancement (Approved by user on 2026-12-15)
-- Behavior:
--   1. Adds public.leave_requests.exclude_from_quota (BOOLEAN NOT NULL DEFAULT false).
--   2. Upgrades FKs on approval_steps & attachments to ON UPDATE CASCADE ON DELETE CASCADE
--      so archived Nov-Dec requests can safely get a year prefix (e.g. '2026-LEV-0846').
--   3. Updates lms_reset_leave_requests_for_new_year(p_confirmation):
--      - Retains all November & December leave requests of every year (and any future-year requests)
--        along with their approval_steps and attachments.
--      - Deletes Jan-Oct requests (cascading their steps & attachments).
--      - Archives retained Nov-Dec requests by prefixing their IDs (e.g. '2026-LEV-0846',
--        and matching step/attachment PKs without altering file_url) and sets exclude_from_quota = true
--        so they are NEVER counted against next year's leave quotas.
--      - Resets / prepares user_policies for the new quota year (used_days = 0 starting January 1,
--        preserving max_days & effective_date, plus re-applying any already-submitted future-year requests).
--      - Ensures get_next_leave_request_id() restarts at 'LEV-0001' for the new year.
--   4. Updates lms_delete_report_requests(p_request_ids) to skip quota refund when exclude_from_quota = true.
BEGIN;

-- 1. Add exclude_from_quota column (safe default false for existing & new active requests)
ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS exclude_from_quota BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.leave_requests.exclude_from_quota IS
  'When true (e.g. archived Nov-Dec requests kept across annual reset), request is preserved for history/reports/calendar but excluded from quota calculations and refunds.';

-- 2. Upgrade FKs to support atomic ID prefixing (ON UPDATE CASCADE) while preserving ON DELETE CASCADE
ALTER TABLE public.approval_steps
  DROP CONSTRAINT IF EXISTS approval_steps_request_id_fkey;
ALTER TABLE public.approval_steps
  ADD CONSTRAINT approval_steps_request_id_fkey
  FOREIGN KEY (request_id)
  REFERENCES public.leave_requests(id)
  ON UPDATE CASCADE
  ON DELETE CASCADE;

ALTER TABLE public.attachments
  DROP CONSTRAINT IF EXISTS attachments_request_id_fkey;
ALTER TABLE public.attachments
  ADD CONSTRAINT attachments_request_id_fkey
  FOREIGN KEY (request_id)
  REFERENCES public.leave_requests(id)
  ON UPDATE CASCADE
  ON DELETE CASCADE;

-- 3. Update Annual Reset RPC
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

  -- 4. Count rows to be deleted (everything EXCEPT Nov/Dec requests and future target-year requests).
  SELECT count(*) INTO v_deleted_requests
  FROM public.leave_requests r
  WHERE NOT (
    extract(month FROM r.date_start)::integer IN (11, 12)
    OR r.date_start >= make_date(v_target_year, 1, 1)
  );

  SELECT count(*) INTO v_deleted_steps
  FROM public.approval_steps s
  JOIN public.leave_requests r ON r.id = s.request_id
  WHERE NOT (
    extract(month FROM r.date_start)::integer IN (11, 12)
    OR r.date_start >= make_date(v_target_year, 1, 1)
  );

  SELECT count(*) INTO v_deleted_attachments
  FROM public.attachments a
  JOIN public.leave_requests r ON r.id = a.request_id
  WHERE NOT (
    extract(month FROM r.date_start)::integer IN (11, 12)
    OR r.date_start >= make_date(v_target_year, 1, 1)
  );

  -- 5. Delete Jan-Oct requests (approval_steps & attachments cascade automatically).
  DELETE FROM public.leave_requests r
  WHERE NOT (
    extract(month FROM r.date_start)::integer IN (11, 12)
    OR r.date_start >= make_date(v_target_year, 1, 1)
  );

  -- 6. Archive retained Nov/Dec requests from prior years:
  --    - Mark exclude_from_quota = true so they never count toward the new year's quota.
  --    - Prefix LEV-xxxx IDs with their calendar year (e.g. 2026-LEV-0846) so new year restarts at LEV-0001.
  FOR v_rec IN
    SELECT r.id, r.date_start
    FROM public.leave_requests r
    WHERE extract(month FROM r.date_start)::integer IN (11, 12)
      AND r.date_start < make_date(v_target_year, 1, 1)
    ORDER BY r.id
  LOOP
    v_req_year := extract(year FROM v_rec.date_start)::integer;
    IF v_req_year > 2400 THEN
      v_req_year := v_req_year - 543;
    END IF;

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

  SELECT count(*) INTO v_retained_requests
  FROM public.leave_requests r
  WHERE extract(month FROM r.date_start)::integer IN (11, 12);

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

  -- If any active future-year requests (date_start >= Jan 1 of v_target_year) already exist,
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
    WHERE r.date_start >= make_date(v_target_year, 1, 1)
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
    WHERE id LIKE 'LEV-%' AND date_start >= make_date(v_target_year, 1, 1)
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
  'SuperAdmin annual reset: deletes Jan-Oct requests, retains & archives Nov-Dec requests (year-prefixed, exclude_from_quota=true), resets new-year quotas to 0 starting Jan 1, and restarts new IDs at LEV-0001.';

-- 4. Update lms_delete_report_requests to skip quota refund for exclude_from_quota requests
CREATE OR REPLACE FUNCTION public.lms_delete_report_requests(p_request_ids text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ids text[];
  v_found integer;
  v_request public.leave_requests%ROWTYPE;
  v_policy public.user_policies%ROWTYPE;
  v_policy_id uuid;
  v_policy_leave_type text;
  v_charge_year integer;
  v_refunds jsonb := '{}'::jsonb;
  v_refund record;
  v_amount numeric;
  v_policies jsonb := '[]'::jsonb;
  v_deleted text[];
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.auth_id = auth.uid() AND u.role = 'SuperAdmin'
  ) THEN
    RAISE EXCEPTION 'เฉพาะ Super admin เท่านั้นที่ลบรายการจากรายงานได้' USING ERRCODE = '42501';
  END IF;
  IF p_request_ids IS NULL OR cardinality(p_request_ids) = 0 OR EXISTS (
    SELECT 1 FROM unnest(p_request_ids) id WHERE id IS NULL OR btrim(id) = ''
  ) THEN
    RAISE EXCEPTION 'กรุณาเลือกรายการที่ต้องการลบ' USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(DISTINCT id ORDER BY id) INTO v_ids FROM unnest(p_request_ids) id;

  PERFORM r.id FROM public.leave_requests r WHERE r.id = ANY(v_ids) ORDER BY r.id FOR UPDATE;
  SELECT count(*) INTO v_found FROM public.leave_requests WHERE id = ANY(v_ids);
  IF v_found <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'บางรายการถูกลบแล้ว กรุณาโหลดรายงานใหม่และเลือกอีกครั้ง' USING ERRCODE = 'P0001';
  END IF;

  FOR v_request IN SELECT * FROM public.leave_requests WHERE id = ANY(v_ids) ORDER BY id LOOP
    -- Archived Nov-Dec requests excluded from quota & Rejected/Cancelled requests do not refund active quota.
    IF COALESCE(v_request.exclude_from_quota, false) THEN CONTINUE; END IF;
    IF v_request.status NOT IN ('Pending', 'Approved') THEN CONTINUE; END IF;
    IF v_request.leave_duration IS NULL OR v_request.leave_duration < 0 THEN
      RAISE EXCEPTION 'จำนวนวันลาไม่ถูกต้อง: %', v_request.id;
    END IF;
    IF v_request.leave_duration = 0 THEN CONTINUE; END IF;

    v_policy_leave_type := CASE
      WHEN btrim(v_request.leave_type) IN ('ลาป่วย', 'ลาป่วยมีใบรับรองแพทย์', 'ลาป่วยไม่มีใบรับรองแพทย์')
        THEN 'ลาป่วย'
      ELSE v_request.leave_type
    END;

    v_policy_id := NULL;
    IF v_request.policy_id IS NOT NULL THEN
      SELECT id INTO v_policy_id FROM public.user_policies
      WHERE id = v_request.policy_id
        AND user_id = v_request.user_id
        AND leave_type = v_policy_leave_type;
    ELSE
      v_charge_year := extract(year FROM v_request.created_at AT TIME ZONE 'Asia/Bangkok')::integer;
      IF v_charge_year IS DISTINCT FROM extract(year FROM v_request.date_start)::integer
        OR v_charge_year IS DISTINCT FROM extract(year FROM v_request.date_end)::integer
        OR v_charge_year IS DISTINCT FROM extract(year FROM v_request.updated_at AT TIME ZONE 'Asia/Bangkok')::integer THEN
        RAISE EXCEPTION 'ใบลา % ไม่มีข้อมูลยืนยันโควตาปีที่ถูกหัก กรุณาตรวจสอบก่อนลบข้ามปี', v_request.id;
      END IF;
      SELECT id INTO v_policy_id FROM public.user_policies
      WHERE user_id = v_request.user_id
        AND leave_type = v_policy_leave_type
        AND year = v_charge_year;
    END IF;
    IF v_policy_id IS NULL THEN
      RAISE EXCEPTION 'ไม่พบโควตาที่ตรงกับใบลา % กรุณาตรวจสอบก่อนลบ', v_request.id;
    END IF;
    v_refunds := jsonb_set(v_refunds, ARRAY[v_policy_id::text],
      to_jsonb(coalesce((v_refunds ->> v_policy_id::text)::numeric, 0) + v_request.leave_duration));
  END LOOP;

  FOR v_refund IN SELECT key, value FROM jsonb_each_text(v_refunds) ORDER BY key LOOP
    v_amount := v_refund.value::numeric;
    SELECT * INTO v_policy FROM public.user_policies WHERE id = v_refund.key::uuid FOR UPDATE;
    IF NOT FOUND OR v_policy.used_days < v_amount THEN
      RAISE EXCEPTION 'ยอดโควตาไม่สอดคล้องกับใบลาที่เลือก กรุณาตรวจสอบก่อนลบ';
    END IF;
    UPDATE public.user_policies SET used_days = used_days - v_amount
    WHERE id = v_policy.id RETURNING * INTO v_policy;
    v_policies := v_policies || jsonb_build_array(to_jsonb(v_policy));
  END LOOP;

  WITH deleted AS (
    DELETE FROM public.leave_requests WHERE id = ANY(v_ids) RETURNING id
  ) SELECT array_agg(id ORDER BY id) INTO v_deleted FROM deleted;
  IF cardinality(v_deleted) IS DISTINCT FROM cardinality(v_ids) THEN
    RAISE EXCEPTION 'จำนวนรายการที่ลบไม่ตรงกับรายการที่เลือก';
  END IF;
  RETURN jsonb_build_object('deleted_ids', v_deleted, 'policies', v_policies);
END;
$$;

REVOKE ALL ON FUNCTION public.lms_delete_report_requests(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lms_delete_report_requests(text[]) TO authenticated;
COMMENT ON FUNCTION public.lms_delete_report_requests(text[]) IS
  'SuperAdmin report deletion: atomic quota refunds (skips exclude_from_quota archived rows, supports shared sick leave quota) + cascading request deletion.';

COMMIT;
