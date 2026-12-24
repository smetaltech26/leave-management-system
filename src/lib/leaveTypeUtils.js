export const SICK_LEAVE_POLICY_TYPE = 'ลาป่วย';
export const SICK_LEAVE_WITH_CERT = 'ลาป่วยมีใบรับรองแพทย์';
export const SICK_LEAVE_WITHOUT_CERT = 'ลาป่วยไม่มีใบรับรองแพทย์';
export const ANNUAL_LEAVE_TYPE = 'ลาพักร้อน';

export const SICK_LEAVE_SUBTYPES = [
  SICK_LEAVE_WITH_CERT,
  SICK_LEAVE_WITHOUT_CERT
];

const SICK_LEAVE_VARIANTS = new Set([
  SICK_LEAVE_POLICY_TYPE,
  SICK_LEAVE_WITH_CERT,
  SICK_LEAVE_WITHOUT_CERT,
  'sick',
  'sick leave'
]);

const FALLBACK_BASE_LEAVE_TYPES = [
  { id: 'fallback-sick', name: SICK_LEAVE_POLICY_TYPE, color: 'text-rose-500', bg: 'bg-rose-500' },
  { id: 'fallback-personal-paid', name: 'ลากิจได้รับค่าจ้าง', color: 'text-blue-500', bg: 'bg-blue-500' },
  { id: 'fallback-personal-unpaid', name: 'ลากิจไม่ได้รับค่าจ้าง', color: 'text-slate-500', bg: 'bg-slate-500' },
  { id: 'fallback-annual', name: 'ลาพักร้อน', color: 'text-amber-500', bg: 'bg-amber-500' },
  { id: 'fallback-maternity', name: 'ลาคลอด', color: 'text-pink-500', bg: 'bg-pink-500' },
  { id: 'fallback-ordain', name: 'ลาบวช', color: 'text-orange-500', bg: 'bg-orange-500' },
  { id: 'fallback-other', name: 'ลาอื่นๆ', color: 'text-purple-500', bg: 'bg-purple-500' }
];

export const STANDARD_QUOTA_DEFAULTS = [
  { leave_type: SICK_LEAVE_POLICY_TYPE, max_days: 30 },
  { leave_type: 'ลากิจได้รับค่าจ้าง', max_days: 3 },
  { leave_type: 'ลากิจไม่ได้รับค่าจ้าง', max_days: 15 },
  { leave_type: 'ลาพักร้อน', max_days: 6 },
  { leave_type: 'ลาอื่นๆ', max_days: 15 }
];

export const normalizeLeaveTypeName = (type) => (typeof type === 'string' ? type.trim() : '');

export const isSickLeaveType = (type) => {
  const normalized = normalizeLeaveTypeName(type);
  if (!normalized) return false;
  return SICK_LEAVE_VARIANTS.has(normalized) || SICK_LEAVE_VARIANTS.has(normalized.toLowerCase());
};

export const isSickLeaveWithCert = (type) => normalizeLeaveTypeName(type) === SICK_LEAVE_WITH_CERT;

export const isSickLeaveWithoutCert = (type) => normalizeLeaveTypeName(type) === SICK_LEAVE_WITHOUT_CERT;

export const isAttachmentRequiredForLeaveType = (type) => isSickLeaveWithCert(type);

export const isAnnualLeaveType = (type) => {
  const normalized = normalizeLeaveTypeName(type);
  if (!normalized) return false;
  const lower = normalized.toLowerCase();
  return (
    normalized === ANNUAL_LEAVE_TYPE ||
    normalized.includes('พักร้อน') ||
    lower === 'annual' ||
    lower === 'annual leave' ||
    lower === 'vacation'
  );
};

export const normalizeEffectiveDate = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    return null;
  }
  return trimmed;
};

export const formatDateDMY = (dateStr) => {
  const clean = normalizeEffectiveDate(dateStr);
  if (!clean) return dateStr || '';
  const [y, m, d] = clean.split('-');
  return `${d}/${m}/${y}`;
};

