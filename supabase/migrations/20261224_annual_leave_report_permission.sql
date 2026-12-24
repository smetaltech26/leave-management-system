-- =====================================================================
-- Add SuperAdmin menu 'รายงานพักร้อนคงเหลือ' (sidebarManu17)
-- Date: 2026-12-24
-- =====================================================================
BEGIN;

INSERT INTO public.role_permissions (id, menu_name, "SuperAdmin", "Admin", "SuperUser", "User")
VALUES ('sidebarManu17', 'รายงานพักร้อนคงเหลือ', true, false, false, false)
ON CONFLICT (id) DO UPDATE SET
  menu_name = EXCLUDED.menu_name;

COMMIT;
