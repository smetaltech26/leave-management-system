# ใบส่งต่องาน: แยกลาป่วย 2 ประเภท (โควต้ารวม), จัดการโควต้า & วันเริ่มสิทธิ์ลาพักร้อนในหน้าพนักงาน และรีเซ็ตขึ้นปีใหม่แบบคงเหลือ พ.ย.–ธ.ค. — 15 ธันวาคม 2026

> **โปรเจกต์:** Leave Management System (LMS — `smetaltech26/leave-management-system`)  
> **จัดทำโดย:** แอ๊น (Antigravity AI Assistant) ร่วมกับ พี่ต้น (P'Ton)  
> **สถานะ:** ติดตั้ง SQL Migrations ครบทุกไฟล์บน Supabase จริง, Deploy ขึ้น Production (GitHub Pages) และ **พี่ต้นทดสอบผ่านเรียบร้อยแล้ว**

---

## 1. สถานะ Release & สภาพแวดล้อม

- **Repository / Branch:** `smetaltech26/leave-management-system` (`main` Commit `0f1adb9`)
- **Production URL:** https://smetaltech26.github.io/leave-management-system/
- **Production Asset:** `dist/assets/index-Bo1ftPa-.js`, `dist/assets/index-Cy1XXR4d.css` (Published ไปยัง `gh-pages` ด้วย `npm run deploy`)
- **Supabase Project:** `jkndpfqefprfrnftqqxs` (`leave-management-system`, บัญชี `smetaltech26@gmail.com`)
- **การเชื่อมต่อ CLI / SQL Migration ภายในเครื่อง:** เก็บ Scoped Personal Access Token (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`) ไว้ในไฟล์ `.env.local` ซึ่งอยู่ใน `.gitignore` และไม่ได้ใช้ prefix `VITE_` (ไม่หลุดขึ้น GitHub และไม่ถูก bundle ลงหน้าเว็บ)
- **ความปลอดภัยข้อมูลจริง:** ระหว่างพัฒนาและตรวจรับ **ไม่มีการกดรีเซ็ตลบข้อมูลคำขอลาหรือไฟล์แนบจริงใดๆ** (ข้อมูลคำขอลาทั้งหมด 973 รายการอยู่ครบตามปกติ)

---

## 2. สรุปฟีเจอร์และการแก้ไขทั้งหมด

### 2.1 ลาป่วยแบ่งเป็น 2 ประเภท ใช้โควต้า "ลาป่วย" ร่วมกัน (30 วัน) + บังคับแนบไฟล์
- แตกตัวเลือก **`ลาป่วย`** ในหน้ายื่นคำขอลา (`LeaveFormModal.jsx`) และหน้าแก้ไขคำขอพิเศษ (`AdminEditLeaveModal.jsx`) เป็น:
  1. **`ลาป่วยมีใบรับรองแพทย์`** — **บังคับต้องแนบไฟล์** (รูปภาพหรือ PDF) หากไม่แนบจะไม่สามารถส่งคำขอได้ (กรณีแก้ไขใบลาเดิมที่มีไฟล์แนบอยู่แล้วถือว่ามีไฟล์ เว้นแต่กดลบไฟล์ออก)
  2. **`ลาป่วยไม่มีใบรับรองแพทย์`** — **ไม่บังคับแนบไฟล์** และตัดคำว่า `/ ใบรับรองแพทย์` ออกจากหัวข้อเป็น **`แนบไฟล์หลักฐาน (ถ้ามี)`**
- ทั้ง 2 ประเภทย่อย (รวมถึงรายการลาป่วยเดิมหากมี) ผูกรวมโควต้าเข้ากับ `user_policies.leave_type = 'ลาป่วย'` (มาตรฐาน 30 วัน) ทั้งการคำนวณยอดคงเหลือ, การหัก/คืนโควต้า (ยื่น/แก้ไข/ลบ/ปฏิเสธ/Admin แก้ไขหรือยกเลิก/ลบจากรายงาน) และการแสดงสรุปย่อยบนการ์ด `ลาป่วย` ใน `HomeDashboard.jsx`
- แยกไอคอนและโทนสีใน `LeaveTypeBadge.jsx` (`ลาป่วยมีใบรับรองแพทย์` สี Rose + ไอคอนเอกสาร / `ลาป่วยไม่มีใบรับรองแพทย์` สี Orange + ไอคอน HeartPulse)

### 2.2 Export Excel แยกประเภทลาป่วยชัดเจน
- **Sheet 1 (`รายงานการลา`):** คงลำดับคอลัมน์เดิมครบทั้ง 11 คอลัมน์ โดยคอลัมน์ `ประเภท` แยกเป็น `ลาป่วยมีใบรับรองแพทย์` และ `ลาป่วยไม่มีใบรับรองแพทย์` ชัดเจน
- **Sheet 2 (`สรุปวันลาแยกประเภท`):** เพิ่มชีตสรุปยอดรายพนักงาน แยกคอลัมน์ `ลาป่วยมีใบรับรองแพทย์ (วัน)`, `ลาป่วยไม่มีใบรับรองแพทย์ (วัน)`, `รวมลาป่วยทั้งหมด (วัน)`, `สิทธิ์ลาป่วยรวม (วัน)` และ `ลาป่วยคงเหลือ (วัน)` พร้อมประเภทการลาอื่นๆ และปรับความกว้างคอลัมน์อัตโนมัติ

### 2.3 ย้ายการกำหนดโควต้าวันลา + วันที่เริ่มมีสิทธิ์ลาพักร้อน เข้ามาจบในหน้าพนักงาน
- ในเมนู **พนักงาน & LINE** (`UsersPage.jsx` → `UserManagement.jsx`) ทั้ง Modal **เพิ่มพนักงานใหม่** และ **แก้ไขข้อมูลพนักงาน**:
  - รวมส่วนกำหนดโควต้าวันลาประจำปีไว้ในหน้าเดียว (เพิ่ม/แก้ไขตัวเลข inline/ลบ/ปุ่มลัด **เติมโควต้ามาตรฐาน**) กด **บันทึกข้อมูล** จบในครั้งเดียว
  - ออกแบบ Modal ด้วย `createPortal(..., document.body)` + มาตรฐาน iOS Safari (`100svh`, `items-start md:items-center`, Safe Area Insets, Fixed Header/Footer, Scroll เฉพาะ Body) ใช้งานได้สมบูรณ์ทั้งมือถือและคอมพิวเตอร์
- **วันที่เริ่มมีสิทธิ์ลาพักร้อน (`user_policies.effective_date`):**
  - เพิ่มช่องเลือก **วันที่เริ่มมีสิทธิ์ลาพักร้อน** (พร้อมปุ่มล้างวันที่; เว้นว่าง = ใช้สิทธิ์ได้ทันที) ในแถวโควต้า `ลาพักร้อน`
  - **กติกาตรวจสอบสิทธิ์ (`LeaveFormModal.jsx`):** พนักงานสามารถยื่นล่วงหน้าได้ แต่เฉพาะวันที่เริ่มลาต้องเป็นตั้งแต่วันที่เริ่มมีสิทธิ์เป็นต้นไป (`date_start >= effective_date`) หากเลือกวันก่อนวันที่กำหนด ระบบจะขึ้นแถบแจ้งเตือนสีแดง ปิดปุ่มส่งคำขอ และบล็อกการส่งคำขอ
  - แสดงวันที่เริ่มมีสิทธิ์บนการ์ด `ลาพักร้อน` ใน `HomeDashboard.jsx` และ `UserProfileModal.jsx`
- **ลดความซ้ำซ้อน (`SettingsPage.jsx`):** นำแท็บ **โควตาวันลา** ออกจากเมนู **ตั้งค่าระบบ** (เปลี่ยนแท็บเริ่มต้นเป็น **ประเภทการลา** และปรับหัวข้อเป็น **ตั้งค่าระบบ**)

### 2.4 แยกประวัติลาป่วยย้อนหลังปี 2026 (Backfill)
- รัน SQL แยกประวัติคำขอลาที่เป็น `ลาป่วย` ตั้งแต่ `2026-01-01` ทั้งหมด **122 รายการ** ตามการมีเอกสาร/ไฟล์แนบใน `public.attachments` (สำรองข้อมูลเดิมไว้แล้วก่อนรัน):
  - **`ลาป่วยมีใบรับรองแพทย์`:** **65 รายการ** (`Approved` 64 / `Pending` 1)
  - **`ลาป่วยไม่มีใบรับรองแพทย์`:** **57 รายการ** (`Approved` 54 / `Rejected` 3)
  - **`ลาป่วย` (เดิม) คงเหลือ:** **0 รายการ** (ไม่กระทบยอดโควต้าเดิม)

### 2.5 ปรับระบบรีเซ็ตขึ้นปีใหม่ให้คงเหลือ พ.ย.–ธ.ค. ของทุกปี (ไม่นำมาคิดโควต้า)
- **มีผลเฉพาะเมื่อ SuperAdmin กดปุ่มรีเซ็ตและพิมพ์คำยืนยันครบ 2 ขั้นตอนเท่านั้น**
- เมื่อกดปุ่ม **รีเซ็ตคำขอลาขึ้นปีใหม่ (LEV-0001)**:
  - ลบเฉพาะคำขอลาช่วง **มกราคม–ตุลาคม** (cascade ขั้นตอนอนุมัติและรายการไฟล์แนบที่เกี่ยวข้อง)
  - **คงเหลือคำขอลาเดือนพฤศจิกายน–ธันวาคมของทุกปีไว้** พร้อมประวัติอนุมัติและเอกสารแนบ โดยเติมปีนำหน้าเลขที่คำขอ (เช่น `2026-LEV-0846` รวมถึง `approval_steps.id` และ `attachments.id` โดยไม่เปลี่ยน `file_url`) และตั้ง `exclude_from_quota = true`
  - **รีเซ็ต/สร้างโควต้าปีใหม่เริ่มนับใหม่วันที่ 1 มกราคม (`used_days = 0`)** โดยคง **`max_days`** และ **`effective_date` (วันที่เริ่มมีสิทธิ์ลาพักร้อน)** ของพนักงานทุกคนไว้ครบถ้วน ไม่ต้องกำหนดใหม่
  - เลขที่คำขอลาใหม่ของปีใหม่ยังคงเริ่มที่ **`LEV-0001`**
- ฝั่ง Frontend (`HomeDashboard.jsx`, `LeaveFormModal.jsx`, `App.jsx`, `UserProfileModal.jsx`) คำนวณโควต้าเฉพาะปีโควต้าปัจจุบันและไม่นับรายการที่ `exclude_from_quota = true`
- **ปุ่มลบไฟล์เก่าใน Storage Bucket (`attachments`):** ปรับให้ตรวจสอบ `public.attachments` ก่อนลบ โดยลบเฉพาะ **Orphan files** (ไฟล์ของใบลา ม.ค.–ต.ค. ที่ถูกลบไปแล้ว) และ **เก็บรักษาไฟล์แนบของใบลา พ.ย.–ธ.ค. ที่ยังอยู่ในระบบไว้ครบ** พร้อมแสดงตัวเลขแยกในหน้า Danger Zone

---

## 3. รายการไฟล์ที่สร้างและแก้ไข

| ไฟล์ | ประเภท | รายละเอียด |
| :--- | :--- | :--- |
| `src/lib/leaveTypeUtils.js` | ไฟล์ใหม่ | Helper กลางสำหรับแยกลาป่วย 2 ประเภท, โควต้ารวม `ลาป่วย`, บังคับแนบไฟล์, ตรวจวันเริ่มสิทธิ์ลาพักร้อน (`effective_date`), และนับโควต้ารายปี (`exclude_from_quota`) |
| `src/lib/reportExport.js` | ไฟล์ใหม่ | ฟังก์ชันสร้างข้อมูล Export Excel 2 ชีต (`รายงานการลา` + `สรุปวันลาแยกประเภท`) และคำนวณความกว้างคอลัมน์ |
| `src/lib/userQuotaSync.js` | ไฟล์ใหม่ | Logic สร้างโควต้ามาตรฐาน, โหลดโควต้าปีปัจจุบัน, diff แผน Create/Update/Delete และซิงค์ state `userPolicies` |
| `src/components/ui/LeaveTypeBadge.jsx` | แก้ไข | แยกไอคอนและสีสำหรับ `ลาป่วยมีใบรับรองแพทย์` และ `ลาป่วยไม่มีใบรับรองแพทย์` |
| `src/components/LeaveFormModal.jsx` | แก้ไข | ตัวเลือกลาป่วย 2 ประเภท, โควต้ารวม 30 วัน, บังคับแนบไฟล์เมื่อมีใบรับรองฯ, ตัด `/ ใบรับรองแพทย์` เมื่อไม่มีใบรับรองฯ, ตรวจวันเริ่มสิทธิ์ลาพักร้อน, และนับโควต้าเฉพาะปีปัจจุบัน |
| `src/components/admin/AdminEditLeaveModal.jsx` | แก้ไข | รองรับตัวเลือก `ลาป่วยมีใบรับรองแพทย์` / `ลาป่วยไม่มีใบรับรองแพทย์` |
| `src/components/HomeDashboard.jsx` | แก้ไข | นับโควต้าเฉพาะปีโควต้าปัจจุบัน (ตัด `exclude_from_quota`), แสดงสรุปย่อยลาป่วยมี/ไม่มีใบรับรองฯ และแสดงวันเริ่มสิทธิ์ลาพักร้อน |
| `src/components/LeaveDetailsModal.jsx` | แก้ไข | จับคู่โควต้า `ลาป่วย` รวมสำหรับใบลาป่วยทั้ง 2 ประเภท |
| `src/components/ReportPage.jsx` | แก้ไข | เชื่อม Export Excel 2 ชีตผ่าน `src/lib/reportExport.js` |
| `src/components/UsersPage.jsx` | แก้ไข | ส่ง `setUserPolicies` ให้ `UserManagement` และปรับข้อความอธิบาย |
| `src/components/admin/UserManagement.jsx` | แก้ไข | รวมการกำหนดโควต้าวันลา + วันเริ่มสิทธิ์ลาพักร้อนไว้ใน Modal เพิ่ม/แก้ไขพนักงาน (iOS Safari Ready + Portal) |
| `src/components/admin/UserProfileModal.jsx` | แก้ไข | แสดงโควต้าเฉพาะปีล่าสุด, โควต้าลาป่วยรวม และวันเริ่มสิทธิ์ลาพักร้อน |
| `src/components/admin/PolicyManagement.jsx` | แก้ไข | รองรับโควต้าลาป่วยรวมและ `effective_date` (เก็บไว้เป็นไฟล์อ้างอิง ไม่ได้แสดงใน `SettingsPage`) |
| `src/components/SettingsPage.jsx` | แก้ไข | นำแท็บ `โควตาวันลา` ที่ซ้ำซ้อนออก, อัปเดต Danger Zone แสดงยอดลบ ม.ค.–ต.ค. vs เก็บ พ.ย.–ธ.ค. และยอดไฟล์ Storage (ทั้งหมด/เก็บไว้/พร้อมลบ) |
| `src/App.jsx` | แก้ไข | อัปเดตหัก/คืนโควต้าแบบ Shared Sick Leave + แยกตามปีโควต้า + ข้าม `exclude_from_quota`, ส่ง `setUserPolicies` ให้ `UsersPage`, และรีโหลดทั้ง `requests` + `userPolicies` หลังรีเซ็ต |
| `src/services/supabaseApi.js` | แก้ไข | รองรับ Shared Sick Leave, `effective_date`, `targetYear` ใน `updateUserPolicyUsedDays`, และ `getAttachmentStorageSummary()` / `purgeAttachmentStorageBucket()` แบบไม่ลบไฟล์ที่ยังผูกกับใบลา |
| `supabase_schema.sql` | แก้ไข | อัปเดต DDL อ้างอิงเพิ่ม `user_policies.effective_date` และ `leave_requests.exclude_from_quota` |
| `supabase/migrations/20261215_shared_sick_leave_refund.sql` | ไฟล์ใหม่ | อัปเดต `lms_delete_report_requests` รองรับคืนโควต้าลาป่วยรวม (ติดตั้งบน Supabase แล้ว) |
| `supabase/migrations/20261215_annual_leave_effective_date.sql` | ไฟล์ใหม่ | เพิ่มคอลัมน์ `public.user_policies.effective_date DATE` (ติดตั้งบน Supabase แล้ว) |
| `supabase/migrations/20261215_backfill_sick_leave_subtypes.sql` | ไฟล์ใหม่ | Backfill ประวัติลาป่วยปี 2026 จำนวน 122 รายการแยกตามไฟล์แนบ (รันบน Supabase แล้ว) |
| `supabase/migrations/20261215_annual_reset_retain_nov_dec.sql` | ไฟล์ใหม่ | เพิ่ม `leave_requests.exclude_from_quota`, FK `ON UPDATE CASCADE`, อัปเดต `lms_reset_leave_requests_for_new_year` และ `lms_delete_report_requests` (ติดตั้งบน Supabase แล้ว) |
| `tests/sick-leave-and-user-quota.test.cjs` | ไฟล์ใหม่ | Unit Tests ครอบคลุมลาป่วย 2 ประเภท, บังคับแนบไฟล์, Export Excel 2 ชีต, Inline User Quota Sync, วันเริ่มสิทธิ์ลาพักร้อน และการกัน พ.ย.–ธ.ค. ออกจากโควต้าปีใหม่ |
| `tests/annual-reset.test.cjs` | แก้ไข | เพิ่ม Test ยืนยันว่า Storage cleanup เก็บไฟล์แนบของใบลา พ.ย.–ธ.ค. ไว้และลบเฉพาะ orphan files |

---

## 4. ผลการตรวจสอบและทดสอบ

- ✅ **Automated Unit Tests:** `node --test tests/sick-leave-and-user-quota.test.cjs tests/report-delete.test.cjs tests/annual-reset.test.cjs tests/holiday-persistence.test.cjs` → **ผ่านครบ 26/26 tests**
- ✅ **Production Build & Deploy:** `npm run deploy` (`vite build` + `gh-pages -d dist`) → **Published สำเร็จ** (`index-Bo1ftPa-.js`)
- ✅ **Supabase Live Verification:**
  - `user_policies.effective_date` (`date`, nullable) พร้อมใช้งาน
  - `leave_requests.exclude_from_quota` (`boolean`, default `false`) พร้อมใช้งาน
  - FK `approval_steps_request_id_fkey` และ `attachments_request_id_fkey` เป็น `ON UPDATE CASCADE ON DELETE CASCADE`
  - ประวัติลาป่วยปี 2026 แยกครบ 122 รายการ (`ลาป่วยมีใบรับรองแพทย์` 65, `ลาป่วยไม่มีใบรับรองแพทย์` 57, `ลาป่วย` เดิม 0)
  - ฟังก์ชัน `lms_reset_leave_requests_for_new_year` และ `lms_delete_report_requests` อัปเดตและจำกัดสิทธิ์เฉพาะ `authenticated` (SuperAdmin) เรียบร้อย
- ✅ **User Acceptance Test (UAT):** พี่ต้นทดสอบการใช้งานจริงบน Production เรียบร้อยและยืนยันผ่านครบทุกฟังก์ชัน

---

## 5. คู่มือการใช้งานจริง (สำหรับ Admin / SuperAdmin)

1. **เพิ่ม/แก้ไขพนักงานพร้อมกำหนดโควต้าและวันเริ่มสิทธิ์ลาพักร้อน:**
   - เข้าเมนู **พนักงาน & LINE** → กด **เพิ่มพนักงานใหม่** หรือปุ่ม **แก้ไข** ของพนักงานเดิม
   - กรอก/แก้ไขข้อมูลพนักงาน และกำหนดโควต้าวันลาในส่วน **กำหนดโควต้าวันลา** ด้านล่างของหน้าต่างเดียวกัน (สามารถกด **เติมโควต้ามาตรฐาน** ได้ใน 1 คลิก)
   - ในแถว **`ลาพักร้อน`** สามารถเลือก **วันที่เริ่มมีสิทธิ์ลาพักร้อน** (หรือเว้นว่างหากให้ใช้สิทธิ์ได้ทันที) แล้วกด **บันทึกข้อมูล** จบในครั้งเดียว
2. **การรีเซ็ตระบบขึ้นปีใหม่ (ทำปีละ 1 ครั้ง หลังปิดยอดสิ้นปี / เช้าวันที่ 1 ม.ค.):**
   - แนะนำให้ **Export Excel** จากเมนู **รายงาน** สำรองเก็บไว้ก่อนเสมอ
   - เข้าเมนู **ตั้งค่าระบบ → ฐานข้อมูล → Danger Zone** (เฉพาะ SuperAdmin)
   - **ขั้นที่ 1:** ตรวจยอด **จะถูกลบ (ม.ค.–ต.ค.)** และ **คงเหลือไว้ (พ.ย.–ธ.ค.)** → กด **รีเซ็ตคำขอลาขึ้นปีใหม่ (LEV-0001)** → พิมพ์ `Reset เลขที่คำขอทั้งหมดเป็น LEV-0001` → ยืนยัน  
     *(ระบบจะเก็บใบลา พ.ย.–ธ.ค. ไว้เป็น `YYYY-LEV-xxxx` โดยไม่นำมาคิดโควต้า, รีเซ็ตโควต้าปีใหม่ `ใช้ไป = 0` โดยคง `max_days` และวันเริ่มสิทธิ์ลาพักร้อนเดิมไว้ครบ, และเริ่มเลขที่คำขอใหม่ที่ `LEV-0001`)*
   - **ขั้นที่ 2:** กด **ลบไฟล์เก่าใน Storage Bucket** → พิมพ์ `ลบไฟล์แนบทั้งหมดใน Storage` → ยืนยัน  
     *(ระบบจะลบเฉพาะไฟล์เก่าของใบลาที่ถูกลบไปแล้ว และเก็บรักษาไฟล์แนบของใบลา พ.ย.–ธ.ค. รวมถึงรูปโปรไฟล์ใน `avatars` ไว้ครบถ้วน)*