/**
 * ตรวจสอบสิทธิ์การลาพักร้อนตามวันที่เริ่มมีสิทธิ์ (effective_date)
 * กติกา: ยื่นล่วงหน้าได้ แต่เฉพาะวันที่เริ่มลาต้องเป็นตั้งแต่วันที่เริ่มมีสิทธิ์เป็นต้นไป (dateStart >= effective_date)
 */
export const checkAnnualLeaveEligibility = (leaveType, dateStart, policy) => {
  if (!isAnnualLeaveType(leaveType)) {
    return { eligible: true, effectiveDate: null, message: '' };
  }
  const effectiveDate = normalizeEffectiveDate(policy?.effective_date);
  if (!effectiveDate) {
    return { eligible: true, effectiveDate: null, message: '' };
  }
  const cleanStart = normalizeEffectiveDate(dateStart);
  if (!cleanStart || cleanStart < effectiveDate) {
    const formatted = formatDateDMY(effectiveDate);
    return {
      eligible: false,
      effectiveDate,
      message: `ไม่สามารถลาพักร้อนได้: คุณจะเริ่มมีสิทธิ์ลาพักร้อนตั้งแต่วันที่ ${formatted} เป็นต้นไป (สามารถยื่นล่วงหน้าได้เฉพาะวันลาตั้งแต่วันที่ ${formatted})`
    };
  }
  return { eligible: true, effectiveDate, message: '' };
};

/**
 * แปลงชื่อประเภทการลาให้เป็นชื่อกลุ่มโควต้าใน user_policies
 * โดย "ลาป่วยมีใบรับรองแพทย์" และ "ลาป่วยไม่มีใบรับรองแพทย์" ใช้โควต้า "ลาป่วย" ร่วมกัน
 */
export const getPolicyLeaveType = (type) => {
  const normalized = normalizeLeaveTypeName(type);
  if (isSickLeaveType(normalized)) return SICK_LEAVE_POLICY_TYPE;
  return normalized;
};

export const isSamePolicyLeaveType = (typeA, typeB) => {
  const policyA = getPolicyLeaveType(typeA);
  const policyB = getPolicyLeaveType(typeB);
  return Boolean(policyA && policyB && policyA === policyB);
};

export const getDefaultMaxDays = (leaveType) => {
  const policyType = getPolicyLeaveType(leaveType);
  if (policyType === SICK_LEAVE_POLICY_TYPE) return 30;
  if (policyType === 'ลาคลอด') return 120;
  if (policyType === 'ลากิจได้รับค่าจ้าง') return 3;
  if (policyType === 'ลากิจไม่ได้รับค่าจ้าง') return 15;
  if (policyType === 'ลาพักร้อน') return 6;
  if (policyType === 'ลาอื่นๆ') return 15;
  return 6;
};

/**
 * สร้างตัวเลือกประเภทการลาสำหรับฟอร์มยื่นคำขอ / แก้ไขคำขอ
 * แตก "ลาป่วย" ออกเป็น 2 ประเภทย่อย: ลาป่วยมีใบรับรองแพทย์ และ ลาป่วยไม่มีใบรับรองแพทย์
 */
