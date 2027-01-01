# 📘 ระบบลางานออนไลน์ (Leave Management System - S Metal Tech)
## 📝 เอกสารประวัติการพัฒนา สถาปัตยกรรมระบบ และบันทึกการแก้ไข (System Changelog & Architecture)

> **บันทึกข้อมูลล่าสุดเมื่อ:** 1 มกราคม 2027 (กู้คืนวันหยุดปี 2026 ครบ 36 วัน, เพิ่มตัวเลือกแยกปี & ล็อกวันหยุดปีเก่าอัตโนมัติพร้อมปุ่มคัดลอกปีใหม่ และนำตัวเลขวันออกจากแถบไม่หักคะแนน — **Deploy Production แล้ว 1 ม.ค. 2027**)<br>
> **จัดทำโดย:** แอ๊น (Antigravity AI Assistant) ร่วมกับ พี่ต้น (P'Ton)  
> **สำหรับ:** พี่ต้น, น้องจ๊ะ (Codex), น้องแอ๊น (Antigravity) และทีมพัฒนาในอนาคต<br>
> **อัปเดตบันทึกหน้า Login โดย:** จ๊ะ (Codex) วันที่ 9 พฤศจิกายน 2026<br>
> **อัปเดตบันทึกความปลอดภัย LINE โดย:** แอ๊น (Antigravity) วันที่ 19 พฤศจิกายน 2026<br>
> **อัปเดตบันทึกรีเซ็ตขึ้นปีใหม่โดย:** แอ๊น (Antigravity) วันที่ 23 พฤศจิกายน 2026<br>
> **อัปเดตบันทึกลาป่วย 2 ประเภท โควต้าในหน้าพนักงาน & รีเซ็ตเก็บ พ.ย.–ธ.ค. โดย:** แอ๊น (Antigravity) วันที่ 15 ธันวาคม 2026<br>
> **อัปเดตบันทึกระบบคะแนนขาด ลา มาสาย & ใบเตือน (Local) โดย:** แอ๊น (Antigravity) วันที่ 23 ธันวาคม 2026<br>
> **อัปเดตบันทึกรอบปรับเงินเดือน, Danger Zone 21 มี.ค., เมนูรายงานพักร้อนคงเหลือ & รีดีไซน์ Dashboard (Local) โดย:** แอ๊น (Antigravity) วันที่ 24 ธันวาคม 2026

---

## 🏛️ 1. สถาปัตยกรรมระบบโดยรวม (System Architecture)

- **Frontend:** React 18 + Vite, Tailwind CSS, Lucide Icons, Canvas Image Compression
- **Backend & Database:** Supabase (PostgreSQL 15), Supabase Auth (Bcrypt Encrypted), Supabase Storage
- **Hosting / Deploy:** GitHub Pages (`gh-pages`)
- **Production URL:** [https://smetaltech26.github.io/leave-management-system/](https://smetaltech26.github.io/leave-management-system/)
- **Repository:** `https://github.com/smetaltech26/leave-management-system.git`

---

## 🗄️ 2. โครงสร้างฐานข้อมูล (Database Schema)

| ตาราง (Table) | หน้าที่ / ข้อมูลที่จัดเก็บ | หมายเหตุ / ความปลอดภัย |
| :--- | :--- | :--- |
| `public.users` | ข้อมูลโปรไฟล์พนักงาน (UID, Email, Fullname, Role, แผนก, รูป) | **ไม่มีการเก็บรหัสผ่าน (password_hash = NULL)** |
| `auth.users` | ข้อมูลบัญชีความปลอดภัยของ Supabase Auth | จัดเก็บและเข้ารหัสรหัสผ่านด้วย `bcrypt` |
| `public.user_policies` | โควตาวันลาของพนักงานแต่ละคนในแต่ละปี + `effective_date` (วันเริ่มมีสิทธิ์ลาพักร้อน) | มี Unique Key `(user_id, leave_type, year)`, โควต้า `ลาป่วย` ใช้ร่วมกันทั้งมี/ไม่มีใบรับรองแพทย์ |
| `public.leave_requests` | ข้อมูลคำขอลางาน (รหัส `LEV-XXXX`, วันที่, ประเภท, สถานะ, `exclude_from_quota`) | ใบลา พ.ย.–ธ.ค. ที่เก็บไว้หลังรีเซ็ตจะเติมปีนำหน้า (เช่น `2026-LEV-0846`) และตั้ง `exclude_from_quota = true` |
| `public.approval_steps` | ขั้นตอนการอนุมัติ 3 ลำดับ (หัวหน้า -> ผู้จัดการ -> HR) | เก็บประวัติและ Comment ของผู้อนุมัติแต่ละท่าน |
| `public.attachments` | ไฟล์แนบเอกสารใบลา | เก็บใน Supabase Storage Bucket `attachments` |
| `public.agencies` / `departments` | ข้อมูลฝ่าย และ แผนก ขององค์กร | |
| `public.leave_types` | ประเภทการลา 9 ประเภท (ลาป่วย, ลาพักร้อน, ลากิจ ฯลฯ) | |
| `public.holidays` | วันหยุดประจำปีของบริษัท | |
| `public.employee_discipline_records` | บันทึกมาสาย, ขาดงาน, ใบเตือนด้วยวาจา, ใบเตือนด้วยลายลักษณ์อักษร และพักงาน (+ `attachment_url`, `attachment_name`) | RLS เข้มงวด: พนักงานอ่านได้เฉพาะของตน, `Admin` อ่านทั้งหมด, เฉพาะ `SuperAdmin` เพิ่ม/แก้ไข/ลบได้ |

---

## 📋 3. ประวัติการพัฒนาและเวอร์ชันสำคัญ (Changelog History)

### 🔹 Version 2.0.0: ไมเกรตระบบจาก Google Sheets สู่ Supabase
- ย้ายฐานข้อมูลจาก Google Sheets และ Google Apps Script เดิมมาเป็น Supabase PostgreSQL และ React Vite
- ย้ายรูปโปรไฟล์และไฟล์แนบทั้งหมดเข้าสู่ Supabase Storage

### 🔹 Version 2.1.0-stable: ระบบ RLS, อนุมัติ 3 ขั้นตอน และโควตาเริ่มต้น
- **Row Level Security (RLS):** พนักงานเห็นเฉพาะข้อมูลตนเอง ผู้อนุมัติเห็นเฉพาะใบลาที่ต้องอนุมัติ
- **Atomic LEV ID (`get_next_leave_request_id`):** ฟังก์ชันสร้างรหัสใบลา `LEV-XXXX` แบบปลอดภัย ไม่ชนกับเลขของคนเก่า
- **3-Step Approval Workflow:** แสดง Comment ของผู้อนุมัติแต่ละท่านใต้ป้ายชื่อใน Approval Chain
- **Admin User Management:**
  - เพิ่ม/แก้ไข/ลบพนักงานผ่านหน้าเว็บได้โดยตรง
  - รันรหัส `USER-XXX` ต่อจากเลขสูงสุดเสมอ
  - กำหนดโควตาวันลาเริ่มต้นของพนักงานใหม่เป็น **0 วันทุกประเภท** (ให้ Admin กำหนดเอง)
  - จัดเรียงรหัสพนักงานตามตัวเลข (`USER-001` -> คนล่าสุด)
- **iOS Safari Modal Standard:** ปรับปรุง Modal ทั้งระบบด้วยมาตรฐาน `100svh`, `items-start`, `min-h-0` ไม่ถูก Safari Toolbar บดบัง

### 🔹 Version 2.2.0-security-fix: ปิดช่องโหว่รหัสผ่านหลุดสู่หน้าบ้าน (Critical Security Patch)
- **Whitelist Query Columns:** แก้ไข `fetchAllUsers()`, `fetchCurrentUserProfile()` และ `LoginPage` ให้ดึงเฉพาะคอลัมน์ที่จำเป็นเท่านั้น ตัดคอลัมน์ `password_hash` ออกจากการส่งข้อมูลสู่ Frontend 100%
- **Database Sanitization:** ปรับ `password_hash` ใน `public.users` เป็น `NULL` ทั้งหมด (รหัสผ่านจริงถูกเข้ารหัส `bcrypt` เก็บใน `auth.users` อย่างปลอดภัย)
- **Edit User UX:** หน้าต่างแก้ไขพนักงาน ปรับช่องรหัสผ่านเป็น `type="password"` และเว้นว่างไว้เป็นค่าเริ่มต้น พร้อมข้อความเงา *"เว้นว่างไว้หากไม่เปลี่ยนรหัส"* หากกรอกใหม่จะรีเซ็ตผ่าน `auth.users` แบบ Real-time ทันที

### 🔹 Version 2.3.0-protected-admin: ล็อคบัญชี SuperAdmin หลัก & บังคับรหัส 6 หลักสำหรับพนักงานใหม่
- **Protect Root Admins (`USER-002`, `USER-004`):**
  - ฝั่งหน้าบ้าน: เปลี่ยนปุ่มลบ (ถังขยะ) เป็น **ไอคอนกุญแจล็อค (Lock)** สีเทา พร้อม Tooltip แจ้งเตือน ไม่สามารถกดลบได้ แต่ยังกดดูและแก้ไขข้อมูลได้ตามปกติ
  - ฝั่งหลังบ้าน: เพิ่มเงื่อนไขใน SQL Function `admin_delete_user_account` บล็อกการลบ `USER-002` และ `USER-004` ระดับฐานข้อมูล 100%
- **Enforce 6-Digit Password for New Users:**
  - พนักงานใหม่ถูกบังคับให้ตั้งรหัสผ่าน **อย่างน้อย 6 หลัก** เสมอ พร้อม Placeholder *"กำหนดรหัสผ่านอย่างน้อย 6 หลัก"*
  - พนักงานเก่าสามารถใช้รหัสเดิม (4 หลัก) ต่อไปได้ตามปกติโดยไม่ต้องเปลี่ยน

### 🔹 Version 2.4.0-mobile-preview: ระบบพรีวิวไฟล์แยกประเภท, In-App Lightbox และบีบอัดรูปถ่ายเอกสาร
- **Distinct Previews:** แยกการแสดงผลตัวอย่างไฟล์ระหว่าง รูปภาพ (Image Thumbnail) และ ไฟล์ PDF (PDF Badge สีแดง) สวยงามชัดเจน
- **In-App Lightbox Image Viewer:** ดูรูปเอกสารแนบในป๊อปอัปภายในเว็บ ไม่หลุดหน้า ไม่รีโหลด พร้อมระบบ ซูมภาพ (Zoom In/Out สูงสุด 400%), หมุนภาพ 90°, เลื่อนภาพ (Drag & Pan) และ Mouse Wheel Zoom
- **Smart Canvas Compression:** บีบอัดรูปถ่ายเอกสาร/ใบรับรองแพทย์จากมือถือ (5–15 MB) ให้เหลือ ~200–400 KB ความละเอียดสูง 1800px คมชัดอ่านตัวหนังสือออก 100% ส่งไวใน 1 วินาที
- **Edit Leave Attachment:** ฟังก์ชัน `updateLeaveRequest` รองรับการอัปโหลดไฟล์แนบเพิ่มย้อนหลัง (เมื่อยังไม่มีผู้อนุมัติ Step 1 ดำเนินการ)

### 🔹 Version 2.5.0-android-stability: ปรับปรุงความเสถียรบน Android และระบบ State Guard ฟอร์มใบลา
- **Native Overlay File Picker:** ปรับช่องแนบไฟล์เป็น `opacity-0` วางทับปุ่ม แก้ปัญหา Android Chrome และ LINE In-App Browser บล็อกอีเวนต์การอัปโหลด
- **Auth Window Focus Guard:** ป้องกัน Supabase Auth `onAuthStateChange` ดึงข้อมูลซ้ำตอนสลับกลับมาจากกล้อง/แกลเลอรี ซึ่งเคยเป็นสาเหตุให้หน้าจอกระพริบรีโหลด
- **Form State Guard (`isInitializedRef`):** ล็อคฟอร์มใบลาไม่ให้ล้างค่ารูปหรือข้อมูลทิ้งขณะเปิดใช้งาน
- **Clean Slate Approvers:** ปรับฟอร์มยื่นใบลาใหม่ให้เริ่มต้นเป็นค่าว่างเปล่า 100% เพื่อให้พนักงานเลือกผู้อนุมัติ 3 ท่านใหม่ทุกครั้งอย่างถูกต้อง

### 🔹 Version 2.6.0-quota-search: รองรับโควตาทศนิยม (0.5 วัน) และระบบค้นหาคำขออนุมัติลางาน
- **Decimal Quota Support (`step="any"`):** ปลดล็อคช่องกรอกตัวเลขในหน้าต่างแก้ไขโควตาวันลา (`PolicyManagement.jsx`) ให้รองรับการกรอกและคำนวณทศนิยม เช่น `0.5`, `1.5`, `25.5` วัน
- **Multi-field Search on Approval Page (`ApprovalPage.jsx`):**
  - เพิ่มแถบค้นหาและปุ่มค้นหาในหน้าการอนุมัติคำขอลางาน
  - รองรับการค้นหาจาก: **ชื่อ - นามสกุล, รหัสพนักงาน, เลขที่คำขอ (`LEV-xxxx`), แผนก/สังกัด, และประเภทการลา**
  - กรองผลลัพธ์แบบเรียลไทม์ (Live Search) พร้อมปุ่มล้างคำค้นหา และคำนวณ Pagination ตามจำนวนที่ค้นพบอัตโนมัติ

### 🔹 Version 2.7.0-dark-mode-glow: ปรับดีไซน์ช่องค้นหาให้กะทัดรัด & ธีมปุ่ม Soft Glass Glow ในโหมดมืด
- **Compact Approval Search Bar (`ApprovalPage.jsx`):**
  - ปรับขนาดความกว้างของช่องค้นหาในหน้าการอนุมัติคำขอลางานให้สั้นลงเหลือครึ่งหนึ่ง (`w-1/2` / `max-w-lg`) บนหน้าจอคอมพิวเตอร์ (Desktop) แบบเดียวกับระบบอนุมัติ OT สวยงามกะทัดรัด
- **Dark Mode Soft Glass Glow UI Harmonization:**
  - ปรับเปลี่ยนปุ่ม Action, ปุ่มบันทึก, ปุ่มเพิ่มข้อมูล และแท็บเมนูทั้งหมดในโหมดมืด (Dark Mode) จากสีทึบสว่างจ้า มาเป็นสไตล์ **กระจกเรืองแสงโปร่งแสง (Soft Glass Glow)** ละมุนตา ไม่แยงตา กลืนกับพื้นหลังมืดอย่างพรีเมียม
  - ครอบคลุมจุดสำคัญทั่วทั้งระบบ:
    - 🔍 ปุ่มค้นหา และ แท็บคำขอในหน้า `ApprovalPage.jsx`
    - 🛡️ ปุ่มเพิ่มสิทธิ์ และ ปุ่มบันทึกใน Modal โควตาวันลา `PolicyManagement.jsx`
    - ⚙️ แท็บเมนูย่อย และ ปุ่มบันทึกสิทธิ์ในหน้า `PermissionsPage.jsx`
    - 📝 ปุ่มบันทึกวันลาในหน้าต่างแก้ไขคำขอพิเศษ `AdminEditLeaveModal.jsx`
    - 👤 ปุ่มเพิ่มพนักงาน และ ปุ่มบันทึกข้อมูลในหน้า `UserManagement.jsx`
    - 🏷️ ปุ่มเพิ่มและบันทึกข้อมูลในหน้า `LeaveTypeManagement.jsx`, `HolidayManagement.jsx`, `AgencyManagement.jsx`, และ `DepartmentManagement.jsx`

### 🔹 Version 2.8.0-approval-attachments: ระบบแสดงลิงก์เอกสารแนบในหน้ารออนุมัติและดำเนินการแล้ว (`ApprovalPage.jsx`)
- **Attachment Links on Approval Cards:**
  - แสดงรายการเอกสารแนบบนการ์ดคำขอ ทั้งในแท็บ **"รอการอนุมัติ"** (Pending) และ **"ดำเนินการแล้ว"** (Completed) โดยอัตโนมัติเมื่อคำขอดังกล่าวมีไฟล์แนบ
  - ดีไซน์เป็นปุ่ม Badge กะทัดรัด พร้อมชื่อไฟล์ ไอคอนแยกตามประเภทไฟล์ (🖼️ รูปภาพ / 📄 PDF) และไอคอนดูตัวอย่าง (Eye)
- **Attachment Section in Approval Modal:**
  - เพิ่มกล่องแสดงรายการเอกสารแนบในป๊อปอัปพิจารณาอนุมัติคำขอ เพื่อให้ผู้อนุมัติตรวจสอบหลักฐานได้ทันทีก่อนกดยืนยันอนุมัติหรือปฏิเสธ
- **Interactive In-App Lightbox Viewer:**
  - ดูรูปภาพขนาดใหญ่ได้ในแอปโดยตรง รองรับ Zoom In/Out, Rotate 90°, Pan/Drag เลื่อนภาพ และเปิดในแท็บใหม่
  - ไฟล์ PDF และเอกสารอื่นๆ สามารถคลิกเปิดดูไฟล์ในแท็บใหม่ได้อย่างปลอดภัย

### 🔹 Version 2.9.0-calendar-current-month: ปรับปรุงปฏิทินให้เปิดมาเป็นเดือนปัจจุบันและเพิ่มปุ่มลัด (`LeaveCalendar.jsx`)
- **Dynamic Current Month Detection:**
  - แก้ไขปัญหาปฏิทินค้างอยู่ที่เดือนสิงหาคม 2026 โดยเปลี่ยน State เริ่มต้น (`currentMonth`) ให้คำนวณเดือนและปีปัจจุบันตามวันเวลาจริงของเครื่องผู้ใช้โดยอัตโนมัติ
- **Quick Jump "เดือนปัจจุบัน" Button:**
  - เพิ่มปุ่มลัดรูปปฏิทิน 📅 ตรงแถบหัวข้อของหน้าปฏิทินการลา เพื่อให้ผู้ใช้สามารถกดกลับมาที่เดือนปัจจุบันได้ทันทีอย่างรวดเร็วหลังจากการเลื่อนดูเดือนอื่นๆ

### 🔹 Version 2.10.0-outlook-email-template: ปรับปรุง HTML Template อีเมลแจ้งเตือนให้เข้ากับ Microsoft Outlook Desktop 100%
- **Outlook Typography & Font Stack (`'Segoe UI', Tahoma, Arial, 'Sarabun', sans-serif`):**
  - แก้ไขปัญหาฟอนต์ภาษาไทยและอังกฤษใน Microsoft Outlook บน Windows ที่เคยตกหล่นไปเป็นฟอนต์ Serif (Times New Roman) ขนาดเล็กและอ่านยาก
  - กำหนดฟอนต์มาตรฐานระบบ Windows `'Segoe UI'` และ `'Tahoma'` พร้อม MSO Conditional Styling ช่วยให้อ่านง่าย คมชัด เรียบร้อย
- **Structured 2-Column Table แทน `<ul>`/`<li>`:**
  - กำจัดปัญหาเครื่องหมาย Bullet จุดดำ (•) ที่ Outlook มักบังคับแสดงแม้จะใส่ `list-style: none`
  - เปลี่ยนมาใช้โครงสร้างตาราง 2 คอลัมน์ (หัวข้อชิดซ้าย-ค่าข้อมูลชิดขวา) จัดระเบียบข้อความให้อ่านง่าย ชัดเจน สวยงามเท่ากันทุกหน้าจอ
- **Outlook Bulletproof Button & Container Constraint:**
  - ปรับกล่องข้อความหลักให้ครอบด้วย MSO Conditional Table กว้างไม่เกิน `600px` ป้องกันการขยายตัวเต็มหน้าจอบน Outlook Desktop
  - ปรับปุ่ม **"เข้าสู่ระบบ"** และ **"ตรวจสอบประวัติการลาของคุณ"** เป็น Table-based Button พร้อม Padding สีน้ำเงินคมชัด ไม่หดตัว ไม่แตก และกดง่าย
- **Content Integrity 100%:**
  - คงเนื้อหา, ตัวแปร, และข้อความแจ้งเตือนเดิมในทุกๆ ขั้นตอน (Step 1, Step ถัดไป, อนุมัติแล้ว, ไม่อนุมัติ) ไว้อย่างสมบูรณ์แบบตามที่พี่ต้นต้องการ

### 🔹 Version 2.11.0-reject-cascade-workflow: แก้ไขและรับประกันสถานะ Rejected ทุกขั้นตอนการอนุมัติ (Fix Step 3 Pending)
- **สืบสวนหาสาเหตุของปัญหา (Root Cause Analysis):**
  - จากกรณีคำขอลา `LEV-0706` ที่ผู้อนุมัติ Step 2 (คุณพงษ์ศักดิ์ บุนนาค) ปฏิเสธไม่อนุมัติ แต่ Step 3 (คุณศิวพร อนันตะสุข) ยังคงค้างสถานะ `(Pending)` / `รอดำเนินการ`
  - ตรวจพบว่าสาเหตุเกิดจาก **Row Level Security (RLS)** ของตาราง `approval_steps` ใน Supabase อนุญาตให้อัปเดตได้เฉพาะแถวที่เป็นของตนเองเท่านั้น เมื่อ Step 2 สั่งอัปเดตขั้นตอนถัดไปด้วยคำสั่ง `.gte('step_number', 2)` ทาง PostgreSQL จึงบล็อกการแก้ไขแถวของ Step 3 แบบเงียบๆ (Silent ignore) โดยไม่มี Error
- **การแก้ไขข้อมูลในฐานข้อมูล Supabase (Database Fix):**
  - ปรับปรุงข้อมูลของ `LEV-0706-STEP3` ใน Supabase ให้เป็นสถานะ `Rejected` พร้อมระบุความเห็น `"ไม่อนุมัติ (ตามลำดับขั้นที่ 2)"` และบันทึก `action_date` เรียบร้อยแล้ว
  - กวาดล้างและปรับปรุงข้อมูลเก่าที่เคยค้างในอดีต (เช่น `LEV-0476`, `LEV-0557`, `LEV-0227`) ให้มีสถานะเป็น `Rejected` สอดคล้องกันทั้งหมด 100% (Inconsistent = 0)
- **การเสริมเกราะป้องกันในโค้ด (Frontend Defensive Normalization):**
  - เพิ่มการตรวจสอบใน `fetchAllRequests` (`supabaseApi.js`): หากใบลาใดมีสถานะเป็น `Rejected` หรือมี Step ก่อนหน้าใดถูกปฏิเสธแล้ว ระบบจะแปลงสถานะของ Step ถัดไปที่ค้าง `Pending` ให้แสดงผลเป็น `Rejected` อัตโนมัติ ป้องกันปัญหาการแสดงผลคลาดเคลื่อนในทุกหน้าจอ (Dashboard, Approval Page, Leave Details Modal, Calendar, Report)
  - ปรับปรุง `rejectStep` ให้รองรับการเรียก Stored Function `reject_leave_request` ที่รันด้วย `SECURITY DEFINER` เพื่อข้ามข้อจำกัด RLS ในระดับฐานข้อมูล
- **สคริปต์ SQL Migration (`supabase_fix_reject_workflow.sql`):**
  - จัดทำฟังก์ชัน PostgreSQL `public.reject_leave_request` เพื่อให้สามารถอัปเดตทุก Step ที่เกี่ยวข้องได้อย่างสมบูรณ์แบบโดยไม่มีข้อจำกัดสิทธิ์ RLS

### 🔹 Version 2.12.0-outlook-font-scaling: ขยายขนาดตัวอักษรและระยะเว้นบรรทัดสำหรับอีเมลแจ้งเตือนทุกขั้นตอนเพื่อรองรับ Microsoft Outlook Desktop 100%
- **ปรับแก้ปัญหาตัวอักษรเล็กใน Microsoft Outlook Desktop:**
  - เพิ่มขนาดตัวอักษรของเนื้อหาหลักและตารางรายละเอียดใบลาจาก `13px` (ซึ่งโปรแกรม Word/Outlook บน Windows แปลงเป็นเพียง ~9.75pt ทำให้อ่านยาก) ขยายเป็น **`16px` (~12pt)** พร้อมน้ำหนักตัวอักษร Semi-bold (`font-weight: 600`) และสีตัดกันสูง `#0f172a` (Deep Slate)
  - ขยายขนาดหัวข้อ (`title`) เป็น **`22px`**, คำทักทาย (`greeting`) เป็น **`17px`**, และข้อความนำทาง (`leadText`/`ctaText`) เป็น **`16px`**
  - ปรับขนาดปุ่มกดแอ็กชัน ("เข้าสู่ระบบ" / "ตรวจสอบประวัติการลา") ให้ใหญ่ขึ้นเป็น **`16px`** พร้อม Padding กว้างสบายตา `14px 32px`
  - ปรับความกว้าง Container บน Outlook จาก `600px` เป็น `620px` พร้อม Padding ด้านใน `32px 36px` และเพิ่มระยะห่างระหว่างแถวข้อมูล (`padding: 9px`)
- **ครอบคลุมทุกขั้นตอนการแจ้งเตือน (All Email Steps):**
  - มีผลสมบูรณ์กับอีเมลขออนุมัติขั้นที่ 1 (พนักงานยื่นใบลา)
  - อีเมลขออนุมัติขั้นถัดไป (Step 2 และ Step 3)
  - อีเมลแจ้งเตือนเมื่อคำขอได้รับการอนุมัติเสร็จสมบูรณ์
  - อีเมลแจ้งเตือนเมื่อคำขอถูกปฏิเสธ (Rejected)

### 🔹 Version 2.13.0-mrs-style-email-redesign: ปรับดีไซน์เทมเพลตอีเมลแจ้งเตือนทุกขั้นตอนตามแบบ Maintenance Request System (MRS) 100%
- **ดีไซน์ส่วนหัวแถบสีเต็มแผ่น (Full-Width Header Banner):**
  - ออกแบบแถบสีด้านบนกว้างเต็มความกว้างการ์ด ตามแบบระบบแจ้งซ่อม MRS (สีส้ม `#ea580c` สำหรับขั้นตอนขออนุมัติ, สีเขียว `#16a34a` สำหรับอนุมัติแล้ว, สีแดง `#dc2626` สำหรับปฏิเสธ)
  - ประกอบด้วย 3 องค์ประกอบหลัก:
    1. ชื่อระบบภาษาอังกฤษ: `SMETALTECH • LEAVE MANAGEMENT SYSTEM (LMS)`
    2. รหัสคำขอตัวใหญ่หนาพิเศษชัดเจนสะดุดตา: `LEV-XXXX` (ขนาด `26px` สีขาว)
    3. ป้าย Pill Badge สถานะ: มีกรอบสีขาวมน เช่น `รอนุมัติ (ขั้นที่ 2)`
- **กล่องรายละเอียดข้อมูลพร้อมแถบสีนำสายตาด้านซ้าย (Left Accent Bar):**
  - ปรับกล่องตารางรายละเอียดให้มีเส้นขอบสีหนา `5px` ที่ด้านซ้าย (`border-left: 5px solid [Theme Color]`) เหมือนระบบ MRS
  - เพิ่มหัวข้อกล่องชัดเจน เช่น `รหัสคำขอลา: LEV-XXXX`
  - ตัวอักษรใช้ฟอนต์ **Tahoma** คมชัด ไม่บี้แบน ขนาดใหญ่ `15px` จัดวางแบบ 2 คอลัมน์ อ่านง่าย สบายตา
  - แสดงข้อมูลผู้อนุมัติขั้นก่อนหน้าและความเห็น (Previous Approver) ให้ผู้อนุมัติขั้นที่ 2 และ 3 ทราบทันทีในเนื้อหาอีเมล
- **ปุ่มกดแอ็กชันกว้างเด่นชัด (Wide Block Action Button):**
  - ปรับปุ่มกดเป็นแบบเต็มความกว้างกล่องตามแบบ MRS พร้อมระบุข้อความชัดเจน: `คลิกเข้าสู่ระบบ (เฉพาะผู้อนุมัติ)`
- **แถบแสดงสถานะปัจจุบันใต้ปุ่ม (Current Status Banner):**
  - แสดงข้อความสถานะปัจจุบันตัวหนาสีเดียวกับธีม เช่น `สถานะปัจจุบัน: รอพิจารณาอนุมัติ (ขั้นที่ 2)`

### 🔹 Version 2.14.0-blue-theme-email-banner: เปลี่ยนแถบสีอีเมลแจ้งเตือนเป็นสีน้ำเงิน Royal Blue พร้อมตัวหนังสือสีขาว 100%
- **ปรับเปลี่ยนแถบสีเป็นสีน้ำเงิน (Royal Blue `#1d4ed8`):**
  - ปรับโทนสีหลักของอีเมลขออนุมัติจากสีส้มเป็น **สีน้ำเงินเข้มสง่างาม (Royal Blue `#1d4ed8`)** ครอบคลุมทั้งแถบหัวการ์ด (Header Banner), แถบเส้นด้านซ้ายกล่องข้อมูล (Left Accent Bar), ปุ่มกดเข้าสู่ระบบ (Action Button), และแถบสถานะปัจจุบันด้านล่าง
- **ตัวอักษรในแถบสีเป็นสีขาวบริสุทธิ์ 100%:**
  - ตัวหนังสือชื่อระบบ `SMETALTECH • LEAVE MANAGEMENT SYSTEM (LMS)` ใช้สีขาวบริสุทธิ์ `#ffffff`
  - รหัสคำขอ เช่น `LEV-XXXX` ใช้สีขาวบริสุทธิ์ `#ffffff` หนาพิเศษ เด่นชัด
  - ป้ายสถานะ Pill Badge เช่น `รอนุมัติ (ขั้นที่ 1)` ปรับขอบและตัวหนังสือเป็นสีขาวบริสุทธิ์ `#ffffff` พร้อมพื้นหลังโปร่งแสงหรูหรา

### 🔹 Version 2.15.0-email-text-polish: ปรับปรุงข้อความอีเมลแจ้งเตือนให้ถูกต้องและเป็นทางการตามหลักภาษา
- **ตัดเครื่องหมายจุลภาค (Comma) หลังชื่อผู้รับ:** ปรับคำขึ้นต้นจาก `เรียน คุณ[ชื่อ-นามสกุล],` เป็น `เรียน คุณ[ชื่อ-นามสกุล]` ให้ถูกต้องตามแบบแผนหนังสือและอีเมลทางการภาษาไทย
- **ปรับสำนวนข้อความเกริ่นนำ (Lead Text):** ปรับข้อความจาก `...โดยมีรายละเอียดดังนี้ค่ะ:` เป็น `...โดยมีรายละเอียดดังนี้` ตัดคำลงท้าย 'ค่ะ' และเครื่องหมายทวิภาคที่ไม่จำเป็นออก เพื่อความเป็นทางการและเป็นกลางในทุกเทมเพลต (ทั้งคำขออนุมัติ, แจ้งผลอนุมัติ และแจ้งผลไม่อนุมัติ)

### 🔹 Version 2.16.0-outlook-centered-email: ปรับขนาดและจัดวางอีเมลแจ้งเตือนให้อยู่ตรงกลางบนคอมพิวเตอร์และ Microsoft Outlook 100%
- **แก้ปัญหาอีเมลขยายเต็มจอใน Microsoft Outlook Desktop:**
  - กำหนดความกว้างแบบ Fixed HTML Attribute `width="600"` และคุณสมบัติ `align="center"` บนการ์ดตารางโดยตรง ซึ่ง Microsoft Word Engine ใน Outlook Desktop สำหรับ Windows รองรับ 100% ป้องกันไม่ให้อีเมลขยายล้นเต็มหน้าจอ (Full width) แม้ถูก Google Apps Script ตัดคอมเมนต์เงื่อนไข `<!--[if mso]>` ออกระหว่างส่ง
  - ครอบด้วยแท็ก `<center>` และ `table` จัดกึ่งกลาง ช่วยให้อีเมลแสดงผลอยู่ตรงกลางหน้าจอคอมพิวเตอร์อย่างสมดุล สวยงาม และสบายตา
- **คงความ Responsive ลื่นไหลบนมือถือ (Mobile Fluid):**
  - ใช้ Media Query `@media only screen and (max-width: 620px)` ควบคุม `.email-container { width: 100% !important; max-width: 100% !important; }`
  - เมื่อเปิดผ่านมือถือ (iPhone, Android, Gmail App, Outlook Mobile) อีเมลจะปรับขนาดพอดีหน้าจอมือถืออัตโนมัติ ไม่ล้น ไม่ตกขอบ
- **ปุ่มกดและข้อความจัดระเบียบสวยงาม:**
  - ปุ่มเข้าสู่ระบบ (Action Button) ปรับขนาดพอดีกับกรอบ 600px ไม่ยืดยาวเต็มจอ สวยงามตามมาตรฐาน MRS ครอบคลุมทุกขั้นตอนการแจ้งเตือน (Step 1, Step ถัดไป, อนุมัติแล้ว, ปฏิเสธ)

### 🔹 Version 2.17.0-outlook-fixed-sections: ปิดปัญหาความกว้างอีเมลใน Classic Outlook Desktop

> หมายเหตุ: Version 2.16.0 เป็นความพยายามแก้รอบแรก แต่ Outlook Desktop ยังขยาย Header และจัดปุ่มเหลื่อมอยู่ การแก้ใน Version 2.17.0 เป็นผลลัพธ์สุดท้ายที่ผ่านการทดสอบจริง

- **แก้สาเหตุ Word Rendering Engine ขยายตารางแม่:**
  - แยก Wrapper พื้นหลัง `100%` ออกจากตารางเนื้อหาคงที่
  - การ์ด Desktop ใช้ `600px`; Header, กล่องรายละเอียด และปุ่มใช้ `544px`; ตารางรายการภายในใช้ `498px`
  - นำ `width="600"` ที่ซ้ำบนเซลล์ซึ่งมี Padding ออก และเปิดให้ข้อความยาวตัดบรรทัดได้
- **แก้ Floating Table ของ Outlook:**
  - นำ `align="center"` ออกจากตารางการ์ดและตารางปุ่ม หลังพบว่า Outlook นำปุ่มไปวางด้านขวาคู่กับกล่องรายละเอียดและดันตารางแม่ให้เต็มจอ
  - เพิ่ม `clear: both` ที่ตารางปุ่มเพื่อรักษาการเรียงแนวตั้ง
- **แยก Header ออกจากแถวเต็ม:**
  - ย้ายพื้น Royal Blue จาก `<td>` ของแถวตารางแม่ไปยังตาราง Header ย่อย `544px`
  - ทำให้ Header, รายละเอียด และปุ่มมีความกว้างตรงกันแม้ Outlook ขยายพื้นที่สีขาวภายนอก
- **ผลทดสอบจริง:**
  - ผ่าน Classic Outlook Desktop ทั้ง Reading Pane และหน้าต่าง Message แยก
  - พี่ต้นยืนยันจากภาพทดสอบว่า Header/รายละเอียด/ปุ่มตรงแนวและไม่ขยายเต็มจอ
- **Commits:** `886bbaf`, `22a6cf6`, `60219d1`

### 🔹 Version 2.18.0-background-notifications: ลดเวลารอยื่นลาและอนุมัติบนมือถือ

- **ผลวิเคราะห์ Performance:**
  - GitHub Pages Median ประมาณ `135ms`
  - Supabase Read baseline Median ประมาณ `86ms`
  - LINE GAS No-op ใช้เวลา `1.75–16.75s` (Median `8.79s`) จึงเป็นคอขวดหลักของ Spinner ฝั่งผู้ใช้
- **แยก Notification ออกจาก Critical UI path:**
  - ยังคงรอ Core Database operation ใน Supabase ให้สำเร็จก่อน
  - `LeaveFormModal.jsx` และ `ApprovalPage.jsx` เริ่มส่ง LINE/Email แบบ Background หลัง DB สำเร็จ โดย UI ไม่ `await` LINE
  - LINE ใช้ `keepalive: true` และ **ไม่มี timeout/AbortController** เพื่อรักษาการส่งแจ้งเตือนเป็นสำคัญตาม Requirement ของพี่ต้น
  - Success Popup แสดงทันทีหลัง DB สำเร็จ และแจ้งว่า Notification กำลังส่งเบื้องหลัง
- **ป้องกันผลสำเร็จผิดกรณี:**
  - `App.jsx` ส่ง Error จาก Approve/Reject กลับไปยัง Caller เพื่อหยุด Notification และ Success Popup เมื่อ DB ล้มเหลว
- **ป้องกัน Upload ไฟล์ต้นฉบับก่อนบีบอัด:**
  - เพิ่ม `isCompressing` และ Run ID Guard
  - Disable ปุ่มส่งพร้อมข้อความ `กำลังเตรียมไฟล์...` จนกว่าการบีบอัดเสร็จ
  - ป้องกันผลบีบอัดเก่ากลับมาทับไฟล์ใหม่หรือไฟล์ที่ผู้ใช้ลบแล้ว
- **ผลทดสอบจริง:**
  - พี่ต้นทดสอบบนมือถือและยืนยันว่า Success แสดงเร็วกว่าของเดิม ขณะที่ LINE ส่งตามหลังและได้รับครบ
  - ไม่มีการเปลี่ยน Database schema, Dependency, Approval 3 Steps, Quota หรือ Business workflow
- **Commit:** `2b86e33`
- **Production Asset:** `index-C-71Jjmr.js`

---

### 🔹 30 กันยายน 2026: แก้วันหยุดบริษัทไม่คงอยู่หลังเปลี่ยนบัญชี (Production)

- **สาเหตุ:** หน้า Settings เคยเพิ่ม/แก้ไข/ลบเฉพาะ React state โดยไม่ได้บันทึก `public.holidays`; เมื่อ Login ใหม่จึงโหลดข้อมูลเดิมจากฐานข้อมูลกลับมา
- **การแก้ไข:** เพิ่ม `createHoliday`, `updateHoliday`, `deleteHoliday` ใน `supabaseApi.js` และให้ `HolidayManagement.jsx` รอผลฐานข้อมูลก่อนปรับหน้าจอ ใช้ UUID จากฐานข้อมูลและปรับ `year` ตามวันที่
- **กรณีผิดพลาด:** แสดงข้อผิดพลาดโดยไม่ปิดฟอร์มหรือเปลี่ยนรายการเมื่อบันทึกไม่สำเร็จ ตรวจชื่อ/วันที่ ป้องกันการกดซ้ำ และคงการยืนยันก่อนลบ
- **Mobile:** คง Portal และปรับ Modal วันหยุดให้จำกัดความสูงด้วย `100svh`, Safe Area และเลื่อนเฉพาะ Body
- **ขอบเขต:** ไม่เปลี่ยน Schema, RLS, Flow อนุมัติ, LINE/Email หรือคำนวณโควตาใบลาเก่าย้อนหลัง
- **ผลตรวจอัตโนมัติ:** `node --test tests/holiday-persistence.test.cjs` ผ่าน 9 กรณีด้วยฐานข้อมูลจำลอง, `npm run build` และ `git diff --check` ผ่าน
- **Release:** Commit `502b3a5` ถูก Push ไป `origin/main`; GitHub Pages publish สำเร็จและตอบ HTTP 200 ด้วย Production Asset `index-zHsKaG0J.js` ซึ่งตรวจพบโค้ดแก้ Holiday persistence จริง
- **ผลตรวจโดยผู้ใช้:** พี่ต้นแก้ข้อมูลวันหยุดบน Production และยืนยันว่าข้อมูลที่เปลี่ยนคงอยู่พร้อมแสดงในปฏิทินเดือนตุลาคม 2026 เรียบร้อย
- **ข้อจำกัดการตรวจ:** ยังไม่ได้ทดสอบบน iPhone Safari/Chrome จริง และไม่ได้สร้างใบลาจริงเพื่อทดสอบการนับวันลา รายละเอียดส่งต่ออยู่ใน `HANDOVER_EMAIL_OUTLOOK_ISSUE.md`

### 🔹 9 พฤศจิกายน 2026: หน้า Login ธีมฤดูหนาวแบบ B

- **ขอบเขต:** ปรับ `src/components/LoginPage.jsx`, เพิ่ม `src/components/LoginPage.css` และ `src/assets/login-winter-background.png` ให้ฟอร์ม Login อยู่กลางฉากหิมะ ต้นสน และไฟฤดูหนาวตามแบบ B ที่พี่ต้นเลือก
- **การโต้ตอบ:** เพิ่มหิมะตกแบบ CSS พร้อมปุ่มหยุด/เปิด และหยุดแอนิเมชันเมื่อระบบตั้งค่า Reduce Motion; รองรับโหมดสว่าง/มืดและหน้าจอมือถือ
- **การใช้งานเดิม:** คงการยืนยันตัวตนผ่าน Supabase และขั้นตอนโหลดโปรไฟล์เดิม เพิ่มชื่อกำกับช่องกรอก, `autocomplete`, ชื่อปุ่มสำหรับ Screen Reader และปรับ Modal ติดต่อ HR ให้เว้น Safe Area บนมือถือ
- **ผลตรวจ:** `npm run build` ผ่าน; Chrome headless แสดงหน้าที่ 1440, 390 และ 320 px โดยไม่ล้นแนวนอน; Production Build ผ่าน `vite preview` ที่ 390 px ภาพฉากหลังตอบ HTTP 200 และปุ่มหิมะ โหมดมืด ดูรหัสผ่าน และ Modal ทำงานตามที่ตรวจ
- **สถานะส่งมอบ:** Commit `27f53a0` เป็น HEAD และตรงกับ `origin/main` tracking ref ในเครื่องเมื่อ 9 พฤศจิกายน 2026; ยังไม่ได้ยืนยันสถานะ GitHub Pages ปัจจุบัน พี่ต้นให้รอ Deploy LMS พร้อม OMS หลังแก้ OMS เสร็จ รายละเอียดและข้อจำกัดอยู่ใน `HANDOVER_LOGIN_WINTER_20261109.md`

### 🔹 19 พฤศจิกายน 2026: จัดการช่องโหว่ความปลอดภัย LINE Messaging Key หลุด, Reissue Token ใหม่ และ Deploy Production

- **ที่มาและการตรวจพบ:** GitGuardian ส่งอีเมลแจ้งเตือนความปลอดภัย (Good Samaritan program) ตรวจพบ LINE Messaging Key หลุดใน Public Repository `smetaltech26/leave-management-system` บน Branch `gh-pages` (ไฟล์ `assets/index-DGiISEdL.js`) จากการ Build เว็บไซต์ในอดีต (10 สิงหาคม 2026)
- **การแก้ไขและจัดการความเสี่ยง (Key Revocation & Rotation):**
  - ดำเนินการ **Reissue Channel Access Token ใหม่** บน LINE Developers Console (บอท `SMT_Notification`, Channel ID: `2009342450`)
  - ตรวจสอบ Token ตัวเดิมที่หลุด พบว่าสถานะกลายเป็น `401 Unauthorized` ทันที ตัดความเสี่ยงที่บุคคลภายนอกจะนำไปใช้งานได้ 100%
  - GitGuardian ตรวจสอบความถูกต้องและขึ้นสถานะยืนยัน *"Congrats, your secret is revoked"* ปิดเคสแจ้งเตือนอย่างสมบูรณ์
  - อัปเดต Token ตัวใหม่ลงในไฟล์คอนฟิก `.env` (`VITE_LINE_CHANNEL_ACCESS_TOKEN`)
- **การตรวจสอบและการ Deploy (Production):**
  - ทดสอบเชื่อมต่อ API ของ LINE ด้วย Token ใหม่ และทดสอบเรียกผ่าน Proxy Webhook (`VITE_GAS_LINE_URL`) สำเร็จ
  - รัน `npm run build` ตรวจสอบ Syntax และโครงสร้างผ่านสมบูรณ์ 100%
  - รันคำสั่ง `npm run deploy` Deploy โค้ดเวอร์ชันล่าสุดขึ้นสู่ GitHub Pages (`gh-pages`, Commit `cf65ced`, Production Asset `index-D-cVtHBI.js`)
  - **ผลตรวจโดยผู้ใช้:** พี่ต้นทดสอบระบบบน Production จริง และยืนยันว่าการแจ้งเตือนทาง LINE (1:1 Direct Push) ทำงานเข้าสู่ผู้รับได้ถูกต้องตามปกติสมบูรณ์ 100%

### 🔹 23 พฤศจิกายน 2026: ฟีเจอร์รีเซ็ตข้อมูลคำขอลาขึ้นปีใหม่ (เริ่ม LEV-0001) & ลบไฟล์ใน Storage Bucket (`attachments`) สำหรับ SuperAdmin

- **ขอบเขตและฟีเจอร์ใหม่:**
  - เพิ่มกรอบ **Danger Zone — รีเซ็ตระบบขึ้นปีใหม่** ในเมนู **ตั้งค่าระบบ → ฐานข้อมูล** (`src/components/SettingsPage.jsx`) แสดงเฉพาะ `currentUser?.role === 'SuperAdmin'` เท่านั้น
  - **ปุ่มที่ 1 — รีเซ็ตคำขอลาขึ้นปีใหม่ (LEV-0001):** แสดงจำนวนคำขอลา, ประวัติขั้นตอนอนุมัติ และเอกสารแนบใน DB ปัจจุบัน พร้อม Modal ยืนยัน 2 ชั้นที่ต้องพิมพ์ **`Reset เลขที่คำขอทั้งหมดเป็น LEV-0001`** ให้ตรงทุกตัวอักษร
  - **ปุ่มที่ 2 — ลบไฟล์ใน Storage Bucket (`attachments`):** แสดงจำนวนไฟล์ปัจจุบันใน Bucket `attachments` พร้อมปุ่มรีเฟรช และ Modal ยืนยัน 2 ชั้นที่ต้องพิมพ์ **`ลบไฟล์แนบทั้งหมดใน Storage`** โดยไม่แตะรูปโปรไฟล์ใน Bucket `avatars`
  - Modal ทั้งหมดทำตามมาตรฐาน iOS Safari (`100svh`, `items-start md:items-center`, `min-h-0`, `createPortal` ไปที่ `document.body`)
- **ฐานข้อมูลและความปลอดภัย (`supabase/migrations/20261123_annual_reset_requests.sql`):**
  - ติดตั้ง RPC `public.lms_reset_leave_requests_for_new_year(p_confirmation text)` แบบ `SECURITY DEFINER`, `SET search_path = ''`, ล็อกสิทธิ์ `REVOKE ALL FROM PUBLIC, anon` / `GRANT EXECUTE TO authenticated`
  - ตรวจสิทธิ์ `SuperAdmin` จาก `auth.uid()` เทียบ `public.users` และตรวจคำยืนยันฝั่ง DB ซ้ำ ทำงานแบบ Atomic (`LOCK TABLE` → ลบ `leave_requests` ซึ่ง cascade ลบ `approval_steps` และ `attachments` → ยืนยัน `get_next_leave_request_id()` คืน `'LEV-0001'`) โดย **ไม่แตะ** `users`, `agencies`, `departments`, `leave_types`, `user_policies`, `holidays`, `day_of_week`, `role_permissions`
  - เพิ่ม RLS Policy `"Allow SuperAdmin delete attachments"` บน `storage.objects` เฉพาะ `FOR DELETE` ใน bucket `attachments` สำหรับ `SuperAdmin` เท่านั้น
- **การตรวจสอบและ Release:**
  - รัน SQL Preflight + Migration + Verification บน Supabase LMS (`jkndpfqefprfrnftqqxs`) สำเร็จ (`anon_can_exec = false`, `auth_can_exec = true`, policy สร้างเรียบร้อย) โดยไม่มีการลบข้อมูลจริงระหว่างทดสอบ
  - รัน Unit Tests (`tests/annual-reset.test.cjs`, `tests/report-delete.test.cjs`, `tests/holiday-persistence.test.cjs`) ผ่าน **20/20** และ `npm run build` ผ่านเรียบร้อย
  - Push ขึ้น `origin/main` (Commit `4814f59`) และ Deploy ขึ้น GitHub Pages (`gh-pages`, Production Asset `index-CKRFXzwn.js`) สำเร็จ — รายละเอียดส่งต่ออยู่ใน `HANDOVER_ANNUAL_RESET_20261123.md`

### 🔹 15 ธันวาคม 2026: แยกลาป่วย 2 ประเภท (โควต้ารวม 30 วัน), Export Excel แยกประเภท, รวมโควต้า & วันเริ่มสิทธิ์ลาพักร้อนในหน้าพนักงาน, แยกประวัติลาป่วยปี 2026 และปรับรีเซ็ตขึ้นปีใหม่ให้คงเหลือ พ.ย.–ธ.ค.

- **1. แยกลาป่วยเป็น 2 ประเภท ใช้โควต้า “ลาป่วย” ร่วมกัน (30 วัน) + บังคับแนบไฟล์:**
  - สร้างตัวช่วยกลาง `src/lib/leaveTypeUtils.js` แตกตัวเลือก `ลาป่วย` ในฟอร์มยื่น/แก้ไขใบลา (`LeaveFormModal.jsx`, `AdminEditLeaveModal.jsx`) เป็น **`ลาป่วยมีใบรับรองแพทย์`** และ **`ลาป่วยไม่มีใบรับรองแพทย์`** โดยผูกหัก/คืน/แสดงยอดคงเหลือเข้าโควต้า `ลาป่วย` เดียวกันครบทุกจุด (`App.jsx`, `supabaseApi.js`, `HomeDashboard.jsx`, `LeaveDetailsModal.jsx`, `UserProfileModal.jsx`) และปรับไอคอนแยกสีชัดเจนใน `LeaveTypeBadge.jsx`
  - **เงื่อนไขการแนบไฟล์ (`LeaveFormModal.jsx`):**
    - `ลาป่วยมีใบรับรองแพทย์`: **บังคับต้องแนบไฟล์** (รูปภาพหรือ PDF) หากไม่แนบจะไม่สามารถส่งคำขอได้ (กรณีแก้ไขใบลาเดิมที่มีไฟล์แนบอยู่แล้วนับว่ามีไฟล์)
    - `ลาป่วยไม่มีใบรับรองแพทย์`: ไม่บังคับแนบไฟล์ และตัดคำว่า `/ ใบรับรองแพทย์` ออกเหลือ **`แนบไฟล์หลักฐาน (ถ้ามี)`**
  - **Backfill ข้อมูลลาป่วยปี 2026 (`supabase/migrations/20261215_backfill_sick_leave_subtypes.sql`):** แยกประวัติ `ลาป่วย` ตั้งแต่ `2026-01-01` ทั้งหมด **122 รายการ** ตามการมีไฟล์แนบใน `public.attachments` → **`ลาป่วยมีใบรับรองแพทย์` 65 รายการ** (`Approved` 64, `Pending` 1) และ **`ลาป่วยไม่มีใบรับรองแพทย์` 57 รายการ** (`Approved` 54, `Rejected` 3), เหลือ `ลาป่วย` เดิม `0` รายการ โดยไม่กระทบยอดโควต้า
  - **RPC คืนโควต้ารายงาน (`supabase/migrations/20261215_shared_sick_leave_refund.sql`):** อัปเดต `lms_delete_report_requests` ให้ map ลาป่วยทั้ง 2 ประเภทย่อยกลับเข้าโควต้า `ลาป่วย`

- **2. Export Excel แยกประเภทลาป่วยชัดเจน (`src/lib/reportExport.js`, `src/components/ReportPage.jsx`):**
  - **Sheet 1 (`รายงานการลา`):** คงคอลัมน์เดิมครบ 11 คอลัมน์ โดยคอลัมน์ `ประเภท` แยก `ลาป่วยมีใบรับรองแพทย์` และ `ลาป่วยไม่มีใบรับรองแพทย์` ชัดเจน
  - **Sheet 2 (`สรุปวันลาแยกประเภท`):** เพิ่มชีตสรุปรายพนักงาน แยกคอลัมน์ `ลาป่วยมีใบรับรองแพทย์ (วัน)`, `ลาป่วยไม่มีใบรับรองแพทย์ (วัน)`, `รวมลาป่วยทั้งหมด (วัน)`, `สิทธิ์ลาป่วยรวม (วัน)` และ `ลาป่วยคงเหลือ (วัน)` พร้อมปรับความกว้างคอลัมน์อัตโนมัติ

- **3. รวมการกำหนดโควต้าวันลา + วันที่เริ่มมีสิทธิ์ลาพักร้อน จบในหน้าพนักงาน (`UserManagement.jsx`, `UsersPage.jsx`, `userQuotaSync.js`) & ลบแท็บซ้ำซ้อน (`SettingsPage.jsx`):**
  - ย้ายการจัดการโควต้าวันลา (เพิ่ม/แก้ไข/ลบ + ปุ่มลัด **เติมโควต้ามาตรฐาน**) เข้ามาอยู่ใน Modal **เพิ่มพนักงานใหม่** และ **แก้ไขข้อมูลพนักงาน** ด้วยโครงสร้าง Modal มาตรฐาน iOS Safari (`createPortal`, `100svh`, Safe Area, Fixed Header/Footer, Scroll เฉพาะ Body) ใช้งานสะดวกทั้งมือถือและคอมพิวเตอร์
  - เพิ่มคอลัมน์ `public.user_policies.effective_date DATE NULL` (`supabase/migrations/20261215_annual_leave_effective_date.sql`) สำหรับกำหนด **วันที่เริ่มมีสิทธิ์ลาพักร้อน** — หากยังไม่ถึงวันที่กำหนด พนักงานจะลาพักร้อนสำหรับวันก่อนวันที่กำหนดไม่ได้ (สามารถยื่นล่วงหน้าได้เฉพาะวันลาตั้งแต่วันที่เริ่มมีสิทธิ์เป็นต้นไป `date_start >= effective_date`; หากไม่ระบุ = ใช้สิทธิ์ได้ทันที) และแสดงวันที่เริ่มมีสิทธิ์บนการ์ด `ลาพักร้อน` ใน `HomeDashboard.jsx` และ `UserProfileModal.jsx`
  - นำแท็บ **โควตาวันลา** ที่ซ้ำซ้อนออกจากเมนู **ตั้งค่าระบบ** (`SettingsPage.jsx`) เหลือ 5 แท็บ (ประเภทการลา, วันหยุดประจำปี, หน่วยงาน, ฝ่าย/แผนก, ฐานข้อมูล)

- **4. ปรับระบบรีเซ็ตขึ้นปีใหม่ให้คงเหลือ พ.ย.–ธ.ค. ของทุกปี โดยไม่นำมาคิดโควต้าปีใหม่ (`supabase/migrations/20261215_annual_reset_retain_nov_dec.sql`, `SettingsPage.jsx`, `supabaseApi.js`):**
  - เพิ่มคอลัมน์ `public.leave_requests.exclude_from_quota BOOLEAN NOT NULL DEFAULT false` และอัปเดต FK `approval_steps` / `attachments` เป็น `ON UPDATE CASCADE ON DELETE CASCADE`
  - เมื่อ SuperAdmin กดปุ่ม **รีเซ็ตคำขอลาขึ้นปีใหม่ (LEV-0001)**:
    - ลบเฉพาะคำขอลาช่วง ม.ค.–ต.ค. (พร้อมขั้นตอนอนุมัติและเอกสารแนบที่เกี่ยวข้อง)
    - **คงเหลือคำขอลาเดือน พ.ย.–ธ.ค. ของทุกปีไว้** โดยเติมปีนำหน้าเลขที่คำขอ (เช่น `2026-LEV-0846` รวมถึง child PKs โดยไม่แก้ `file_url`) และตั้ง `exclude_from_quota = true`
    - **รีเซ็ต/สร้างโควต้าปีใหม่เริ่มนับใหม่วันที่ 1 มกราคม (`used_days = 0`)** โดยคง `max_days` และ `effective_date` (วันที่เริ่มมีสิทธิ์ลาพักร้อน) ของพนักงานทุกคนไว้เหมือนเดิม
    - เลขที่คำขอลาใหม่ของปีใหม่ยังคงเริ่มที่ **`LEV-0001`** (มีผลเฉพาะเมื่อกดปุ่มยืนยันรีเซ็ตเท่านั้น)
  - ปรับปุ่ม **ลบไฟล์เก่าใน Storage Bucket (`attachments`)** ให้ลบเฉพาะไฟล์ที่ไม่มีใบลาอ้างอิงแล้ว (Orphan files) และเก็บรักษาไฟล์แนบของใบลา พ.ย.–ธ.ค. ที่ยังอยู่ในระบบไว้ครบ
  - ฝั่ง Frontend (`HomeDashboard.jsx`, `LeaveFormModal.jsx`, `App.jsx`) นับโควต้าเฉพาะปีโควต้าปัจจุบันและข้ามรายการที่ `exclude_from_quota = true`

- **5. การตรวจสอบ, Release และผลตรวจรับ:**
  - ติดตั้ง SQL Migrations ทั้ง 4 ไฟล์บน Supabase LMS (`jkndpfqefprfrnftqqxs`) และตรวจสอบแล้ว (ไม่ได้กดรีเซ็ตลบข้อมูลจริง ข้อมูลเดิมครบ 973 รายการ)
  - รัน Unit Tests (`tests/sick-leave-and-user-quota.test.cjs`, `tests/annual-reset.test.cjs`, `tests/report-delete.test.cjs`, `tests/holiday-persistence.test.cjs`) ผ่านครบ **26/26 tests** และ `npm run build` ผ่านเรียบร้อย
  - Push ขึ้น `origin/main` (Commit `0f1adb9`) และ Deploy ขึ้น GitHub Pages (`gh-pages`, Production Asset `index-Bo1ftPa-.js`) สำเร็จ
  - **ผลตรวจโดยผู้ใช้:** พี่ต้นทดสอบระบบบน Production จริงและยืนยันผ่านครบทุกข้อ — รายละเอียดส่งต่ออยู่ใน `HANDOVER_SICK_LEAVE_QUOTA_RESET_20261215.md`

### 🔹 23 ธันวาคม 2026: ระบบคะแนนขาด ลา มาสาย และใบเตือน, เมนูบันทึกมาสาย & ใบเตือน (SuperAdmin), แนบเอกสาร และรายงานขาด มาสาย ใบเตือน (ยังไม่ Deploy Production)

- **สถานะ:** บันทึกไว้ใน Git Local บน `main` แล้ว, ติดตั้ง SQL Migrations ครบ 4 ไฟล์บน Supabase (`jkndpfqefprfrnftqqxs`), **ยังไม่ได้ Push และยังไม่ได้ Deploy GitHub Pages**
- **1. หน้าแรก — บล็อก Dashboard “คะแนนขาด ลา มาสาย และใบเตือน” (`AttendanceScoreSection.jsx`, `HomeDashboard.jsx`, `attendanceScoreUtils.js`):**
  - วางต่อจากบล็อก **สิทธิ์วันลาคงเหลือประจำปี** ใช้ดีไซน์ **Score Ring Hero + Breakdown Grid** (วงแหวน SVG + การ์ดสรุป 8 หมวด + Pop-up ดูประวัติ/เกณฑ์คะแนน/เอกสารแนบ)
  - รอบประเมิน **`21/11/YYYY - 20/11/(YYYY+1)`** ตามเวลาไทย นับเฉพาะใบลาสถานะ **`อนุมัติแล้ว (Approved)`** และยังคงนับใบลาช่วง **21 พ.ย.–31 ธ.ค.** แม้ติด `exclude_from_quota = true` หลังรีเซ็ตขึ้นปีใหม่
  - เกณฑ์หักคะแนนจากเต็ม `100` (ต่ำสุด `0` พร้อมแสดงยอดหักสะสมจริง): ลาป่วยมีใบรับรองฯ **`ได้ 12 วัน`** (เกิน `-0.25`/วัน), ลาป่วยไม่มีใบรับรองฯ `-0.50`/วัน, ลากิจทุกประเภท & ลาอื่นๆ `-0.75`/วัน (ยกเว้นลาพักร้อน/ลาคลอด/ลาบวช = `0`), ขาดงาน `-1`/วันทำงาน, มาสาย `-0.25`/วัน, ใบเตือนด้วยวาจา `-2`/ใบ, ใบเตือนด้วยลายลักษณ์อักษร `-3`/ใบ, พักงาน `-5`/ครั้ง (แบบ A ไม่หักซ้ำหากวันที่ทับซ้อนใบลาเดิม)
- **2. เมนูใหม่ SuperAdmin: “บันทึกมาสาย & ใบเตือน” (`DisciplineManagementPage.jsx`, `DisciplineRecordModal.jsx`, `Sidebar.jsx`):**
  - วางต่อจาก **พนักงาน & LINE** (`sidebarManu15`) พร้อมค้นหา, กรองหน่วยงาน/ฝ่าย/รอบคะแนน/สถานะประวัติ และแบ่งหน้า Desktop/Mobile
  - Pop-up บันทึกครบ 5 แท็บ (`มาสาย`, `ขาดงาน`, `เตือนด้วยวาจา`, `เตือนด้วยลายลักษณ์อักษร`, `พักงาน`): บังคับกรอกสาเหตุ/รายละเอียดทุกประเภท, ปิดกลับหน้ารายชื่อทันทีหลังกดรับทราบ, กันลากคลุมข้อความแล้วเด้งปิด, ตรวจ `z-index` ให้กล่องแจ้งเตือนลอยด้านบนเสมอ
  - **`ขาดงาน` & `พักงาน`:** ตรวจสอบวันหยุดตามปฏิทินบริษัท (จ.–ส., เว้นวันอาทิตย์และวันหยุดใน `holidays`), บล็อกวันเริ่ม/สิ้นสุดตรงวันหยุด, คำนวณจำนวนวันทำงานจริง และตัดซ้ำแบบ Option A กับใบลาเดิม
  - **แนบเอกสาร (ไม่บังคับ):** รองรับรูปภาพ (JPG/PNG/WebP บีบอัดอัตโนมัติ >300 KB) และ PDF ≤10 MB สำหรับ **เตือนด้วยวาจา / เตือนด้วยลายลักษณ์อักษร / พักงาน**
- **3. Danger Zone (`SettingsPage.jsx`, `supabaseApi.js`):**
  - เพิ่มโน้ตสำคัญใน **Danger Zone — รีเซ็ตระบบขึ้นปีใหม่** ว่ายังนับใบลา **21 พ.ย.–31 ธ.ค.** สำหรับคะแนนรอบ **21 พ.ย.–20 พ.ย.** และไม่ลบข้อมูลบันทึกมาสาย/ขาดงาน/ใบเตือน/พักงาน
  - ปุ่มที่ 2 (**ลบไฟล์เก่าใน Storage Bucket**): เก็บรักษาเอกสารแนบใบเตือน/พักงาน **เฉพาะเดือน พ.ย.–ธ.ค.** (และปีใหม่) เช่นเดียวกับใบลา ส่วนไฟล์แนบ ม.ค.–ต.ค. จะถูกลบเฉพาะไฟล์แนบพร้อมล้างลิงก์ `attachment_url`/`attachment_name` โดยคงประวัติและคะแนนไว้ครบ
- **4. เมนูรายงาน & Export Excel จัดกึ่งกลาง (`ReportPage.jsx`, `DisciplineReportPage.jsx`, `disciplineReportExport.js`, `reportExport.js`):**
  - เปลี่ยนชื่อ `sidebarManu5` เป็น **`รายงานการลา`** และเพิ่ม `sidebarManu16` ชื่อ **`รายงานขาด มาสาย ใบเตือน`** (เปิดเริ่มต้นให้ `SuperAdmin` และ `Admin`) พร้อมค้นหา, กรองประเภท/ช่วงวันที่, ลบรายการที่เลือก (SuperAdmin เฉพาะรายการจากบันทึกใหม่), ดูรายละเอียด/ไฟล์แนบ และ Export Excel 2 ชีต
  - เพิ่ม `buildCenteredXlsxBytes()` / `downloadCenteredWorkbook()` ใช้ `XLSX.CFB` จัดข้อความกึ่งกลางทุกเซลล์ (`horizontal="center" vertical="center"`) และหัวตารางตัวหนาทั้ง 2 เมนูรายงานโดยไม่ติดตั้งแพ็กเกจเพิ่ม
- **5. ฐานข้อมูล Migrations ที่ติดตั้งบน Supabase แล้ว & ผลทดสอบ:**
  - `20261223_attendance_discipline_records.sql` (ตาราง + RLS + `sidebarManu15`), `20261223_add_absent_discipline_type.sql`, `20261223_discipline_attachments.sql`, `20261223_discipline_report_permission.sql` (`sidebarManu5`, `sidebarManu16`), `20261223_discipline_day_period.sql` (`day_period` รองรับครึ่งวันเช้า/บ่าย)
  - RLS Matrix Test (rollback ใน Transaction): ผ่านทุกสิทธิ์ (`SuperAdmin`, `Admin`, `User`/`Employee`, `anon`)
  - Unit Tests (`attendance-score`, `sick-leave-and-user-quota`, `report-delete`, `annual-reset`, `holiday-persistence`): **38/38 passed** และ `npm run build` ผ่านสะอาด (`index-BZDacfI8.js`)
  - รายละเอียดส่งต่ออยู่ใน `HANDOVER_ATTENDANCE_SCORE_20261223.md`
- **6. ปรับปรุงเพิ่มเติมช่วงค่ำ (23 ธ.ค. 2026 — Commit `a5fda72`, `dda909d`):**
  - **Modal รายละเอียดในรายงานขาด มาสาย ใบเตือน (`a5fda72`):** ขยายกรอบเป็น `max-w-2xl rounded-[2rem]` และขยายรูปโปรไฟล์พนักงานวงกลมใหญ่ (`w-24 h-24 sm:w-28 sm:h-28`) รูปแบบ 2 คอลัมน์เหมือน `LeaveDetailsModal.jsx` พร้อมแสดงรูปตัวอย่างเอกสารแนบขนาดใหญ่ (คลิกเปิดแท็บใหม่ได้)
  - **ขาดงาน 0.5 วัน เช้า/บ่าย (`dda909d`):** เพิ่มคอลัมน์ `day_period` (`Full`/`Morning`/`Afternoon`) ใน `employee_discipline_records`, เพิ่มปุ่มเลือกทั้งวัน/ครึ่งวันเช้า/ครึ่งวันบ่ายในแท็บขาดงานวันเดียว, คำนวณ `-0.5 คะแนน` และแสดง `(เช้า)` / `(บ่าย)` ครบทั้งหน้าตาราง/การ์ด/Modal รายละเอียด/ประวัติหน้าแรก และ Excel Export (รองรับทั้งรายการบันทึกใหม่และใบลาเดิมอย่าง `LEV-0740`)

### 🔹 24 ธันวาคม 2026: รีดีไซน์ Dashboard คะแนน 2 รอบ (ปรับเงินเดือน + โบนัส), รีเซ็ตเก็บข้อมูลตั้งแต่ 21 มี.ค., เมนูรายงานพักร้อนคงเหลือ, สิทธิ์เปิด/ปิด Dashboard และปรับ UI/ตัวอักษร (Deploy Production แล้ว)

- **สถานะ:** บันทึกไว้ใน Git `main`, ติดตั้ง SQL Migrations เพิ่ม 4 ไฟล์บน Supabase (`jkndpfqefprfrnftqqxs` — รวม 9 ไฟล์ในรอบงานนี้), **Push ขึ้น `origin/main` และ Deploy GitHub Pages เรียบร้อยแล้ว**
- **1. ปรับความกว้างเมนู, ขนาดรูปโปรไฟล์ และขนาดตัวอักษร (`Sidebar.jsx`, `DisciplineManagementPage.jsx`, `ReportPage.jsx`, `DisciplineReportPage.jsx`, `AttendanceScoreSection.jsx`):**
  - ขยาย Sidebar Desktop ตอน hover (`hover:w-64` → `hover:w-72`, `text-[15px]`) ไม่ให้ชื่อเมนู **`รายงานขาด มาสาย ใบเตือน`** ถูกตัดข้อความ
  - ขยายรูปโปรไฟล์พนักงานใน **บันทึกมาสาย & ใบเตือน** (`w-14 h-14`), **รายงานการลา** และ **รายงานขาด มาสาย ใบเตือน** (`w-16 h-16`)
  - ขยายตัวอักษรตาราง/การ์ดใน **รายงานขาด มาสาย ใบเตือน** และหน้าต่าง Modal **ประวัติมาสาย ใบเตือน & เกณฑ์การหักคะแนน** ให้อ่านง่ายชัดเจนทั้ง Desktop และ Mobile
- **2. Dashboard คะแนน 2 รอบแบบ Dual Compact Hero Cards + Expandable Detail (`AttendanceScoreSection.jsx`, `HomeDashboard.jsx`, `attendanceScoreUtils.js`):**
  - เพิ่ม Helper สำหรับรอบประเมินปรับเงินเดือน **`21/03/YYYY - 20/03/(YYYY+1)`** (`buildSalaryScoreCycle`, `getSalaryScoreCycleForDate`, `getCurrentSalaryScoreCycle`) คู่กับรอบโบนัส **`21/11/YYYY - 20/11/(YYYY+1)`** โดยใช้กติกาหักคะแนนเดียวกันทุกประการ
  - รีดีไซน์เป็น **แบบที่ 2 (การ์ดคู่ซ้าย-ขวา `lg:grid-cols-2`)**: ซ้าย **สำหรับประเมินปรับเงินเดือน** (ไฮไลท์ Indigo) และขวา **สำหรับประเมินโบนัส** (ไฮไลท์ Amber/Gold) พร้อมวงแหวนคะแนนกะทัดรัด, **Smart Summary Pills** (แสดงเฉพาะหมวดที่ถูกหักจริง หรือป้ายเขียวเมื่อเต็ม 100), ปุ่มกาง **“ดูรายละเอียดทั้ง 8 หมวด”** แยกอิสระแต่ละการ์ด และคง Modal ประวัติ/เกณฑ์แบบ iOS Safari + กันลากคลุมข้อความหลุดปิดไว้ครบ
- **3. ปรับ Danger Zone ทั้ง 2 ปุ่มให้ใช้เกณฑ์ตัดรอบ `21/03` เดียวกัน (`20261224_annual_reset_retain_from_mar21.sql`, `supabaseApi.js`, `SettingsPage.jsx`):**
  - **ปุ่มที่ 1 (`lms_reset_leave_requests_for_new_year`):** ลบเฉพาะใบลาที่เก่ากว่า **`21 มี.ค.`** ของ `(targetYear - 1)` (`<= 20/03/YYYY`), เก็บและ archive ใบลาตั้งแต่ **`21 มี.ค. – 31 ธ.ค.`** (เติมปีนำหน้า `2026-LEV-xxxx`, `exclude_from_quota = true` ไม่หักโควตาปีใหม่), รีเซ็ตโควตาเป็น `0` วันที่ 1 ม.ค. และรีสตาร์ตเลขที่คำขอเป็น `LEV-0001` พร้อมรองรับการแปลงปี พ.ศ. (`LEV-0838` `2569-10-12` → `2026-LEV-0838`) และการเติมปีนำหน้าใบลาล่วงหน้าที่ยื่นในปีก่อน (`LEV-1056` `2027-01-06` → `2026-LEV-1056`, คง `exclude_from_quota = false`)
  - **ปุ่มที่ 2 (`purgeAttachmentStorageBucket` / `getAnnualResetRetainStartIso`):** ใช้เกณฑ์วันที่เดียวกัน — ลบไฟล์แนบที่เก่ากว่า **`21/03`** (`<= 20/03`) และเก็บรักษาไฟล์แนบตั้งแต่ **`21/03`** เป็นต้นไปทั้งใบลาและเอกสารแนบใบเตือน/พักงาน
  - ทดสอบจำลองบน Supabase จริงแบบ `BEGIN; ... ROLLBACK;` ผ่านครบทุก assertion (ลบ `<= 20/03/2026` = **220** รายการ, เก็บปีก่อน `>= 21/03/2026` = **798** รายการ, `next_request_id = LEV-0001`, ข้อมูลจริงคงเดิมครบ **1,019** แถว)
- **4. กรองประวัติหน้าแรกเฉพาะปีปัจจุบัน (`leaveTypeUtils.js`, `HomeDashboard.jsx`, `ReportPage.jsx`, `LeaveCalendar.jsx`):**
  - เพิ่ม `isRequestInCurrentHomeHistory()` ให้บล็อก **ประวัติคำขอลางานล่าสุดของคุณ** หน้าแรกแสดงเฉพาะปีโควตาปัจจุบัน (และซ่อนรายการ archive ข้ามปี)
  - คง **รายงานการลา** (ดูและ Export ได้ตั้งแต่ `21/03` จนกว่าจะกดปุ่มลบ) และ **ปฏิทินวันลา** แสดงข้อมูลทั้งหมดที่ยังไม่ถูกลบครบเหมือนเดิม
- **5. เมนูใหม่ SuperAdmin: “รายงานพักร้อนคงเหลือ” (`AnnualLeaveReportPage.jsx`, `annualLeaveReportExport.js`, `Sidebar.jsx`, `App.jsx`, `20261224_annual_leave_report_permission.sql`):**
  - เพิ่มสิทธิ์ `sidebarManu17` บน Supabase จริง (`SuperAdmin: true`, อื่นๆ `false`) วางต่อจาก **รายงานขาด มาสาย ใบเตือน**
  - ดึงเฉพาะพนักงานที่มีสิทธิ์พักร้อน (`max_days > 0`) และยังใช้ไม่หมด (`remainingDays > 0`) พร้อมการ์ดสรุป 4 ใบ, ค้นหา, กรองปีโควตา/หน่วยงาน/แผนก, เรียงลำดับ, รูป `64×64` ทั้ง Desktop/Mobile และ Export Excel 2 ชีต (**รายงานพักร้อนคงเหลือ** + **สรุปตามแผนก**) จัดกึ่งกลางทุกเซลล์
- **6. Checkbox เลือก Export รายบุคคล & ปลดล็อกรอบในหน้าบันทึกมาสาย & ใบเตือน (24 ธ.ค. 2026 รอบค่ำ):**
  - **Checkbox หน้าชื่อใน “รายงานพักร้อนคงเหลือ” (`AnnualLeaveReportPage.jsx`, `annualLeaveReportExport.js`):** เพิ่ม Checkbox รายบุคคลทั้ง Desktop/Mobile, เลือกทั้งหมดครอบคลุมทุกหน้าตามตัวกรอง (`indeterminate`), ปุ่มล้างที่เลือก และ Export เฉพาะคนที่เลือก (หรือทั้งหมดหากไม่ได้ติ๊กเลือก) ลง Excel จัดกึ่งกลางทั้ง 2 ชีต
  - **ปลดล็อกรอบ `21/11 - 20/11` ในหน้า “บันทึกมาสาย & ใบเตือน” (`DisciplineManagementPage.jsx`, `DisciplineRecordModal.jsx`, `attendanceScoreUtils.js`):** เพิ่ม `getEmployeeAllDisciplineHistory()` แสดงประวัติทุกวันที่ (ไม่จำกัดรอบโบนัส) ให้ดู/แก้ไข/ลบได้ทันที (เช่น รายการ `22/10/2026` ในรอบปรับเงินเดือน) พร้อมแสดงคะแนนปัจจุบันทั้ง 2 รอบ (ปรับเงินเดือน + โบนัส)
- **7. เปิด/ปิดการแสดงผล Dashboard คะแนน 2 บล็อกในเมนู “สิทธิการใช้งาน” (`20261224_dashboard_score_visibility.sql`, `PermissionsPage.jsx`, `AttendanceScoreSection.jsx`, `attendanceScoreUtils.js`):**
  - เพิ่มสิทธิ์ `dashboardScoreSalary` (`Dashboard คะแนนปรับเงินเดือน (หน้าแรก)`) และ `dashboardScoreBonus` (`Dashboard คะแนนโบนัส (หน้าแรก)`) บน Supabase จริง (เปิดแสดงเริ่มต้น `true` ทุก Role)
  - เพิ่มการ์ดสวิตช์เปิด/ปิดรายบล็อก + ปุ่มเปิด/ซ่อนทั้ง 2 บล็อกทันทีในหน้า **สิทธิการใช้งาน** และปรับละเอียดราย Role ในตารางสิทธิ์ได้ (เอาปุ่มเปิด/ปิดออกจากหน้าแรกแล้วเพื่อให้ควบคุมจบที่เดียว)
  - การซ่อนมีผลเฉพาะการแสดงผลหน้าแรก การคำนวณคะแนน การบันทึก และรายงานยังคงทำงานตามปกติ 100%
- **8. แสดงโควต้าพื้นที่ Supabase Free Plan (Database + File Storage) ในหน้าตั้งค่าระบบ (`20261224_supabase_usage_rpc.sql`, `supabaseUsageUtils.js`, `supabaseApi.js`, `SettingsPage.jsx`, `tests/supabase-usage.test.cjs`):**
  - เพิ่ม SQL RPC แบบ Read-only `public.lms_get_supabase_usage()` (ล็อกสิทธิ์เฉพาะ `SuperAdmin` และ `Admin`, ทดสอบจำลองสิทธิ์ `SuperAdmin`/`Admin`/`User`/`anon` ผ่านครบ) และติดตั้งบน Supabase จริงแล้ว
  - เพิ่ม `fetchSupabaseUsage()` และการ์ดโควต้า 2 ใบใต้กล่อง **สถานะการเชื่อมต่อ Supabase Database** แสดงยอดใช้ไป / โควต้า (`500 MB` DB, `1 GB` Storage) / คงเหลือ / Progress Bar เปลี่ยนสีเตือนอัตโนมัติ, แยกยอด `attachments` กับ `avatars`, ปุ่มรีเฟรชโควต้า และรีเฟรชอัตโนมัติหลังรีเซ็ตปีใหม่หรือลบไฟล์ใน Danger Zone
- **9. ล็อกหน้า “รายงานพักร้อนคงเหลือ” ให้แสดงเฉพาะปีโควตาปัจจุบัน (`annualLeaveReportExport.js`, `AnnualLeaveReportPage.jsx`, `tests/annual-leave-report.test.cjs`):**
  - เพิ่ม `getCurrentAnnualLeaveReportYear()` แสดงเฉพาะปีโควตาล่าสุดที่มีใน `user_policies` (และใช้ปีปัจจุบันตามเวลาไทยหากยังไม่มีโควตา) พร้อมถอด Dropdown เลือกปีเก่าออกและแสดงป้าย `ปี YYYY` แบบอ่านอย่างเดียวข้างหัวข้อ เพื่อไม่ให้สับสนกับข้อมูลปีเก่าที่ถูกลบบางส่วนหลังรีเซ็ตขึ้นปีใหม่
- **10. ผลการตรวจสอบ:**
  - Unit Tests (`supabase-usage`, `annual-leave-report`, `attendance-score`, `sick-leave-and-user-quota`, `report-delete`, `annual-reset`, `holiday-persistence`): **49/49 passed**
  - Production Build (`npm run build`): ผ่านเรียบร้อย (`dist/assets/index-m319BK5j.js`, `3.73s`)

### 🔹 25 ธันวาคม 2026: ปุ่มดาวน์โหลดเอกสารแนบทั้งหมดเป็นไฟล์ ZIP ใน Danger Zone ข้อ 2 (Deploy Production แล้ว)

- **สถานะ:** บันทึกไว้ใน Git `main`, **Push ขึ้น `origin/main` และ Deploy GitHub Pages เรียบร้อยแล้ว**
- **รายละเอียด (`zipArchiveUtils.js`, `attachmentBackup.js`, `supabaseApi.js`, `SettingsPage.jsx`, `tests/zip-archive.test.cjs`):**
  - เพิ่มตัวสร้างไฟล์ ZIP แบบ Zero-dependency (PKZIP `STORE` + CRC-32 + UTF-8 flag `0x0800`) รองรับชื่อไฟล์ไทยและแตกไฟล์บน Windows/macOS ได้ปกติ พร้อม `00_สารบัญเอกสารแนบ.csv` (UTF-8 BOM)
  - ดาวน์โหลดไฟล์ทั้งหมดจาก Bucket `attachments` ขนานครั้งละ 4 ไฟล์ (Retry 1 ครั้ง + ปุ่มยกเลิกได้) แยกโฟลเดอร์ `01_เอกสารที่ผูกกับใบลา-ใบเตือน/` และ `02_ไฟล์เก่าพร้อมลบ/`
  - เพิ่มปุ่ม **`ดาวน์โหลดเอกสารทั้งหมด (.zip)`** และแถบความคืบหน้าใน **Danger Zone ข้อ 2** พร้อมล็อกปุ่มลบชั่วคราวระหว่างกำลังดาวน์โหลด
- **ผลการตรวจสอบ:**
  - Unit Tests (รวมเคสแตกไฟล์จริงด้วย Windows `.NET ZipFile::ExtractToDirectory`): **53/53 passed**
  - Production Build (`npm run build`): ผ่านเรียบร้อย (`dist/assets/index-BFYdXFBN.js`, `6.08s`)

### 🔹 1 มกราคม 2027: กู้คืนวันหยุดปี 2026 ครบ 36 วัน, แยกปี & ล็อกวันหยุดปีเก่าอัตโนมัติ และปรับข้อความแถบไม่หักคะแนน (Deploy Production แล้ว)

- **สถานะ:** บันทึกไว้ใน Git `main`, ติดตั้งข้อมูลวันหยุดปี 2026 ครบ 36 วันบน Supabase จริงแล้ว, **Push ขึ้น `origin/main` และ Deploy GitHub Pages เรียบร้อยแล้ว**
- **รายละเอียด (`20270101_restore_2026_holidays.sql`, `HolidayManagement.jsx`, `holiday-persistence.test.cjs`, `AttendanceScoreSection.jsx`):**
  - **กู้คืนวันหยุดปี `2026` (`20270101_restore_2026_holidays.sql`):** เพิ่มวันหยุดปี 2026 จากประกาศทางการครบ **36 วัน** (`19 นักขัตฤกษ์` + `17 วันหยุดบริษัทฯ`) แบบ `ON CONFLICT (date) DO NOTHING` โดยไม่กระทบวันหยุดปี `2027` (`36 วัน`) รวมทั้งหมด **`72 วัน`**
  - **แยกปี & ล็อกวันหยุดปีเก่า (`HolidayManagement.jsx`):** เพิ่ม Dropdown เลือกปี (เปิดมาแสดงปีปัจจุบัน), ล็อกปีที่ผ่านมาอัตโนมัติ (`🔒` ปิดเพิ่ม/แก้ไข/ลบ พร้อมปุ่ม `ปลดล็อกชั่วคราว` / `ล็อกกลับ`) และปุ่ม `คัดลอกวันหยุดจากปีก่อน` สำหรับปีใหม่ที่ยังว่างอยู่
  - **ปรับแถบไม่หักคะแนน (`AttendanceScoreSection.jsx`, `64e096f`):** นำตัวเลข `X วัน` ออกจากแถบ `ไม่หักคะแนน: ลาพักร้อน · ลาคลอด · ลาบวช` เพื่อป้องกันความสับสน
  - **ส่งออกวันที่ใน Excel เป็นชนิด Date แท้ (`reportExport.js`, `attendance-score.test.cjs`, `annual-leave-report.test.cjs`):** เพิ่ม `parseExcelDateSerial()` และอัปเกรด `buildCenteredXlsxBytes()` ให้แปลงคอลัมน์วันที่ (`วันที่เริ่ม`, `วันที่สิ้นสุด`, `วันที่เริ่มมีสิทธิ์`) เป็น Excel 1900 Date Serial พร้อม Format `dd/mm/yyyy` กึ่งกลางครบทั้ง 3 รายงาน (`รายงานการลา`, `รายงานขาด มาสาย ใบเตือน`, `รายงานพักร้อนคงเหลือ`) เพื่อให้ Excel แสดง `Date Filters` แยก **ปี → เดือน → วัน** ได้ทันที
- **ผลการตรวจสอบ:**
  - Unit Tests (รวมเทสต์แยกปี & ล็อก/ปลดล็อกวันหยุดปีเก่า และเทสต์ Excel Date แท้ทั้ง 3 รายงาน): **55/55 passed**
  - Production Build (`npm run build`): ผ่านเรียบร้อย (`dist/assets/index-KZvMZG6V.js`, `4.60s`)

## 🔮 4. แผนงานและพิมพ์เขียวการปรับปรุงในอนาคต (Future Roadmap & Notification Blueprint)

### งานที่เตรียมในเครื่อง 3 ตุลาคม 2026: SuperAdmin ลบรายการจากรายงาน

เพิ่ม Checkbox และลบรายการที่เลือกตามตัวกรองทุกหน้า รองรับ Desktop/Mobile, Confirmation, ป้องกันกดซ้ำ และอัปเดตข้อมูลกลางของโควตา/ปฏิทินหลังฐานข้อมูลยืนยัน เตรียม RPC ตรวจสิทธิ์ฝั่งฐานข้อมูลและคืนโควตาเฉพาะ Pending/Approved ใน Transaction เดียว โดยป้องกันคืนซ้ำ/ผิดปี และแบ่งโหลดรายงานกับโควตาให้ครบเกิน 1,000 แถว

ทดสอบอัตโนมัติ 16/16, Browser fixture, Build และ SQL ในตารางชั่วคราวแบบ Rollback ผ่าน ตรวจ Live Schema/RLS/FK/Trigger แล้ว พี่ต้นยอมรับเลขใบลาซ้ำกับประวัติที่ลบแล้ว จึงคง MAX+1 เดิม ไม่เพิ่ม Sequence ติดตั้ง RPC ใน Supabase LMS ตามอนุมัติ และหลังพี่ต้นอนุมัติจาก localhost ได้ Push/Deploy Frontend แล้ว: source `e81ea67`, Production asset `index-B3zzoeYG.js` HTTP 200, GitHub Pages status `built` ตรวจแล้วว่าผู้ไม่ล็อกอินถูกปฏิเสธ ไม่ลบใบลาจริงเพื่อทดสอบและไม่แก้ยอดโควตาเดิม รายละเอียด: `HANDOVER_REPORT_BULK_DELETE.md`

เพิ่มคอลัมน์ `จัดการ` ตาม OMS สำหรับ SuperAdmin เท่านั้น: ดูรายละเอียดด้วย Modal เดิม และลบรายรายการด้วย Confirmation/RPC/คืนโควตา Flow เดียวกับการลบที่เลือก พร้อมปุ่มใน Mobile Card; ตรวจ Desktop จริงบน localhost, viewport 390x700 ไม่ล้นแนวนอน และ Fixture ยืนยัน Admin ไม่เห็น Action แล้ว โดยไม่กดยืนยันลบข้อมูลจริง ก่อน Deploy Production สำเร็จตามหลักฐานข้างต้น

### 📧 สถาปัตยกรรมระบบแจ้งเตือนแบบไฮบริด (Hybrid Notification Architecture: Supabase + GAS)
จากข้อเสนอแนะของ **น้องจ๊ะ (Codex)** และ **พี่ต้น (P'Ton)** ได้ข้อสรุปแนวทางการปรับปรุงระบบแจ้งเตือนในอนาคตดังนี้:

#### 🔄 ลำดับการทำงาน (Workflow Pipeline):
1. **ผู้ใช้กดยื่นใบลา / อนุมัติ:** หน้าเว็บส่งเฉพาะ `request_id` (เช่น `LEV-0012`) ไปยัง **Supabase Edge Function**
2. **Supabase Edge Function (ป้อมปราการความปลอดภัยหลังบ้าน):**
   - ตรวจสอบ Supabase User Session & Authentication
   - ตรวจสอบ Role และสิทธิ์ของผู้ใช้งาน
   - ตรวจสอบ Rate Limit ป้องกันการกดส่งซ้ำ
   - อ่านรายละเอียดข้อมูลจริง (ชื่อพนักงาน, วันที่, ประเภทการลา, เหตุผล, ผู้อนุมัติ) จาก Supabase Database
   - ประกอบ HTML Email Template เดิมที่สวยงาม (รูปแบบเดิม 100%)
   - ส่งข้อมูลต่อไปยัง Google Apps Script พร้อมแนบ **`Secret Key`** ลับหลังบ้าน
3. **Google Apps Script (ตัวยิงส่งอีเมล - Email Dispatcher):**
   - ตรวจสอบ Secret Key ที่ส่งมาจาก Supabase
   - สั่ง Gmail / Google Workspace ของบริษัทให้ส่งอีเมลออกไปยังผู้รับปลายทางฟรี (สูงสุด 1,500 ฉบับ/วัน)

#### 💬 ระบบส่ง LINE 1:1 Direct Push:
- ย้าย `LINE_CHANNEL_ACCESS_TOKEN` จาก `.env` ฝั่งหน้าบ้าน ไปเก็บเป็น Supabase Secret หลังบ้าน
- ให้ Supabase Edge Function เป็นตัวส่งคำสั่ง Push Message ผ่าน LINE API โดยตรง

#### 🌟 ประโยชน์ที่จะได้รับ:
- **ความปลอดภัยระดับสูงสุด:** Frontend ไม่ถือ Token หรือ Webhook ลับใดๆ ป้องกันการยิง Spam ได้ 100%
- **ประหยัดค่าใช้จ่าย:** ใช้อีเมลบริษัทส่งฟรีผ่าน Google Workspace ต่อไปได้ตามปกติ ไม่ต้องเสียเงินซื้อ Email Service เพิ่ม
- **เนื้อหาคงเดิม 100%:** ผู้รับได้รับอีเมลหน้าตาเดิม สวยงาม ปุ่มกดเข้าสู่ระบบทำงานได้ตามปกติ

---

*เอกสารนี้ถูกบันทึกเพื่อเป็นคู่มือและประวัติการทำงาน ให้ทีมพัฒนา (พี่ต้น, น้องจ๊ะ, น้องแอ๊น) สามารถตรวจสอบและต่อยอดระบบได้อย่างราบรื่นค่ะ* 💕
