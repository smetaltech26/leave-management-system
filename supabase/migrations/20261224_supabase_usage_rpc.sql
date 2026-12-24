-- LMS Supabase Free Plan Usage RPC (Approved by user on 2026-12-24)
-- Read-only SECURITY DEFINER RPC exposing database & storage usage strictly to Admin/SuperAdmin.
BEGIN;

CREATE OR REPLACE FUNCTION public.lms_get_supabase_usage()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role text;
  v_db_bytes bigint := 0;
  v_storage_bytes bigint := 0;
  v_storage_files integer := 0;
  v_attachments_bytes bigint := 0;
  v_attachments_files integer := 0;
  v_avatars_bytes bigint := 0;
  v_avatars_files integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Permission denied: authentication required'
      USING ERRCODE = '42501';
  END IF;

  v_role := public.get_user_role();
  IF v_role IS NULL OR v_role NOT IN ('SuperAdmin', 'Admin') THEN
    RAISE EXCEPTION 'Permission denied: Admin or SuperAdmin role required'
      USING ERRCODE = '42501';
  END IF;

  SELECT pg_catalog.pg_database_size(pg_catalog.current_database())
  INTO v_db_bytes;

  SELECT
    COALESCE(SUM(CASE WHEN (o.metadata->>'size') ~ '^[0-9]+$' THEN (o.metadata->>'size')::bigint ELSE 0 END), 0),
    COUNT(*)::int,
    COALESCE(SUM(CASE WHEN o.bucket_id = 'attachments' AND (o.metadata->>'size') ~ '^[0-9]+$' THEN (o.metadata->>'size')::bigint ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE o.bucket_id = 'attachments')::int,
    COALESCE(SUM(CASE WHEN o.bucket_id = 'avatars' AND (o.metadata->>'size') ~ '^[0-9]+$' THEN (o.metadata->>'size')::bigint ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE o.bucket_id = 'avatars')::int
  INTO
    v_storage_bytes,
    v_storage_files,
    v_attachments_bytes,
    v_attachments_files,
    v_avatars_bytes,
    v_avatars_files
  FROM storage.objects AS o;

  RETURN jsonb_build_object(
    'db_bytes', v_db_bytes,
    'storage_bytes', v_storage_bytes,
    'storage_files', v_storage_files,
    'attachments_bytes', v_attachments_bytes,
    'attachments_files', v_attachments_files,
    'avatars_bytes', v_avatars_bytes,
    'avatars_files', v_avatars_files,
    'measured_at', pg_catalog.now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.lms_get_supabase_usage() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lms_get_supabase_usage() TO authenticated;

COMMIT;
