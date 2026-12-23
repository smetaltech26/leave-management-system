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

/**
 * จัดแนวข้อความทุกเซลล์ในไฟล์ .xlsx ให้อยู่กึ่งกลางทั้งแนวนอนและแนวตั้ง
 * (แถวหัวตารางตัวหนา + กึ่งกลาง / แถวข้อมูลปกติ + กึ่งกลาง)
 * ใช้ XLSX.CFB ที่มีมาในแพ็กเกจ xlsx โดยไม่ต้องติดตั้งแพ็กเกจเพิ่ม
 */
export const buildCenteredXlsxBytes = (XLSX, workbook) => {
  const raw = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const cfb = XLSX.CFB.read(new Uint8Array(raw), { type: 'array' });
  const decoder = new TextDecoder('utf-8');
  const encoder = new TextEncoder();

  const stylesEntry = XLSX.CFB.find(cfb, '/xl/styles.xml');
  if (!stylesEntry) {
    return new Uint8Array(raw);
  }

  let stylesXml = decoder.decode(new Uint8Array(stylesEntry.content));

  // เพิ่มฟอนต์ตัวหนาสำหรับหัวตารางแบบ dynamic ตามจำนวนฟอนต์เดิม
  const fontsMatch = stylesXml.match(/<fonts count="(\d+)">([\s\S]*?)<\/fonts>/);
  const existingFontCount = fontsMatch ? Number(fontsMatch[1]) : 1;
  const headerFontId = existingFontCount;
  if (fontsMatch) {
    stylesXml = stylesXml.replace(
      /<fonts count="\d+">[\s\S]*?<\/fonts>/,
      `<fonts count="${existingFontCount + 1}">${fontsMatch[2]}<font><b/><sz val="12"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font></fonts>`
    );
  }

  // เพิ่ม cellXfs สำหรับเซลล์ข้อมูลและหัวตารางแบบ dynamic
  const cellXfsMatch = stylesXml.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/);
  if (!cellXfsMatch) {
    return new Uint8Array(raw);
  }
  const existingXfCount = Number(cellXfsMatch[1]);
  const bodyStyleIdx = existingXfCount;
  const headerStyleIdx = existingXfCount + 1;

  const bodyXf = `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>`;
  const headerXf = `<xf numFmtId="0" fontId="${headerFontId}" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>`;

  stylesXml = stylesXml.replace(
    /<cellXfs count="\d+">[\s\S]*?<\/cellXfs>/,
    `<cellXfs count="${existingXfCount + 2}">${cellXfsMatch[2]}${bodyXf}${headerXf}</cellXfs>`
  );

  stylesEntry.content = encoder.encode(stylesXml);
  stylesEntry.size = stylesEntry.content.length;

  // ใส่ style index ให้ทุกเซลล์ในทุก worksheet (แทนที่ s="..." เดิมอย่างปลอดภัยถ้ามี)
  for (const fullPath of cfb.FullPaths) {
    if (!/^Root Entry\/xl\/worksheets\/sheet\d+\.xml$/i.test(fullPath)) continue;
    const sheetEntry = XLSX.CFB.find(cfb, fullPath);
    if (!sheetEntry) continue;

    let sheetXml = decoder.decode(new Uint8Array(sheetEntry.content));
    sheetXml = sheetXml.replace(/<row r="(\d+)"([^>]*)>([\s\S]*?)<\/row>/g, (_m, rowNum, rowAttrs, rowInner) => {
      const styleIdx = rowNum === '1' ? headerStyleIdx : bodyStyleIdx;
      const styledInner = rowInner.replace(/<c\b([^>]*)>/g, (_cm, cellAttrs) => {
        const cleanedAttrs = cellAttrs.replace(/\s+s="\d+"/g, '');
        return `<c${cleanedAttrs} s="${styleIdx}">`;
      });
      return `<row r="${rowNum}"${rowAttrs}>${styledInner}</row>`;
    });

    sheetEntry.content = encoder.encode(sheetXml);
    sheetEntry.size = sheetEntry.content.length;
  }

  return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip', compression: true }));
};

export const downloadCenteredWorkbook = (XLSX, workbook, fileName) => {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    XLSX.writeFile(workbook, fileName);
    return;
  }
  const bytes = buildCenteredXlsxBytes(XLSX, workbook);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
