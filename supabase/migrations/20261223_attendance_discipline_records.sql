-- =====================================================================
-- LMS Attendance Score & Discipline Records Migration (2026-12-23)
-- 1. Creates public.employee_discipline_records for late arrivals,
--    verbal warnings, written warnings, and suspensions.
-- 2. Enables strict RLS (employees read own; Admin reads all;
--    SuperAdmin only can INSERT/UPDATE/DELETE).
-- 3. Registers menu permission sidebarManu15 ('บันทึกมาสาย & ใบเตือน')
--    enabled for SuperAdmin only by default.
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.employee_discipline_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL CHECK (record_type IN ('late', 'verbal_warning', 'written_warning', 'suspension')),
  record_date DATE NOT NULL,
  late_time TIME NULL,
  end_date DATE NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by VARCHAR(50) NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT employee_discipline_end_date_check CHECK (end_date IS NULL OR end_date >= record_date)
);

CREATE INDEX IF NOT EXISTS idx_employee_discipline_user_date
  ON public.employee_discipline_records (user_id, record_date DESC);

CREATE INDEX IF NOT EXISTS idx_employee_discipline_type_date
  ON public.employee_discipline_records (record_type, record_date DESC);

ALTER TABLE public.employee_discipline_records ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.employee_discipline_records FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.employee_discipline_records TO authenticated, service_role;

DROP POLICY IF EXISTS employee_discipline_select ON public.employee_discipline_records;
CREATE POLICY employee_discipline_select
  ON public.employee_discipline_records
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_id = auth.uid()
        AND (
          u.id = employee_discipline_records.user_id
          OR u.role IN ('SuperAdmin', 'Admin')
        )
    )
  );

DROP POLICY IF EXISTS employee_discipline_insert_superadmin ON public.employee_discipline_records;
CREATE POLICY employee_discipline_insert_superadmin
  ON public.employee_discipline_records
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_id = auth.uid()
        AND u.role = 'SuperAdmin'
    )
  );

DROP POLICY IF EXISTS employee_discipline_update_superadmin ON public.employee_discipline_records;
CREATE POLICY employee_discipline_update_superadmin
  ON public.employee_discipline_records
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_id = auth.uid()
        AND u.role = 'SuperAdmin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_id = auth.uid()
        AND u.role = 'SuperAdmin'
    )
  );

DROP POLICY IF EXISTS employee_discipline_delete_superadmin ON public.employee_discipline_records;
CREATE POLICY employee_discipline_delete_superadmin
  ON public.employee_discipline_records
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_id = auth.uid()
        AND u.role = 'SuperAdmin'
    )
  );

-- Auto-update updated_at on row modification
CREATE OR REPLACE FUNCTION public.set_employee_discipline_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_employee_discipline_updated_at ON public.employee_discipline_records;
CREATE TRIGGER trg_employee_discipline_updated_at
  BEFORE UPDATE ON public.employee_discipline_records
  FOR EACH ROW
  EXECUTE FUNCTION public.set_employee_discipline_updated_at();

-- Register SuperAdmin menu permission for 'บันทึกมาสาย & ใบเตือน'
INSERT INTO public.role_permissions (id, menu_name, "SuperAdmin", "Admin", "SuperUser", "User")
VALUES ('sidebarManu15', 'บันทึกมาสาย & ใบเตือน', true, false, false, false)
ON CONFLICT (id) DO UPDATE SET
  menu_name = EXCLUDED.menu_name;

COMMIT;
