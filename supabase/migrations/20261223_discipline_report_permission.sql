-- =====================================================================
-- Rename 'รายงาน' -> 'รายงานการลา' and add 'รายงานขาด มาสาย ใบเตือน'
-- Date: 2026-12-23
-- =====================================================================
BEGIN;

UPDATE public.role_permissions
  SET menu_name = 'รายงานการลา'
  WHERE id = 'sidebarManu5';

INSERT INTO public.role_permissions (id, menu_name, "SuperAdmin", "Admin", "SuperUser", "User")
VALUES ('sidebarManu16', 'รายงานขาด มาสาย ใบเตือน', true, true, false, false)
ON CONFLICT (id) DO UPDATE SET
  menu_name = EXCLUDED.menu_name;

COMMIT;
