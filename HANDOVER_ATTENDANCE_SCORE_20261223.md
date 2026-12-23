# ใบส่งต่องาน: ระบบคะแนนขาด ลา มาสาย และใบเตือน + เมนูบันทึก & รายงาน — 23 ธันวาคม 2026

> **โปรเจกต์:** Leave Management System (LMS — `smetaltech26/leave-management-system`)  
> **จัดทำโดย:** แอ๊น (Antigravity AI Assistant) ร่วมกับ พี่ต้น (P'Ton)  
> **สถานะ:** **บันทึกโค้ดลง Git Local แล้ว / ติดตั้ง SQL Migrations ครบ 5 ไฟล์บน Supabase แล้ว / ยังไม่ได้ Push และยังไม่ได้ Deploy GitHub Pages**

---

## 1. สภาพแวดล้อม & สถานะล่าสุด

- **Local Branch:** `main` (Commits: `952880e`, `a5fda72`, `dda909d` — **ยังไม่ push ขึ้น `origin/main` และยังไม่รัน `npm run deploy`**)
- **Supabase Project:** `jkndpfqefprfrnftqqxs`
- **Production Build ล่าสุดที่ผ่าน:** `dist/assets/index-BZDacfI8.js` (`4.69s`)
- **Automated Tests ล่าสุด:** **38/38 passed**
- **⚠️ ข้อควรจำก่อน Deploy Production:** ลบรายการทดสอบที่สร้างไว้ระหว่างลองบน `localhost` (เช่น รายการทดสอบของ `USER-002` ในตาราง `public.employee_discipline_records`) ออกก่อนใช้งานจริง

---

## 2. SQL Migrations ที่ติดตั้งบน Supabase จริงแล้ว

| ไฟล์ Migration | รายละเอียด | สถานะ |
| :--- | :--- | :--- |
| `supabase/migrations/20261223_attendance_discipline_records.sql` | สร้างตาราง `public.employee_discipline_records`, RLS Policies (พนักงานอ่านของตน, `Admin` อ่านทั้งหมด, เฉพาะ `SuperAdmin` เพิ่ม/แก้ไข/ลบได้), Trigger `updated_at`, และสิทธิ์เมนู `sidebarManu15` (`บันทึกมาสาย & ใบเตือน`) | ติดตั้งแล้ว + ทดสอบ RLS Matrix แบบ Rollback ผ่านครบ |
| `supabase/migrations/20261223_add_absent_discipline_type.sql` | ขยาย `record_type` CHECK constraint เป็น `('late', 'absent', 'verbal_warning', 'written_warning', 'suspension')` | ติดตั้งแล้ว + ยืนยัน constraint แล้ว |
| `supabase/migrations/20261223_discipline_attachments.sql` | เพิ่มคอลัมน์ `attachment_url TEXT NULL`, `attachment_name TEXT NULL` | ติดตั้งแล้ว + ยืนยันคอลัมน์แล้ว |
| `supabase/migrations/20261223_discipline_report_permission.sql` | เปลี่ยนชื่อ `sidebarManu5` เป็น `รายงานการลา` และเพิ่ม `sidebarManu16` (`รายงานขาด มาสาย ใบเตือน`: `SuperAdmin`/`Admin` เปิดเริ่มต้น) | ติดตั้งแล้ว + ยืนยันข้อมูลแล้ว |
| `supabase/migrations/20261223_discipline_day_period.sql` | เพิ่มคอลัมน์ `day_period TEXT NOT NULL DEFAULT 'Full' CHECK (day_period IN ('Full', 'Morning', 'Afternoon'))` รองรับขาดงานครึ่งวันเช้า/บ่าย | ติดตั้งแล้ว + ยืนยันคอลัมน์แล้ว |

---

## 3. สรุปฟีเจอร์และกฎธุรกิจที่ตกลงไว้

### 3.1 บล็อก Dashboard หน้าแรก: "คะแนนขาด ลา มาสาย และใบเตือน"
- วางต่อจากบล็อก **สิทธิ์วันลาคงเหลือประจำปี** (`HomeDashboard.jsx` → `AttendanceScoreSection.jsx`)
- รูปแบบ: **Score Ring Hero (วงแหวน SVG) + Breakdown Grid (8 หมวด)** พร้อม Pop-up **"ดูประวัติ & เกณฑ์คะแนน"**
- รอบคำนวณ: **`21/11/YYYY - 20/11/(YYYY+1)`** ตามเวลาไทย (`Asia/Bangkok`)
- นับเฉพาะใบลาสถานะ **`อนุมัติแล้ว (Approved)`** และ **ไม่ตัดใบลา `exclude_from_quota = true`** เพื่อให้ใบลาช่วง **21 พ.ย.–31 ธ.ค.** ยังคงถูกนับคะแนนแม้หลังรีเซ็ตขึ้นปีใหม่ *(โน้ตเรื่องรีเซ็ตเก็บไว้เฉพาะใน Danger Zone หน้าตั้งค่าระบบเท่านั้น)*
- เกณฑ์คะแนน (เต็ม `100`, ต่ำสุด `0` พร้อมแสดงยอดหักรวมจริง):
  - ลาป่วยมีใบรับรองแพทย์: **`ได้ 12 วัน`** / เกิน `-0.25`/วัน
  - ลาป่วยไม่มีใบรับรองแพทย์: `-0.50`/วัน
  - ลากิจทุกประเภท & ลาอื่นๆ (ยกเว้นลาพักร้อน, ลาคลอด, ลาบวช): `-0.75`/วัน
  - ขาดงาน: `-1`/วันทำงาน (**แบบ A**: ไม่หักซ้ำหากวันที่ทับซ้อนกับใบลา `ขาดงาน`)
  - มาสาย: `-0.25`/วัน
  - ใบเตือนด้วยวาจา: `-2`/ใบ
  - ใบเตือนด้วยลายลักษณ์อักษร: `-3`/ใบ
  - พักงาน: `-5`/ครั้ง (**แบบ A**: ไม่หักซ้ำหากวันที่ทับซ้อนกับใบลา `พักงาน`)
  - ลาพักร้อน / ลาคลอด / ลาบวช: `0`

### 3.2 เมนูใหม่ SuperAdmin: "บันทึกมาสาย & ใบเตือน"
- อยู่ต่อจากเมนู **พนักงาน & LINE** (`DisciplineManagementPage.jsx`, `DisciplineRecordModal.jsx`)
- การ์ดสรุป 5 ใบ, ค้นหา, ตัวกรอง (หน่วยงาน, ฝ่าย, รอบคะแนน, สถานะประวัติ), Pagination Desktop/Mobile
- Pop-up 5 แท็บ (`มาสาย`, `ขาดงาน`, `เตือนวาจา`, `เตือนลายลักษณ์ฯ`, `พักงาน`):
  - **บังคับกรอกสาเหตุ/รายละเอียดทุกประเภท**
  - กด **รับทราบ** หลังบันทึก/แก้ไขสำเร็จจะปิด Modal กลับหน้ารายชื่อทันที
  - กันลากเมาส์คลุมข้อความแล้วปล่อยนอกขอบทำให้ Modal ปิดเอง (`backdropMouseDownRef`)
  - ตั้ง `z-[100]` ให้กล่องแจ้งเตือน `ModalContext` (`z-[9999]`) ลอยทับด้านบนเสมอ และหยุดหมุนทันทีหลังเขียนฐานข้อมูลสำเร็จ
  - **`ขาดงาน` & `พักงาน`:** ตรวจวันหยุดตามปฏิทินการทำงาน (จ.–ส., เว้นวันอาทิตย์และวันหยุดประจำปีใน `holidays`) บล็อกวันเริ่ม/สิ้นสุดที่ตรงวันหยุด และแสดงจำนวนวันทำงานจริง
  - **แนบเอกสาร (ไม่บังคับ):** สำหรับ **เตือนด้วยวาจา / เตือนด้วยลายลักษณ์อักษร / พักงาน** (รูปภาพบีบอัด >300 KB หรือ PDF ≤10 MB) เก็บที่ `attachments/discipline/{userId}/...` พร้อมแสดงลิงก์ดูไฟล์ทั้งใน Modal บันทึก, หน้าแรก และหน้ารายงาน

### 3.3 Danger Zone (`SettingsPage.jsx`, `supabaseApi.js`)
- ปุ่มที่ 1 (**รีเซ็ตคำขอลาขึ้นปีใหม่**): เพิ่มโน้ตชัดเจนว่ายังคงนับใบลาช่วง **21 พ.ย.–31 ธ.ค.** และไม่ลบข้อมูล `employee_discipline_records`
- ปุ่มที่ 2 (**ลบไฟล์เก่าใน Storage Bucket**): เก็บรักษาไฟล์แนบของใบลา พ.ย.–ธ.ค. **และเอกสารแนบใบเตือน/พักงานเฉพาะเดือน พ.ย.–ธ.ค. (และปีใหม่)** ส่วนไฟล์แนบใบเตือน/พักงานช่วง **ม.ค.–ต.ค.** จะถูกลบเฉพาะไฟล์แนบพร้อมล้าง `attachment_url`/`attachment_name` ใน DB (ประวัติและคะแนนอยู่ครบ)

### 3.4 เมนูรายงาน & Export Excel จัดกึ่งกลาง
- เปลี่ยนชื่อเมนู `รายงาน` → **`รายงานการลา`** (`ReportPage.jsx`)
- เพิ่มเมนูใหม่ **`รายงานขาด มาสาย ใบเตือน`** (`DisciplineReportPage.jsx`, `disciplineReportExport.js`):
  - รวมรายการจาก `employee_discipline_records` + ใบลา `ขาดงาน`/`พักงาน` (`Approved`) ที่ไม่ทับซ้อนกัน
  - ค้นหา, กรองประเภท/ช่วงวันที่, ดูรายละเอียด/เอกสารแนบ, ลบรายตัว/ลบหลายรายการ (SuperAdmin เฉพาะรายการที่บันทึกในเมนูใหม่)
  - Export Excel 2 ชีต (`รายงานขาด มาสาย ใบเตือน` + `สรุปขาด มาสาย ใบเตือน`)
- **จัดกึ่งกลางทุกเซลล์:** เพิ่ม `buildCenteredXlsxBytes()` / `downloadCenteredWorkbook()` ใน `src/lib/reportExport.js` ใช้ `XLSX.CFB` จัด `horizontal="center" vertical="center"` ทุกเซลล์ + หัวตารางตัวหนา ใช้ร่วมกันทั้ง **รายงานการลา** และ **รายงานขาด มาสาย ใบเตือน**

### 3.5 การปรับปรุงเพิ่มเติมช่วงค่ำ (23 ธ.ค. 2026)
- **ขยายรูปโปรไฟล์ & Modal รายละเอียดในรายงานขาด มาสาย ใบเตือน (`a5fda72`):** ขยายกรอบเป็น `max-w-2xl rounded-[2rem]` รูปแบบ 2 คอลัมน์เหมือน `LeaveDetailsModal.jsx`, รูปโปรไฟล์วงกลมใหญ่ (`w-24 h-24 sm:w-28 sm:h-28`) และแสดงรูปตัวอย่างเอกสารแนบขนาดใหญ่คลิกเปิดแท็บใหม่ได้
- **ระบุช่วงเวลาเช้า/บ่ายสำหรับ `ขาดงาน 0.5 วัน` (`dda909d`):** รองรับทั้งรายการจากใบลาเดิม (เช่น `LEV-0740`) และรายการบันทึกใหม่ใน `DisciplineRecordModal` (ปุ่มเลือก `ทั้งวัน (1 วัน)` / `ครึ่งวันเช้า (0.5)` / `ครึ่งวันบ่าย (0.5)`) คำนวณหัก `-0.5 คะแนน` และแสดง `(เช้า)` / `(บ่าย)` ครบทุกหน้าและใน Excel Export

---

## 4. รายการไฟล์ที่สร้างและแก้ไข

- **ใหม่:**
  - `src/lib/attendanceScoreUtils.js`
  - `src/lib/disciplineReportExport.js`
  - `src/components/AttendanceScoreSection.jsx`
  - `src/components/DisciplineReportPage.jsx`
  - `src/components/admin/DisciplineManagementPage.jsx`
  - `src/components/admin/DisciplineRecordModal.jsx`
  - `supabase/migrations/20261223_attendance_discipline_records.sql`
  - `supabase/migrations/20261223_add_absent_discipline_type.sql`
  - `supabase/migrations/20261223_discipline_attachments.sql`
  - `supabase/migrations/20261223_discipline_report_permission.sql`
  - `supabase/migrations/20261223_discipline_day_period.sql`
  - `tests/attendance-score.test.cjs`
  - `HANDOVER_ATTENDANCE_SCORE_20261223.md`
- **แก้ไข:**
  - `src/App.jsx`, `src/components/HomeDashboard.jsx`, `src/components/Sidebar.jsx`, `src/components/SettingsPage.jsx`, `src/components/ReportPage.jsx`
  - `src/lib/reportExport.js`, `src/lib/permissions.json`, `src/services/supabaseApi.js`
  - `supabase_schema.sql`, `tests/annual-reset.test.cjs`, `SYSTEM_CHANGELOG.md`

---

## 5. ขั้นตอนเมื่อกลับมาทำต่อ / Deploy

1. ทดสอบ UI & Export เพิ่มเติมบน `localhost` ได้ด้วยคำสั่ง `npm run dev` (เปิด http://localhost:3000/leave-management-system/)
2. ลบรายการทดสอบใน `employee_discipline_records` ที่สร้างระหว่างทดสอบออก
3. เมื่อพี่ต้นอนุมัติพร้อม Deploy: `git push origin main` และ `npm run deploy`
