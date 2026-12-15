import {
  SICK_LEAVE_POLICY_TYPE,
  SICK_LEAVE_WITH_CERT,
  SICK_LEAVE_WITHOUT_CERT,
  isSickLeaveType,
  isSickLeaveWithCert,
  isSickLeaveWithoutCert,
  findUserPolicyForLeaveType
} from './leaveTypeUtils.js';

export const formatExcelDate = (d) => {
  if (!d) return '';
  const parts = String(d).split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return d;
};

/**
 * แปลงประเภทการลาสำหรับแสดงใน Excel
 * แยกชัดเจนระหว่าง "ลาป่วยมีใบรับรองแพทย์" และ "ลาป่วยไม่มีใบรับรองแพทย์"
 */
export const formatLeaveTypeForExport = (leaveType) => {
  const clean = typeof leaveType === 'string' ? leaveType.trim() : '';
  if (isSickLeaveWithCert(clean)) return SICK_LEAVE_WITH_CERT;
  if (isSickLeaveWithoutCert(clean)) return SICK_LEAVE_WITHOUT_CERT;
  if (clean.toLowerCase() === 'sick') return SICK_LEAVE_POLICY_TYPE;
  return clean;
};

/**
 * Sheet 1: รายงานการลารายรายการ (คงลำดับคอลัมน์เดิมครบถ้วน)
 */
export const buildReportDetailRows = (filteredRequests = [], users = []) => {
  return filteredRequests.map((r, index) => {
    const reqUser = users.find((u) => u.id === r.user_id);

    let periodText = 'ทั้งวัน';
    if (r.leave_period === 'Morning') periodText = 'เช้า';
    else if (r.leave_period === 'Afternoon') periodText = 'บ่าย';

    const statusLower = (r.status || '').toLowerCase();
    let statusText = 'รออนุมัติ';
    if (statusLower === 'approved') statusText = 'อนุมัติ';
    else if (statusLower === 'rejected') statusText = 'ไม่อนุมัติ';
    else if (statusLower === 'cancelled') statusText = 'ยกเลิก';

    return {
      'ลำดับ': index + 1,
      'รหัสคำขอ': r.id,
      'พนักงาน': reqUser?.fullname || r.user_id,
      'รหัสพนักงาน': reqUser?.employee_id || '',
      'ประเภท': formatLeaveTypeForExport(r.leave_type),
      'วันที่เริ่ม': formatExcelDate(r.date_start),
      'วันที่สิ้นสุด': formatExcelDate(r.date_end),
      'จำนวน(วัน)': Number(r.leave_duration) || 0,
      'ช่วง': periodText,
      'เหตุผล': r.description || '',
      'สถานะ': statusText
    };
  });
};

/**
 * Sheet 2: สรุปยอดวันลาแยกตามพนักงานและประเภทการลา
 * แยกชัดเจนระหว่าง "ลาป่วยมีใบรับรองแพทย์" และ "ลาป่วยไม่มีใบรับรองแพทย์" พร้อมสรุปรวมโควต้าลาป่วย
 */
