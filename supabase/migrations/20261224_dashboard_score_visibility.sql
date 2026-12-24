-- =====================================================================
-- Add visibility toggle permissions for the 2 Home Dashboard score cards
-- Date: 2026-12-24
-- =====================================================================
BEGIN;

INSERT INTO public.role_permissions (id, menu_name, "SuperAdmin", "Admin", "SuperUser", "User")
VALUES
  ('dashboardScoreSalary', 'Dashboard คะแนนปรับเงินเดือน (หน้าแรก)', true, true, true, true),
  ('dashboardScoreBonus', 'Dashboard คะแนนโบนัส (หน้าแรก)', true, true, true, true)
ON CONFLICT (id) DO UPDATE SET
  menu_name = EXCLUDED.menu_name;

COMMIT;
