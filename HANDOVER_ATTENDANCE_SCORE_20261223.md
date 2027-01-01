# ใบส่งต่องาน: ระบบคะแนนขาด ลา มาสาย และใบเตือน + เมนูบันทึก & รายงาน — 23 ธ.ค. 2026 – 1 ม.ค. 2027

> **โปรเจกต์:** Leave Management System (LMS — `smetaltech26/leave-management-system`)  
> **จัดทำโดย:** แอ๊น (Antigravity AI Assistant) ร่วมกับ พี่ต้น (P'Ton)  
> **สถานะ:** **ติดตั้ง SQL Migrations ครบ 10 ไฟล์บน Supabase แล้ว / Push ขึ้น `origin/main` และ Deploy GitHub Pages เรียบร้อยแล้ว (1 ม.ค. 2027)**

---

## 1. สภาพแวดล้อม & สถานะล่าสุด

- **Local Branch:** `main` (Commits: `952880e`, `a5fda72`, `dda909d`, `af3364a`, `a01ce8c`, `b918181`, `1732bde`, `ab7a496`, `a2e3cc8`, `ab5968c`, `f1f585c`, `f5d1dad`, `506c1a3`, `64e096f`, `908003f`, `4ecde2a` + Commit Excel Date Export — **Push ขึ้น `origin/main` และ Deploy GitHub Pages แล้ว**)
- **Supabase Project:** `jkndpfqefprfrnftqqxs`
- **Production Build ล่าสุดที่ผ่าน:** `dist/assets/index-KZvMZG6V.js` (`4.60s`)
- **Automated Tests ล่าสุด:** **55/55 passed**
- **ข้อมูลทดสอบในฐานข้อมูล:** ตรวจแล้วว่าตาราง `public.employee_discipline_records` มี **0 แถว** (ไม่มีรายการทดสอบตกค้าง)

---

## 2. SQL Migrations ที่ติดตั้งบน Supabase จริงแล้ว

| ไฟล์ Migration | รายละเอียด | สถานะ |
| :--- | :--- | :--- |
| `supabase/migrations/20261223_attendance_discipline_records.sql` | สร้างตาราง `public.employee_discipline_records`, RLS Policies (พนักงานอ่านของตน, `Admin` อ่านทั้งหมด, เฉพาะ `SuperAdmin` เพิ่ม/แก้ไข/ลบได้), Trigger `updated_at`, และสิทธิ์เมนู `sidebarManu15` (`บันทึกมาสาย & ใบเตือน`) | ติดตั้งแล้ว + ทดสอบ RLS Matrix แบบ Rollback ผ่านครบ |
| `supabase/migrations/20261223_add_absent_discipline_type.sql` | ขยาย `record_type` CHECK constraint เป็น `('late', 'absent', 'verbal_warning', 'written_warning', 'suspension')` | ติดตั้งแล้ว + ยืนยัน constraint แล้ว |
| `supabase/migrations/20261223_discipline_attachments.sql` | เพิ่มคอลัมน์ `attachment_url TEXT NULL`, `attachment_name TEXT NULL` | ติดตั้งแล้ว + ยืนยันคอลัมน์แล้ว |
| `supabase/migrations/20261223_discipline_report_permission.sql` | เปลี่ยนชื่อ `sidebarManu5` เป็น `รายงานการลา` และเพิ่ม `sidebarManu16` (`รายงานขาด มาสาย ใบเตือน`: `SuperAdmin`/`Admin` เปิดเริ่มต้น) | ติดตั้งแล้ว + ยืนยันข้อมูลแล้ว |
| `supabase/migrations/20261223_discipline_day_period.sql` | เพิ่มคอลัมน์ `day_period TEXT NOT NULL DEFAULT 'Full' CHECK (day_period IN ('Full', 'Morning', 'Afternoon'))` รองรับขาดงานครึ่งวันเช้า/บ่าย | ติดตั้งแล้ว + ยืนยันคอลัมน์แล้ว |
| `supabase/migrations/20261224_annual_reset_retain_from_mar21.sql` | อัปเดต `lms_reset_leave_requests_for_new_year` ให้แปลงปี พ.ศ. (>2400), ลบเฉพาะใบลาก่อน `21/03/(targetYear - 1)`, เก็บ/archive ตั้งแต่ `21/03` เป็นต้นไป และเติมปีนำหน้าใบลาล่วงหน้าปีก่อนเพื่อให้รีสตาร์ต `LEV-0001` ได้ | ติดตั้งแล้ว + จำลอง Rollback บนข้อมูลจริงผ่านครบ |
| `supabase/migrations/20261224_annual_leave_report_permission.sql` | เพิ่มสิทธิ์เมนู `sidebarManu17` (`รายงานพักร้อนคงเหลือ`: `SuperAdmin: true`, อื่นๆ `false`) | ติดตั้งแล้ว + ยืนยันแถวแล้ว |
| `supabase/migrations/20261224_dashboard_score_visibility.sql` | เพิ่มสิทธิ์เปิด/ปิดการแสดงผล Dashboard คะแนน 2 บล็อกหน้าแรก (`dashboardScoreSalary`, `dashboardScoreBonus`: เปิดเริ่มต้น `true` ทุก Role) | ติดตั้งแล้ว + ยืนยันแถวแล้ว |
| `supabase/migrations/20261224_supabase_usage_rpc.sql` | เพิ่ม Read-only RPC `public.lms_get_supabase_usage()` ดึงขนาด DB & Storage (`attachments`/`avatars`) เฉพาะ `SuperAdmin`/`Admin` | ติดตั้งแล้ว + ทดสอบ RLS Matrix ผ่านครบ |
| `supabase/migrations/20270101_restore_2026_holidays.sql` | กู้คืนวันหยุดบริษัทฯ ปี 2026 ครบ 36 วัน (`19 นักขัตฤกษ์` + `17 วันหยุดบริษัทฯ`) แบบ `ON CONFLICT (date) DO NOTHING` โดยไม่กระทบ 36 วันของปี 2027 | ติดตั้งแล้ว + ยืนยันยอด `2026: 36` / `2027: 36` แล้ว |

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

### 3.6 การปรับปรุงเพิ่มเติมวันที่ 24 ธ.ค. 2026
- **UI & Typography Polish:** ขยาย Sidebar Desktop (`hover:w-72`, `text-[15px]`) ไม่ให้ชื่อเมนู `รายงานขาด มาสาย ใบเตือน` ถูกตัด, ขยายรูปโปรไฟล์ (`DisciplineManagementPage`: `w-14 h-14`, `ReportPage` & `DisciplineReportPage`: `w-16 h-16`), และขยายขนาดตัวอักษรทั้งตาราง/การ์ด `DisciplineReportPage` และ Modal ประวัติใน `AttendanceScoreSection`
- **Dashboard คะแนน 2 รอบ (Dual Compact Hero Cards + Expandable Detail):** เพิ่มรอบประเมินปรับเงินเดือน (`21/03/YYYY - 20/03/(YYYY+1)` — Indigo) คู่กับรอบโบนัส (`21/11/YYYY - 20/11/(YYYY+1)` — Amber/Gold) ในแถวเดียวกันแบบการ์ดคู่ซ้าย-ขวา แสดงเฉพาะหมวดที่ถูกหักจริง (Smart Summary Pills) + ปุ่มกดกางดูครบ 8 หมวดแยกอิสระ
- **Danger Zone Unified `21/03` Cutoff:** ทั้งปุ่มที่ 1 (DB reset) และปุ่มที่ 2 (Storage purge) ใช้เกณฑ์ลบ `<= 20/03/(targetYear - 1)` และเก็บ `>= 21/03/(targetYear - 1)` พร้อมแปลงปี พ.ศ. (`LEV-0838`: `2569-10-12` → `2026-LEV-0838`) และเติมปีนำหน้าใบลาล่วงหน้า (`LEV-1056`: `2027-01-06` → `2026-LEV-1056`, คง `exclude_from_quota = false`) — จำลองทดสอบ Rollback บน DB จริงผ่านครบ (ลบ 220, เก็บปีก่อน 798, `next_request_id = LEV-0001`, ข้อมูลจริง 1,019 แถวไม่ถูกแตะ)
- **Home History vs Report & Calendar:** หน้าแรกแสดงเฉพาะปีโควตาปัจจุบัน (`isRequestInCurrentHomeHistory`), ส่วน `ReportPage` (Export ได้ตั้งแต่ `21/03` จนกว่าจะกดลบ) และ `LeaveCalendar` แสดงข้อมูลทั้งหมดที่ยังไม่ถูกลบ
- **เมนูใหม่ SuperAdmin `รายงานพักร้อนคงเหลือ` (`sidebarManu17`):** ดึงเฉพาะพนักงานที่เหลือวันพักร้อน (`max_days > 0 && remainingDays > 0`), กรองปี/หน่วยงาน/แผนก/ค้นหา/เรียงลำดับ, รูป `64×64` Desktop/Mobile และ Export Excel 2 ชีตจัดกึ่งกลางทุกเซลล์
- **Checkbox เลือก Export รายบุคคลใน `รายงานพักร้อนคงเหลือ`:** เพิ่ม Checkbox หน้าชื่อทั้ง Desktop/Mobile, เลือกทั้งหมดครอบคลุมทุกหน้าตามตัวกรอง (`selectExportAnnualLeaveRows`), ปุ่มล้างที่เลือก และส่งออกเฉพาะคนที่เลือก (หรือทั้งหมดหากไม่ได้ติ๊กเลือก)
- **ปลดล็อกรอบ `21/11 - 20/11` ในหน้า `บันทึกมาสาย & ใบเตือน`:** เพิ่ม `getEmployeeAllDisciplineHistory()` แสดง/แก้ไข/ลบประวัติทุกวันที่ (ไม่จำกัดรอบโบนัส เช่น วันที่ `22/10/2026`) พร้อมแสดงคะแนนปัจจุบันทั้ง 2 รอบ (ปรับเงินเดือน + โบนัส) และยังคงตัดซ้ำ Option A ครบทุกหน้า
- **สวิตช์เปิด/ปิดการแสดงผล Dashboard คะแนน 2 บล็อกในเมนู `สิทธิการใช้งาน`:** เพิ่ม `dashboardScoreSalary` และ `dashboardScoreBonus` (`PermissionsPage.jsx`, `attendanceScoreUtils.js`, `AttendanceScoreSection.jsx`) พร้อมปุ่มเปิด/ซ่อนรายบล็อกและทั้ง 2 บล็อกในเมนู **สิทธิการใช้งาน** เพียงที่เดียว (ซ่อนเฉพาะการแสดงผลหน้าแรก การคำนวณคะแนนและรายงานยังทำงานตามปกติ 100%)
- **แสดงโควต้าพื้นที่ Supabase Free Plan ในหน้า `ตั้งค่าระบบ → ฐานข้อมูล` (`a2e3cc8`):** เพิ่ม `20261224_supabase_usage_rpc.sql`, `supabaseUsageUtils.js`, `fetchSupabaseUsage()` และการ์ดคู่แสดงยอดใช้ไป / โควต้า (`500 MB` DB, `1 GB` Storage) / คงเหลือ / Progress Bar แยกยอด `attachments` กับ `avatars` พร้อมปุ่มรีเฟรชและอัปเดตอัตโนมัติหลังใช้งาน Danger Zone
- **ล็อกหน้า `รายงานพักร้อนคงเหลือ` ให้แสดงเฉพาะปีโควตาปัจจุบัน (`ab5968c`):** เพิ่ม `getCurrentAnnualLeaveReportYear()`, เอา Dropdown เลือกปีเก่าออก และแสดงป้าย `ปี YYYY` แบบอ่านอย่างเดียวข้างหัวข้อ เพื่อไม่ให้สับสนกับข้อมูลปีเก่าที่ถูกลบบางส่วนหลังรีเซ็ตขึ้นปีใหม่

### 3.7 การปรับปรุงเพิ่มเติมวันที่ 25 ธ.ค. 2026
- **ปุ่ม `ดาวน์โหลดเอกสารทั้งหมด (.zip)` ใน Danger Zone ข้อ 2 (`f5d1dad`):** (`zipArchiveUtils.js`, `attachmentBackup.js`, `supabaseApi.js`, `SettingsPage.jsx`, `tests/zip-archive.test.cjs`)
  - สร้างไฟล์ `.zip` ด้วย Zero-dependency PKZIP `STORE` (Method `0`) + CRC-32 + UTF-8 flag `0x0800` รองรับชื่อไฟล์ภาษาไทยและแตกไฟล์บน Windows/macOS ได้ปกติ
  - ดาวน์โหลดขนานครั้งละ 4 ไฟล์ พร้อม Retry 1 ครั้ง, แถบความคืบหน้า, ปุ่มยกเลิก และล็อกปุ่มลบชั่วคราวระหว่างกำลังดาวน์โหลด
  - แยกโฟลเดอร์ภายใน `LMS_attachments_backup_YYYY-MM-DD.zip` เป็น `01_เอกสารที่ผูกกับใบลา-ใบเตือน/` และ `02_ไฟล์เก่าพร้อมลบ/` พร้อม `00_สารบัญเอกสารแนบ.csv` (UTF-8 BOM)
  - ผ่านการทดสอบแตกไฟล์จริงด้วย Windows `.NET ZipFile::ExtractToDirectory`

### 3.8 การปรับปรุงเพิ่มเติมวันที่ 1 ม.ค. 2027
- **ปรับแถบ “ไม่หักคะแนน” (`64e096f`, `AttendanceScoreSection.jsx`):** นำตัวเลข `X วัน` ออกจากแถบ `ไม่หักคะแนน: ลาพักร้อน · ลาคลอด · ลาบวช` เพื่อป้องกันพนักงานเข้าใจผิดว่าลาได้เท่านั้น
- **กู้คืนวันหยุดปี `2026` ครบ 36 วัน + แยกปี & ล็อกวันหยุดปีเก่าอัตโนมัติ (`908003f`, `20270101_restore_2026_holidays.sql`, `HolidayManagement.jsx`, `holiday-persistence.test.cjs`):**
  - กู้คืนวันหยุดปี `2026` จากโปสเตอร์ประกาศทางการครบ **36 วัน** (`19 นักขัตฤกษ์` + `17 วันหยุดบริษัทฯ`) โดยไม่กระทบวันหยุดปี `2027` (`36 วัน`) รวมทั้งหมด **`72 วัน`** ใน `public.holidays`
  - เพิ่ม Dropdown เลือกปี (เปิดมาแสดงปีปัจจุบัน), ล็อกปีที่ผ่านมาแล้วอัตโนมัติ (`🔒` ปิดเพิ่ม/แก้ไข/ลบ พร้อมปุ่ม **`ปลดล็อกชั่วคราว`** / **`ล็อกกลับ`**) และปุ่ม **`คัดลอกวันหยุดจากปีก่อน`** สำหรับปีใหม่ที่ยังว่างอยู่
  - อัปเดตชุดทดสอบ `tests/holiday-persistence.test.cjs` ให้ใช้ปีแบบไดนามิกและทดสอบการล็อก/ปลดล็อกปีเก่าครบถ้วน
- **ส่งออกวันที่ใน Excel เป็นชนิด Date แท้ครบทั้ง 3 รายงาน (`reportExport.js`, `attendance-score.test.cjs`, `annual-leave-report.test.cjs`):** เพิ่ม `parseExcelDateSerial()` และอัปเกรด `buildCenteredXlsxBytes()` ให้แปลงคอลัมน์วันที่ (`วันที่เริ่ม`, `วันที่สิ้นสุด`, `วันที่เริ่มมีสิทธิ์`) เป็น Excel 1900 Date Serial พร้อม Format `dd/mm/yyyy` กึ่งกลาง (รองรับ พ.ศ. และอธิกสุรทิน) เพื่อให้ Excel แสดง `Date Filters` แยก **ปี → เดือน → วัน** ได้ทันที

---

## 4. รายการไฟล์ที่สร้างและแก้ไข

- **ใหม่:**
  - `src/lib/attendanceScoreUtils.js`
  - `src/lib/disciplineReportExport.js`
  - `src/lib/annualLeaveReportExport.js`
  - `src/lib/supabaseUsageUtils.js`
  - `src/lib/zipArchiveUtils.js`
  - `src/lib/attachmentBackup.js`
  - `src/components/AttendanceScoreSection.jsx`
  - `src/components/DisciplineReportPage.jsx`
  - `src/components/AnnualLeaveReportPage.jsx`
  - `src/components/admin/DisciplineManagementPage.jsx`
  - `src/components/admin/DisciplineRecordModal.jsx`
  - `supabase/migrations/20261223_attendance_discipline_records.sql`
  - `supabase/migrations/20261223_add_absent_discipline_type.sql`
  - `supabase/migrations/20261223_discipline_attachments.sql`
  - `supabase/migrations/20261223_discipline_report_permission.sql`
  - `supabase/migrations/20261223_discipline_day_period.sql`
  - `supabase/migrations/20261224_annual_reset_retain_from_mar21.sql`
  - `supabase/migrations/20261224_annual_leave_report_permission.sql`
  - `supabase/migrations/20261224_dashboard_score_visibility.sql`
  - `supabase/migrations/20261224_supabase_usage_rpc.sql`
  - `supabase/migrations/20270101_restore_2026_holidays.sql`
  - `tests/attendance-score.test.cjs`
  - `tests/annual-leave-report.test.cjs`
  - `tests/supabase-usage.test.cjs`
  - `tests/zip-archive.test.cjs`
  - `HANDOVER_ATTENDANCE_SCORE_20261223.md`
- **แก้ไข:**
  - `src/App.jsx`, `src/components/HomeDashboard.jsx`, `src/components/Sidebar.jsx`, `src/components/SettingsPage.jsx`, `src/components/ReportPage.jsx`, `src/components/admin/PermissionsPage.jsx`, `src/components/admin/HolidayManagement.jsx`
  - `src/lib/reportExport.js`, `src/lib/leaveTypeUtils.js`, `src/lib/permissions.json`, `src/services/supabaseApi.js`
  - `supabase_schema.sql`, `tests/annual-reset.test.cjs`, `tests/sick-leave-and-user-quota.test.cjs`, `tests/holiday-persistence.test.cjs`, `SYSTEM_CHANGELOG.md`

---

## 5. สถานะการ Deploy

1. ตรวจแล้วว่า `employee_discipline_records` มี **0 แถว** (ไม่มีรายการทดสอบตกค้าง)
2. ผ่านการตรวจสอบ Regression เทียบ `origin/main`, Unit Tests **55/55 passed** และ `npm run build` สำเร็จ (`dist/assets/index-KZvMZG6V.js`)
3. Push `main` ขึ้น `origin/main` และ Deploy ขึ้น GitHub Pages (`https://smetaltech26.github.io/leave-management-system/`) เรียบร้อยแล้วเมื่อ 1 ม.ค. 2027