export const buildReportSummaryRows = (
  filteredRequests = [],
  users = [],
  agencies = [],
  departments = [],
  leaveTypes = [],
  userPolicies = []
) => {
  const activeRequests = filteredRequests.filter((r) => {
    const s = (r.status || '').toLowerCase();
    return s !== 'rejected' && s !== 'cancelled';
  });

  // หาว่ามีข้อมูลเก่าที่บันทึกเป็น "ลาป่วย" เฉยๆ อยู่หรือไม่
  const hasLegacySick = activeRequests.some((r) => {
    const clean = (r.leave_type || '').trim();
    return isSickLeaveType(clean) && !isSickLeaveWithCert(clean) && !isSickLeaveWithoutCert(clean);
  });

  // รวบรวมประเภทการลาอื่นๆ (ที่ไม่ใช่กลุ่มลาป่วย) ตามลำดับ
  const otherTypeNames = [];
  const seenOther = new Set();
  const addOtherType = (name) => {
    const clean = typeof name === 'string' ? name.trim() : '';
    if (!clean || isSickLeaveType(clean) || seenOther.has(clean)) return;
    seenOther.add(clean);
    otherTypeNames.push(clean);
  };

  for (const lt of leaveTypes || []) {
    addOtherType(lt?.name);
  }
  for (const r of activeRequests) {
    addOtherType(r?.leave_type);
  }

  // จัดกลุ่มตามพนักงาน
  const byUserMap = new Map();
  for (const r of activeRequests) {
    const uid = r.user_id;
    if (!byUserMap.has(uid)) {
      byUserMap.set(uid, {
        user_id: uid,
        sickWithCert: 0,
        sickWithoutCert: 0,
        sickLegacy: 0,
        others: {},
        totalAll: 0
      });
    }
    const entry = byUserMap.get(uid);
    const days = Number(r.leave_duration) || 0;
    const cleanType = (r.leave_type || '').trim();

    if (isSickLeaveWithCert(cleanType)) {
      entry.sickWithCert += days;
    } else if (isSickLeaveWithoutCert(cleanType)) {
      entry.sickWithoutCert += days;
    } else if (isSickLeaveType(cleanType)) {
      entry.sickLegacy += days;
    } else {
      entry.others[cleanType] = (entry.others[cleanType] || 0) + days;
    }
    entry.totalAll += days;
  }

  const sortedEntries = Array.from(byUserMap.values()).sort((a, b) => {
    const numA = parseInt((a.user_id || '').replace(/[^0-9]/g, ''), 10) || 0;
    const numB = parseInt((b.user_id || '').replace(/[^0-9]/g, ''), 10) || 0;
    if (numA !== numB) return numA - numB;
    return (a.user_id || '').localeCompare(b.user_id || '');
  });

  return sortedEntries.map((entry, index) => {
    const reqUser = users.find((u) => u.id === entry.user_id);
    const agencyName = agencies?.find((a) => a.id === reqUser?.agency_id)?.name || reqUser?.agency_id || '-';
    const deptName = departments?.find((d) => d.id === reqUser?.department_id)?.name || reqUser?.department_id || '-';
    const totalSick = entry.sickWithCert + entry.sickWithoutCert + entry.sickLegacy;
    const sickPolicy = findUserPolicyForLeaveType(userPolicies, entry.user_id, SICK_LEAVE_POLICY_TYPE);
    const sickMax = sickPolicy ? Number(sickPolicy.max_days) : 30;
    const sickRemaining = Math.max(0, sickMax - totalSick);

    const row = {
      'ลำดับ': index + 1,
      'รหัสพนักงาน': reqUser?.employee_id || '',
      'พนักงาน': reqUser?.fullname || entry.user_id,
      'หน่วยงาน': agencyName,
      'ฝ่าย/แผนก': deptName,
      [`${SICK_LEAVE_WITH_CERT} (วัน)`]: entry.sickWithCert,
      [`${SICK_LEAVE_WITHOUT_CERT} (วัน)`]: entry.sickWithoutCert
    };

    if (hasLegacySick) {
      row['ลาป่วย (เดิม) (วัน)'] = entry.sickLegacy;
    }

    row['รวมลาป่วยทั้งหมด (วัน)'] = totalSick;
    row['สิทธิ์ลาป่วยรวม (วัน)'] = sickMax;
    row['ลาป่วยคงเหลือ (วัน)'] = sickRemaining;

    for (const typeName of otherTypeNames) {
      row[`${typeName} (วัน)`] = entry.others[typeName] || 0;
    }

    row['รวมวันลาทุกประเภท (วัน)'] = entry.totalAll;
    return row;
  });
};

export const computeExcelColWidths = (rows = []) => {
  if (!rows.length) return [];
  const headers = Object.keys(rows[0]);
  return headers.map((key) => {
    const maxLen = rows.reduce((max, row) => {
      const val = row[key] === null || row[key] === undefined ? '' : String(row[key]);
      return Math.max(max, val.length);
    }, key.length);
    return { wch: Math.min(Math.max(maxLen + 4, 10), 42) };
  });
};