export const getRequestLeaveTypeOptions = (leaveTypes = [], currentValue = '') => {
  const source = Array.isArray(leaveTypes) && leaveTypes.length > 0 ? leaveTypes : FALLBACK_BASE_LEAVE_TYPES;
  const options = [];
  const seen = new Set();

  const pushOption = (value, label = value, meta = {}) => {
    const cleanValue = normalizeLeaveTypeName(value);
    if (!cleanValue || seen.has(cleanValue)) return;
    seen.add(cleanValue);
    options.push({ value: cleanValue, label, ...meta });
  };

  for (const item of source) {
    const name = normalizeLeaveTypeName(item?.name);
    if (!name) continue;
    if (isSickLeaveType(name)) {
      pushOption(SICK_LEAVE_WITH_CERT, SICK_LEAVE_WITH_CERT, { isSickSubType: true, policyType: SICK_LEAVE_POLICY_TYPE });
      pushOption(SICK_LEAVE_WITHOUT_CERT, SICK_LEAVE_WITHOUT_CERT, { isSickSubType: true, policyType: SICK_LEAVE_POLICY_TYPE });
    } else {
      pushOption(name, name, { isSickSubType: false, policyType: name });
    }
  }

  // กรณีแก้ไขคำขอเก่าที่เคยบันทึกเป็น "ลาป่วย" เฉยๆ หรือประเภทที่ไม่มีใน list ปัจจุบัน
  const cleanCurrent = normalizeLeaveTypeName(currentValue);
  if (cleanCurrent && !seen.has(cleanCurrent)) {
    const legacyLabel = cleanCurrent === SICK_LEAVE_POLICY_TYPE
      ? 'ลาป่วย (รายการเดิม - สามารถเปลี่ยนเพื่อระบุใบรับรองแพทย์ได้)'
      : cleanCurrent;
    options.unshift({
      value: cleanCurrent,
      label: legacyLabel,
      isLegacy: true,
      isSickSubType: isSickLeaveType(cleanCurrent),
      policyType: getPolicyLeaveType(cleanCurrent)
    });
  }

  return options;
};

/**
 * สร้างตัวเลือกประเภทการลาสำหรับกำหนดโควต้า (Policy)
 * ยุบกลุ่มลาป่วยให้เหลือ "ลาป่วย" เพียง 1 โควต้า เพื่อใช้ร่วมกันทั้ง 2 ประเภทย่อย (30 วัน)
 */
export const getQuotaLeaveTypeOptions = (leaveTypes = []) => {
  const source = Array.isArray(leaveTypes) && leaveTypes.length > 0 ? leaveTypes : FALLBACK_BASE_LEAVE_TYPES;
  const options = [];
  const seen = new Set();

  for (const item of source) {
    const rawName = normalizeLeaveTypeName(item?.name);
    if (!rawName) continue;
    const policyName = getPolicyLeaveType(rawName);
    if (seen.has(policyName)) continue;
    seen.add(policyName);

    const isSick = policyName === SICK_LEAVE_POLICY_TYPE;
    options.push({
      id: item?.id || `quota-${policyName}`,
      name: policyName,
      color: item?.color || (isSick ? 'text-rose-500' : 'text-blue-500'),
      bg: item?.bg || (isSick ? 'bg-rose-500' : 'bg-blue-500'),
      isSharedSickQuota: isSick,
      hint: isSick ? 'ใช้ร่วมกันทั้งมีและไม่มีใบรับรองแพทย์' : ''
    });
  }

  return options;
};

/**
 * ดึงปีปฏิทิน (ค.ศ.) ของคำขอลาจาก date_start (แปลง พ.ศ. -> ค.ศ. อัตโนมัติหากเกิน 2400)
 */
export const getRequestCalendarYear = (request) => {
  const dateStr = request?.date_start;
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const y = Number(dateStr.slice(0, 4));
    if (Number.isFinite(y) && y > 0) return y > 2400 ? y - 543 : y;
  }
  if (request?.created_at) {
    const d = new Date(request.created_at);
    if (Number.isFinite(d.getTime())) return d.getFullYear();
  }
  return new Date().getFullYear();
};

/**
 * ตรวจสอบว่าคำขอลาอยู่ในเดือนพฤศจิกายน (11) หรือธันวาคม (12) หรือไม่
 */
export const isNovDecRequest = (request) => {
  const dateStr = request?.date_start;
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return false;
  const month = Number(dateStr.slice(5, 7));
  return month === 11 || month === 12;
};

/**
 * ตรวจสอบว่าคำขอลาควรแสดงในบล็อก "ประวัติคำขอลางานล่าสุดของคุณ" หน้าแรกหรือไม่
 * แสดงเฉพาะคำขอของพนักงานในปีโควต้าปัจจุบัน และซ่อนรายการที่ถูก archive ข้ามปี (exclude_from_quota = true)
 * โดยหน้ารายงานและปฏิทินยังคงแสดงข้อมูลที่ยังไม่ถูกลบครบทั้งหมด
 */
