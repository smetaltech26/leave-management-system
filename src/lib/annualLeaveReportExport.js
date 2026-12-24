import {
  isAnnualLeaveType,
  isRequestCountedInQuota,
  normalizeEffectiveDate,
  formatDateDMY
} from './leaveTypeUtils.js';
import { getBangkokTodayIso } from './attendanceScoreUtils.js';
import { computeExcelColWidths } from './reportExport.js';

export { computeExcelColWidths };

const round2 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

const compareEmployeeIdAsc = (a, b) => {
  const idA = String(a || '').trim();
  const idB = String(b || '').trim();
  if (!idA && !idB) return 0;
  if (!idA) return 1;
  if (!idB) return -1;
  const numA = Number(idA.replace(/\D/g, ''));
  const numB = Number(idB.replace(/\D/g, ''));
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
    return numA - numB;
  }
  return idA.localeCompare(idB, 'th');
};

/**
 * รวมรายการปีที่มีโควตาลาพักร้อนใน userPolicies (เรียงจากใหม่ไปเก่า)
 */
export const getAvailableAnnualLeaveYears = (userPolicies = [], now = new Date()) => {
  const yearSet = new Set();
  for (const p of userPolicies || []) {
    if (!p || !isAnnualLeaveType(p.leave_type)) continue;
    const y = Number(p.year);
    if (Number.isFinite(y) && y > 0) yearSet.add(y);
  }
  if (yearSet.size === 0) {
    return [Number(getBangkokTodayIso(now).slice(0, 4))];
  }
  return Array.from(yearSet).sort((a, b) => b - a);
};

/**
 * คืนปีโควตาลาพักร้อนปัจจุบัน (ปีล่าสุดที่มีใน userPolicies; หากไม่มีจะใช้ปีปัจจุบันตามเวลาไทย)
 * ใช้เพื่อแสดงเฉพาะข้อมูลปีปัจจุบันหลังรีเซ็ต โดยไม่นำปีเก่าที่ถูกลบบางส่วนมาแสดง
 */
export const getCurrentAnnualLeaveReportYear = (userPolicies = [], now = new Date()) =>
  getAvailableAnnualLeaveYears(userPolicies, now)[0];

/**
 * สร้างรายการพนักงานที่ยังมีวันลาพักร้อนคงเหลือ (> 0 วัน) สำหรับปีที่ระบุ
 */
export const buildRemainingAnnualLeaveRows = ({
  users = [],
  userPolicies = [],
  requests = [],
  agencies = [],
  departments = [],
  year,
  now = new Date()
}) => {
  const targetYear = Number(year) || getCurrentAnnualLeaveReportYear(userPolicies, now);
  const todayIso = getBangkokTodayIso(now);

  let totalWithQuotaCount = 0;
  const rows = [];

  for (const user of users || []) {
    if (!user?.id) continue;

    const pol = (userPolicies || []).find(
      (p) => p && p.user_id === user.id && isAnnualLeaveType(p.leave_type) && Number(p.year) === targetYear
    );
    if (!pol) continue;

    const maxDays = round2(Math.max(0, Number(pol.max_days) || 0));
    if (maxDays <= 0) continue;

    totalWithQuotaCount += 1;

    const matchingRequests = (requests || []).filter(
      (r) =>
        r &&
        r.user_id === user.id &&
        isAnnualLeaveType(r.leave_type) &&
        isRequestCountedInQuota(r, targetYear)
    );

    const approvedUsedDays = round2(
      matchingRequests
        .filter((r) => String(r.status || '').toLowerCase() === 'approved')
        .reduce((sum, r) => sum + Math.max(0, Number(r.leave_duration) || 0), 0)
    );
    const pendingUsedDays = round2(
      matchingRequests
        .filter((r) => String(r.status || '').toLowerCase() === 'pending')
        .reduce((sum, r) => sum + Math.max(0, Number(r.leave_duration) || 0), 0)
    );
    const usedDays = round2(approvedUsedDays + pendingUsedDays);
    const remainingDays = round2(Math.max(0, maxDays - usedDays));

    // แสดงเฉพาะพนักงานที่ยังใช้วันพักร้อนไม่หมด
    if (remainingDays <= 0) continue;

    const agencyName = agencies?.find((a) => a.id === user.agency_id)?.name || user.agency_id || 'SMT';
    const departmentName = departments?.find((d) => d.id === user.department_id)?.name || user.department_id || 'ทั่วไป';
    const effectiveDate = normalizeEffectiveDate(pol.effective_date);
    const isNotYetEffective = Boolean(effectiveDate && todayIso < effectiveDate);

    rows.push({
      userId: user.id,
      employeeId: user.employee_id || '',
      fullname: user.fullname || user.id,
      email: user.email || '',
      avatarUrl: user.avatar_url || '',
      agencyId: user.agency_id || '',
      agencyName,
      departmentId: user.department_id || '',
      departmentName,
      year: targetYear,
      maxDays,
      approvedUsedDays,
      pendingUsedDays,
      usedDays,
      remainingDays,
      usagePercent: Math.min(100, Math.round((usedDays / maxDays) * 100)),
      effectiveDate,
      isNotYetEffective
    });
  }

  rows.sort((a, b) => {
    if (b.remainingDays !== a.remainingDays) return b.remainingDays - a.remainingDays;
    const empCmp = compareEmployeeIdAsc(a.employeeId, b.employeeId);
    if (empCmp !== 0) return empCmp;
    return String(a.fullname || '').localeCompare(String(b.fullname || ''), 'th');
  });

  return {
    year: targetYear,
    rows,
    totalWithQuotaCount
  };
};