export const isRequestInCurrentHomeHistory = (
  request,
  userId,
  targetYear = new Date().getFullYear()
) => {
  if (!request || request.user_id !== userId) return false;
  if (request.exclude_from_quota === true) return false;
  return Number(getRequestCalendarYear(request)) === Number(targetYear);
};

/**
 * ตรวจสอบว่าคำขอลานี้ควรถูกนำมาคิดยอดโควต้าใช้ไปในปีเป้าหมายหรือไม่
 * - รายการที่ exclude_from_quota = true (เช่น พ.ย.–ธ.ค. ที่เก็บไว้หลังรีเซ็ต) จะไม่ถูกนำมาคิดโควต้า
 * - รายการที่อยู่นอกปีเป้าหมาย (quotaYear) จะไม่ถูกนำมาคิดโควต้า -> โควต้าเริ่มนับใหม่ 1 ม.ค. ทุกปี
 */
export const isRequestCountedInQuota = (request, quotaYear = new Date().getFullYear()) => {
  if (!request) return false;
  if (request.exclude_from_quota === true) return false;
  const status = String(request.status || '').toLowerCase();
  if (status === 'rejected' || status === 'cancelled') return false;
  const reqYear = getRequestCalendarYear(request);
  return Number(reqYear) === Number(quotaYear);
};

/**
 * คืนปีโควต้าที่ใช้งานล่าสุดของพนักงาน (เลือกปีล่าสุดที่มี >= ปีปัจจุบัน หรือปีปัจจุบัน)
 */
export const getActiveQuotaYearForUser = (userPolicies = [], userId, currentYear = new Date().getFullYear()) => {
  const rows = (userPolicies || []).filter((p) => p && p.user_id === userId && Number(p.year));
  if (rows.length === 0) return currentYear;
  const maxYear = Math.max(...rows.map((p) => Number(p.year)));
  if (maxYear >= currentYear) return maxYear;
  return rows.some((p) => Number(p.year) === currentYear) ? currentYear : maxYear;
};

/**
 * คืนรายการ user_policies เฉพาะปีที่ใช้งานล่าสุดของพนักงาน (ไม่ซ้ำหลายปี)
 */
export const getActivePoliciesForUser = (userPolicies = [], userId, currentYear = new Date().getFullYear()) => {
  if (!userId) return [];
  const rows = (userPolicies || []).filter((p) => p && p.user_id === userId);
  if (rows.length === 0) return [];
  const activeYear = getActiveQuotaYearForUser(rows, userId, currentYear);
  const yearRows = rows.filter((p) => !p.year || Number(p.year) === Number(activeYear));
  const byType = new Map();
  for (const p of yearRows) {
    const key = getPolicyLeaveType(p.leave_type);
    if (!key) continue;
    const prev = byType.get(key);
    if (!prev || Number(p.year) === Number(activeYear)) {
      byType.set(key, p);
    }
  }
  return Array.from(byType.values());
};

/**
 * ค้นหา policy ของพนักงานที่ตรงกับประเภทการลา (รองรับปีที่ใช้งานล่าสุดก่อน แล้วค่อย fallback)
 */
export const findUserPolicyForLeaveType = (userPolicies = [], userId, leaveType, targetYear = null) => {
  if (!userId || !leaveType) return null;
  const policyType = getPolicyLeaveType(leaveType);
  const matching = (userPolicies || []).filter(
    (p) => p && p.user_id === userId && isSamePolicyLeaveType(p.leave_type, policyType)
  );
  if (matching.length === 0) return null;
  const resolvedYear = targetYear || getActiveQuotaYearForUser(userPolicies, userId);
  return (
    matching.find((p) => Number(p.year) === Number(resolvedYear)) ||
    [...matching].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0))[0]
  );
};