/**
 * เลือกรายการสำหรับ Export: หากมีพนักงานที่ติ๊กเลือก (และอยู่ในรายการตามตัวกรองปัจจุบัน)
 * จะ Export เฉพาะคนที่เลือก หากไม่ได้ติ๊กเลือกจะ Export ทั้งหมดตามตัวกรอง
 */
export const selectExportAnnualLeaveRows = (filteredRows = [], selectedUserIds = []) => {
  const safeRows = Array.isArray(filteredRows) ? filteredRows : [];
  if (!Array.isArray(selectedUserIds) || selectedUserIds.length === 0) {
    return safeRows;
  }
  const visibleIds = new Set(safeRows.map((row) => row.userId));
  const activeSelected = new Set(selectedUserIds.filter((id) => visibleIds.has(id)));
  if (activeSelected.size === 0) {
    return safeRows;
  }
  return safeRows.filter((row) => activeSelected.has(row.userId));
};

/**
 * Sheet 1: รายงานพักร้อนคงเหลือรายบุคคล
 */
export const buildRemainingAnnualLeaveExportRows = (rows = []) => {
  return rows.map((row, index) => ({
    'ลำดับ': index + 1,
    'รหัสพนักงาน': row.employeeId || '-',
    'พนักงาน': row.fullname,
    'หน่วยงาน': row.agencyName,
    'ฝ่าย/แผนก': row.departmentName,
    'ปีโควต้า': row.year,
    'สิทธิ์พักร้อน (วัน)': row.maxDays,
    'ใช้ไปแล้ว (วัน)': row.usedDays,
    'รออนุมัติ (วัน)': row.pendingUsedDays,
    'พักร้อนคงเหลือ (วัน)': row.remainingDays,
    'วันที่เริ่มมีสิทธิ์': row.effectiveDate ? formatDateDMY(row.effectiveDate) : '-'
  }));
};

/**
 * Sheet 2: สรุปวันพักร้อนคงเหลือแยกตามหน่วยงานและฝ่าย/แผนก
 */
export const buildRemainingAnnualLeaveDeptSummaryRows = (rows = []) => {
  const byDept = new Map();
  for (const row of rows) {
    const key = `${row.agencyName}|||${row.departmentName}`;
    if (!byDept.has(key)) {
      byDept.set(key, {
        agencyName: row.agencyName,
        departmentName: row.departmentName,
        employeeCount: 0,
        maxDays: 0,
        usedDays: 0,
        remainingDays: 0
      });
    }
    const entry = byDept.get(key);
    entry.employeeCount += 1;
    entry.maxDays = round2(entry.maxDays + row.maxDays);
    entry.usedDays = round2(entry.usedDays + row.usedDays);
    entry.remainingDays = round2(entry.remainingDays + row.remainingDays);
  }

  return Array.from(byDept.values())
    .sort((a, b) => {
      if (b.remainingDays !== a.remainingDays) return b.remainingDays - a.remainingDays;
      const agCmp = a.agencyName.localeCompare(b.agencyName, 'th');
      if (agCmp !== 0) return agCmp;
      return a.departmentName.localeCompare(b.departmentName, 'th');
    })
    .map((entry, index) => ({
      'ลำดับ': index + 1,
      'หน่วยงาน': entry.agencyName,
      'ฝ่าย/แผนก': entry.departmentName,
      'จำนวนพนักงานที่เหลือสิทธิ์ (คน)': entry.employeeCount,
      'สิทธิ์พักร้อนรวม (วัน)': entry.maxDays,
      'ใช้ไปแล้วรวม (วัน)': entry.usedDays,
      'พักร้อนคงเหลือรวม (วัน)': entry.remainingDays
    }));
};
