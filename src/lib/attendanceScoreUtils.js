import {
  isSickLeaveType,
  isSickLeaveWithCert,
  isSickLeaveWithoutCert,
  isAnnualLeaveType,
  normalizeLeaveTypeName
} from './leaveTypeUtils.js';

export const MAX_ATTENDANCE_SCORE = 100;
export const MIN_ATTENDANCE_SCORE = 0;
export const SICK_WITH_CERT_FREE_DAYS = 12;

export const DASHBOARD_SCORE_SALARY_PERM_ID = 'dashboardScoreSalary';
export const DASHBOARD_SCORE_BONUS_PERM_ID = 'dashboardScoreBonus';

const DASHBOARD_SCORE_DEFAULT_LABELS = {
  [DASHBOARD_SCORE_SALARY_PERM_ID]: 'Dashboard คะแนนปรับเงินเดือน (หน้าแรก)',
  [DASHBOARD_SCORE_BONUS_PERM_ID]: 'Dashboard คะแนนโบนัส (หน้าแรก)'
};

const DASHBOARD_VISIBILITY_ROLES = ['SuperAdmin', 'Admin', 'SuperUser', 'User'];

/**
 * ตรวจสอบสิทธิ์การแสดงผลบล็อก Dashboard คะแนนหน้าแรกตาม Role
 * (normalize 'Employee' -> 'User' และคืน true เป็นค่าเริ่มต้นหากยังไม่มีแถวใน role_permissions)
 */
export const isDashboardScoreCardVisible = (permissions = [], permId, role) => {
  if (!role) return false;
  const normalizedRole = role === 'Employee' ? 'User' : role;
  const perm = (permissions || []).find((p) => p?.MenuItems === permId);
  if (!perm) return true;
  return perm[normalizedRole] === true;
};

/**
 * คืน permissions array ใหม่ที่เปิด/ปิดการแสดงผลบล็อก Dashboard คะแนนที่ระบุครบทุก Role
 */
export const toggleDashboardScoreVisibilityInPermissions = (
  permissions = [],
  targetPermIds = [],
  nextVisible = true
) => {
  const safePerms = Array.isArray(permissions) ? permissions : [];
  const targets = Array.from(new Set((targetPermIds || []).filter(Boolean)));
  if (targets.length === 0) return safePerms;

  const visibleBool = Boolean(nextVisible);
  const foundSet = new Set();

  const updated = safePerms.map((perm) => {
    if (!perm || !targets.includes(perm.MenuItems)) return perm;
    foundSet.add(perm.MenuItems);
    const nextPerm = { ...perm };
    for (const r of DASHBOARD_VISIBILITY_ROLES) {
      nextPerm[r] = visibleBool;
    }
    return nextPerm;
  });

  for (const id of targets) {
    if (foundSet.has(id)) continue;
    const newEntry = {
      MenuItems: id,
      'เมนู': DASHBOARD_SCORE_DEFAULT_LABELS[id] || id
    };
    for (const r of DASHBOARD_VISIBILITY_ROLES) {
      newEntry[r] = visibleBool;
    }
    updated.push(newEntry);
  }

  return updated;
};

export const PENALTY_RATES = Object.freeze({
  sickWithCertExcessPerDay: 0.25,
  sickWithoutCertPerDay: 0.5,
  personalAndOtherPerDay: 0.75,
  absentPerDay: 1,
  latePerDay: 0.25,
  verbalWarningPerItem: 2,
  writtenWarningPerItem: 3,
  suspensionPerItem: 5
});

export const DISCIPLINE_RECORD_TYPES = Object.freeze([
  {
    key: 'late',
    label: 'มาสาย',
    shortLabel: 'มาสาย',
    unit: 'วัน',
    penalty: PENALTY_RATES.latePerDay,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30',
    accentClass: 'text-amber-600 dark:text-amber-400',
    activeTabClass: 'bg-amber-500 text-white border-amber-500 shadow-sm'
  },
  {
    key: 'absent',
    label: 'ขาดงาน',
    shortLabel: 'ขาดงาน',
    unit: 'วัน',
    penalty: PENALTY_RATES.absentPerDay,
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30',
    accentClass: 'text-rose-600 dark:text-rose-400',
    activeTabClass: 'bg-rose-700 text-white border-rose-700 shadow-sm'
  },
  {
    key: 'verbal_warning',
    label: 'ใบเตือนด้วยวาจา',
    shortLabel: 'เตือนวาจา',
    unit: 'ใบ',
    penalty: PENALTY_RATES.verbalWarningPerItem,
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30',
    accentClass: 'text-orange-600 dark:text-orange-400',
    activeTabClass: 'bg-orange-500 text-white border-orange-500 shadow-sm'
  },
  {
    key: 'written_warning',
    label: 'ใบเตือนด้วยลายลักษณ์อักษร',
    shortLabel: 'เตือนลายลักษณ์ฯ',
    unit: 'ใบ',
    penalty: PENALTY_RATES.writtenWarningPerItem,
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30',
    accentClass: 'text-rose-600 dark:text-rose-400',
    activeTabClass: 'bg-rose-600 text-white border-rose-600 shadow-sm'
  },
  {
    key: 'suspension',
    label: 'พักงาน',
    shortLabel: 'พักงาน',
    unit: 'ครั้ง',
    penalty: PENALTY_RATES.suspensionPerItem,
    badgeClass: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/30',
    accentClass: 'text-red-600 dark:text-red-400',
    activeTabClass: 'bg-red-700 text-white border-red-700 shadow-sm'
  }
]);

export const getDisciplineTypeMeta = (recordType) =>
  DISCIPLINE_RECORD_TYPES.find((item) => item.key === recordType) || DISCIPLINE_RECORD_TYPES[0];

const round2 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

/**
 * แปลงวันที่เป็นรูปแบบ YYYY-MM-DD (ตัดเวลา และแปลงปี พ.ศ. > 2400 เป็น ค.ศ.)
 */
export const normalizeIsoDate = (dateInput) => {
  if (!dateInput) return '';
  if (typeof dateInput === 'string') {
    const clean = dateInput.trim().split('T')[0];
    const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return '';
    let year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year > 2400) year -= 543;
    const normalized = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const parsed = new Date(`${normalized}T00:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized) {
      return '';
    }
    return normalized;
  }
  if (dateInput instanceof Date && Number.isFinite(dateInput.getTime())) {
    return dateInput.toISOString().slice(0, 10);
  }
  return '';
};

/**
 * คืนวันที่ปัจจุบัน (YYYY-MM-DD) ตามเวลาประเทศไทย (Asia/Bangkok)
 */
export const getBangkokTodayIso = (now = new Date()) => {
  const dateObj = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(dateObj.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(dateObj);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below if Intl timeZone is unavailable
  }
  const shifted = new Date(dateObj.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
};

/**
 * สร้าง object รอบประเมินคะแนน 21/11/startYear - 20/11/(startYear+1)
 */
export const buildScoreCycle = (startYear) => {
  const y = Number(startYear);
  const endYear = y + 1;
  return {
    key: `${y}-${endYear}`,
    type: 'bonus',
    startYear: y,
    endYear,
    startDate: `${y}-11-21`,
    endDate: `${endYear}-11-20`,
    label: `21/11/${y} - 20/11/${endYear}`,
    shortLabel: `${y}/${endYear}`,
    ruleRangeLabel: '21 พ.ย. – 20 พ.ย.'
  };
};

/**
 * คำนวณรอบประเมินคะแนนจากวันที่ระบุ (กติกา: 21 พ.ย. – 20 พ.ย. ของปีถัดไป)
 */
export const getScoreCycleForDate = (dateInput) => {
  const iso = normalizeIsoDate(dateInput) || getBangkokTodayIso();
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const startYear = month > 11 || (month === 11 && day >= 21) ? year : year - 1;
  return buildScoreCycle(startYear);
};

export const getCurrentScoreCycle = (now = new Date()) =>
  getScoreCycleForDate(getBangkokTodayIso(now));

/**
 * สร้าง object รอบประเมินปรับเงินเดือน 21/03/startYear - 20/03/(startYear+1)
 */
export const buildSalaryScoreCycle = (startYear) => {
  const y = Number(startYear);
  const endYear = y + 1;
  return {
    key: `salary-${y}-${endYear}`,
    type: 'salary',
    startYear: y,
    endYear,
    startDate: `${y}-03-21`,
    endDate: `${endYear}-03-20`,
    label: `21/03/${y} - 20/03/${endYear}`,
    shortLabel: `${y}/${endYear}`,
    ruleRangeLabel: '21 มี.ค. – 20 มี.ค.'
  };
};

/**
 * คำนวณรอบประเมินปรับเงินเดือนจากวันที่ระบุ (กติกา: 21 มี.ค. – 20 มี.ค. ของปีถัดไป)
 */
export const getSalaryScoreCycleForDate = (dateInput) => {
  const iso = normalizeIsoDate(dateInput) || getBangkokTodayIso();
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const startYear = month > 3 || (month === 3 && day >= 21) ? year : year - 1;
  return buildSalaryScoreCycle(startYear);
};

export const getCurrentSalaryScoreCycle = (now = new Date()) =>
  getSalaryScoreCycleForDate(getBangkokTodayIso(now));

export const isDateInScoreCycle = (dateInput, cycle) => {
  const iso = normalizeIsoDate(dateInput);
  if (!iso || !cycle?.startDate || !cycle?.endDate) return false;
  return iso >= cycle.startDate && iso <= cycle.endDate;
};

/**
 * รวมรายการรอบประเมินที่มีข้อมูล + รอบปัจจุบัน (เรียงจากใหม่ไปเก่า)
 */
export const getAvailableScoreCycles = (requests = [], disciplineRecords = [], now = new Date()) => {
  const byKey = new Map();
  const addCycle = (cycle) => {
    if (cycle && !byKey.has(cycle.key)) {
      byKey.set(cycle.key, cycle);
    }
  };

  addCycle(getCurrentScoreCycle(now));

  for (const req of requests || []) {
    const iso = normalizeIsoDate(req?.date_start);
    if (iso) addCycle(getScoreCycleForDate(iso));
  }

  for (const rec of disciplineRecords || []) {
    const iso = normalizeIsoDate(rec?.record_date);
    if (iso) addCycle(getScoreCycleForDate(iso));
  }

  return Array.from(byKey.values()).sort((a, b) => b.startYear - a.startYear);
};

/**
 * ตรวจสอบว่าช่วงวันที่ [startA, endA] ทับซ้อนกับ [startB, endB] หรือไม่
 */
export const areDateRangesOverlapping = (startA, endA, startB, endB) => {
  const a1 = normalizeIsoDate(startA);
  const a2 = normalizeIsoDate(endA) || a1;
  const b1 = normalizeIsoDate(startB);
  const b2 = normalizeIsoDate(endB) || b1;
  if (!a1 || !b1) return false;
  return a1 <= b2 && b1 <= a2;
};

/**
 * ตรวจสอบว่าวันที่ระบุเป็นวันหยุดตามปฏิทินบริษัทหรือไม่
 * กติกาตรงกับ LeaveFormModal: ทำงาน จ.-ส. เว้นวันอาทิตย์ (0) และวันหยุดในตาราง holidays
 */
export const getNonWorkingDayReason = (dateInput, holidays = []) => {
  const iso = normalizeIsoDate(dateInput);
  if (!iso) return null;

  const matchedHoliday = (holidays || []).find((h) => normalizeIsoDate(h?.date) === iso);
  if (matchedHoliday) {
    const title = typeof matchedHoliday.title === 'string' ? matchedHoliday.title.trim() : '';
    return {
      date: iso,
      type: 'holiday',
      reason: title ? `วันหยุดประจำปี (${title})` : 'วันหยุดประจำปี'
    };
  }

  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isFinite(parsed.getTime()) && parsed.getUTCDay() === 0) {
    return {
      date: iso,
      type: 'sunday',
      reason: 'วันอาทิตย์ (วันหยุดประจำสัปดาห์)'
    };
  }

  return null;
};

/**
 * คำนวณจำนวนวันทำงานจริงในช่วงวันที่พักงาน (ไม่นับวันอาทิตย์และวันหยุดบริษัท)
 * valid === true เมื่อมีวันทำงานอย่างน้อย 1 วัน และวันเริ่ม/วันสิ้นสุดไม่ใช่วันหยุด
 */
export const calculateWorkingDaysInRange = (startDateInput, endDateInput, holidays = []) => {
  const startDate = normalizeIsoDate(startDateInput);
  const hasExplicitEnd = Boolean(normalizeIsoDate(endDateInput));
  const endDate = hasExplicitEnd ? normalizeIsoDate(endDateInput) : startDate;

  if (!startDate || !endDate || endDate < startDate) {
    return {
      valid: false,
      workingDays: 0,
      totalCalendarDays: 0,
      excludedNonWorkingDays: [],
      startNonWorking: null,
      endNonWorking: null
    };
  }

  const startNonWorking = getNonWorkingDayReason(startDate, holidays);
  const endNonWorking = hasExplicitEnd ? getNonWorkingDayReason(endDate, holidays) : null;

  let workingDays = 0;
  let totalCalendarDays = 0;
  const excludedNonWorkingDays = [];

  const curr = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (curr <= end) {
    const currIso = curr.toISOString().slice(0, 10);
    totalCalendarDays += 1;
    const nonWorking = getNonWorkingDayReason(currIso, holidays);
    if (nonWorking) {
      excludedNonWorkingDays.push(nonWorking);
    } else {
      workingDays += 1;
    }
    curr.setUTCDate(curr.getUTCDate() + 1);
  }

  return {
    valid: workingDays > 0 && !startNonWorking && !endNonWorking,
    workingDays,
    totalCalendarDays,
    excludedNonWorkingDays,
    startNonWorking,
    endNonWorking
  };
};

/**
 * จำแนกประเภทการลาเพื่อใช้คำนวณการหักคะแนน
 */
export const classifyLeaveTypeForScore = (leaveType, attachments = []) => {
  const normalized = normalizeLeaveTypeName(leaveType);
  if (!normalized) return 'personal_and_other';
  const lower = normalized.toLowerCase();

  if (normalized.includes('ขาดงาน') || lower.includes('absent')) {
    return 'absent';
  }
  if (normalized.includes('พักงาน') || lower.includes('suspend')) {
    return 'suspension';
  }
  if (isAnnualLeaveType(normalized)) {
    return 'exempt_annual';
  }
  if (normalized.includes('คลอด') || lower.includes('maternity')) {
    return 'exempt_maternity';
  }
  if (normalized.includes('บวช') || lower.includes('ordain')) {
    return 'exempt_ordain';
  }
  if (isSickLeaveWithCert(normalized)) {
    return 'sick_with_cert';
  }
  if (isSickLeaveWithoutCert(normalized)) {
    return 'sick_without_cert';
  }
  if (isSickLeaveType(normalized)) {
    return Array.isArray(attachments) && attachments.length > 0
      ? 'sick_with_cert'
      : 'sick_without_cert';
  }

  // ลากิจได้รับค่าจ้าง, ลากิจไม่ได้รับค่าจ้าง, ลาอื่นๆ และประเภทอื่นที่ไม่ได้ยกเว้น -> หัก 0.75/วัน
  return 'personal_and_other';
};

export const getScoreTone = (score) => {
  const s = Number(score) || 0;
  if (s >= 90) {
    return {
      key: 'good',
      label: 'ดีเยี่ยม',
      stroke: '#10b981',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      badgeClass: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30',
      softBgClass: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/40'
    };
  }
  if (s >= 75) {
    return {
      key: 'warning',
      label: 'ปานกลาง',
      stroke: '#f59e0b',
      textClass: 'text-amber-600 dark:text-amber-400',
      badgeClass: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30',
      softBgClass: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/40'
    };
  }
  return {
    key: 'critical',
    label: 'ควรปรับปรุง',
    stroke: '#e11d48',
    textClass: 'text-rose-600 dark:text-rose-400',
    badgeClass: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30',
    softBgClass: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/40'
  };
};

export const formatScoreNumber = (value) => {
  const rounded = round2(value);
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0$/, '');
};

export const formatScoreFixed2 = (value) => round2(value).toFixed(2);

/**
 * ฟอร์แมตวันที่ YYYY-MM-DD -> DD/MM/YYYY
 */
export const formatCycleDateDMY = (dateInput) => {
  const iso = normalizeIsoDate(dateInput);
  if (!iso) return dateInput || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export const formatLateTime = (timeStr) => {
  if (!timeStr || typeof timeStr !== 'string') return '';
  return timeStr.trim().slice(0, 5);
};

export const formatDayPeriodSuffix = (dayPeriod) => {
  if (dayPeriod === 'Morning') return 'เช้า';
  if (dayPeriod === 'Afternoon') return 'บ่าย';
  return '';
};

/**
 * คำนวณจำนวนวันขาดงานจากรายการ employee_discipline_records
 * รองรับครึ่งวันเช้า/บ่าย (0.5 วัน) เมื่อเลือกวันเดียวที่เป็นวันทำงานจริง
 */
export const getDisciplineAbsentDays = (rec, holidays = []) => {
  if (!rec) return 0;
  const startDate = normalizeIsoDate(rec.record_date);
  const endDate = normalizeIsoDate(rec.end_date) || startDate;
  const info = calculateWorkingDaysInRange(startDate, endDate, holidays);
  const workingDays = Math.max(0, Number(info.workingDays) || 0);
  const isSingleDay = Boolean(startDate && startDate === endDate);
  if (isSingleDay && workingDays === 1 && (rec.day_period === 'Morning' || rec.day_period === 'Afternoon')) {
    return 0.5;
  }
  return workingDays;
};

/**
 * ดึงประวัติมาสาย ขาดงาน ใบเตือน และพักงานทั้งหมดของพนักงาน (ไม่จำกัดรอบวันที่)
 * ใช้ในหน้าบันทึกมาสาย & ใบเตือน และ Modal เพื่อให้ SuperAdmin ดู/แก้ไข/ลบรายการได้ทุกวันที่
 * (ยังคงตัดซ้ำ Option A กับใบลาขาดงาน/พักงานที่ Approved แล้ว)
 */
export const getEmployeeAllDisciplineHistory = ({
  userId,
  requests = [],
  disciplineRecords = [],
  holidays = []
}) => {
  if (!userId) {
    return {
      records: [],
      dedupedLeaveAbsences: [],
      dedupedLeaveSuspensions: [],
      counts: {
        lateCount: 0,
        absentDays: 0,
        verbalWarningCount: 0,
        writtenWarningCount: 0,
        totalWarningCount: 0,
        suspensionCount: 0,
        totalHistoryCount: 0
      }
    };
  }

  const records = (disciplineRecords || [])
    .filter((rec) => rec && rec.user_id === userId)
    .sort((a, b) => {
      const dateCmp = normalizeIsoDate(b.record_date).localeCompare(normalizeIsoDate(a.record_date));
      if (dateCmp !== 0) return dateCmp;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

  const leaveAbsences = [];
  const leaveSuspensions = [];
  for (const req of requests || []) {
    if (!req || req.user_id !== userId) continue;
    if (String(req.status || '').toLowerCase() !== 'approved') continue;
    const category = classifyLeaveTypeForScore(req.leave_type, req.attachments);
    if (category === 'absent') leaveAbsences.push(req);
    else if (category === 'suspension') leaveSuspensions.push(req);
  }

  const disciplineAbsences = records.filter((r) => r.record_type === 'absent');
  const disciplineSuspensions = records.filter((r) => r.record_type === 'suspension');

  const dedupedLeaveAbsences = leaveAbsences.filter((req) => {
    const reqStart = req.date_start;
    const reqEnd = req.date_end || req.date_start;
    return !disciplineAbsences.some((rec) =>
      areDateRangesOverlapping(reqStart, reqEnd, rec.record_date, rec.end_date || rec.record_date)
    );
  });

  const dedupedLeaveSuspensions = leaveSuspensions.filter((req) => {
    const reqStart = req.date_start;
    const reqEnd = req.date_end || req.date_start;
    return !disciplineSuspensions.some((rec) =>
      areDateRangesOverlapping(reqStart, reqEnd, rec.record_date, rec.end_date || rec.record_date)
    );
  });

  const lateCount = records.filter((r) => r.record_type === 'late').length;
  const verbalWarningCount = records.filter((r) => r.record_type === 'verbal_warning').length;
  const writtenWarningCount = records.filter((r) => r.record_type === 'written_warning').length;
  const totalWarningCount = verbalWarningCount + writtenWarningCount;
  const disciplineAbsentDays = disciplineAbsences.reduce(
    (sum, rec) => sum + getDisciplineAbsentDays(rec, holidays),
    0
  );
  const leaveOnlyAbsentDays = dedupedLeaveAbsences.reduce(
    (sum, req) => sum + Math.max(0, Number(req.leave_duration) || 0),
    0
  );
  const absentDays = round2(disciplineAbsentDays + leaveOnlyAbsentDays);
  const suspensionCount = disciplineSuspensions.length + dedupedLeaveSuspensions.length;
  const totalHistoryCount = records.length + dedupedLeaveAbsences.length + dedupedLeaveSuspensions.length;

  return {
    records,
    dedupedLeaveAbsences,
    dedupedLeaveSuspensions,
    counts: {
      lateCount,
      absentDays,
      verbalWarningCount,
      writtenWarningCount,
      totalWarningCount,
      suspensionCount,
      totalHistoryCount
    }
  };
};

/**
 * คำนวณคะแนนขาด ลา มาสาย และใบเตือนของพนักงานในรอบประเมินที่ระบุ
 * สำคัญ: ไม่ตัดใบลาที่ exclude_from_quota === true ออก เพื่อให้ใบลา 21 พ.ย.–31 ธ.ค.
 * ที่เก็บรักษาไว้หลังกดรีเซ็ตขึ้นปีใหม่ยังคงถูกนำมาคิดคะแนนครบถ้วน
 */
export const calculateAttendanceScore = ({
  userId,
  requests = [],
  disciplineRecords = [],
  holidays = [],
  cycle = getCurrentScoreCycle()
}) => {
  const resolvedCycle = cycle || getCurrentScoreCycle();

  const approvedLeavesInCycle = (requests || []).filter((req) => {
    if (!req || req.user_id !== userId) return false;
    if (String(req.status || '').toLowerCase() !== 'approved') return false;
    return isDateInScoreCycle(req.date_start, resolvedCycle);
  });

  const cycleDisciplineRecords = (disciplineRecords || [])
    .filter((rec) => {
      if (!rec || rec.user_id !== userId) return false;
      return isDateInScoreCycle(rec.record_date, resolvedCycle);
    })
    .sort((a, b) => {
      const dateCmp = normalizeIsoDate(b.record_date).localeCompare(normalizeIsoDate(a.record_date));
      if (dateCmp !== 0) return dateCmp;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

  let sickWithCertDays = 0;
  let sickWithoutCertDays = 0;
  let personalAndOtherDays = 0;
  let annualDays = 0;
  let maternityDays = 0;
  let ordainDays = 0;
  const leaveAbsences = [];
  const leaveSuspensions = [];

  for (const req of approvedLeavesInCycle) {
    const duration = Math.max(0, Number(req.leave_duration) || 0);
    const category = classifyLeaveTypeForScore(req.leave_type, req.attachments);
    switch (category) {
      case 'sick_with_cert':
        sickWithCertDays += duration;
        break;
      case 'sick_without_cert':
        sickWithoutCertDays += duration;
        break;
      case 'personal_and_other':
        personalAndOtherDays += duration;
        break;
      case 'absent':
        leaveAbsences.push(req);
        break;
      case 'suspension':
        leaveSuspensions.push(req);
        break;
      case 'exempt_annual':
        annualDays += duration;
        break;
      case 'exempt_maternity':
        maternityDays += duration;
        break;
      case 'exempt_ordain':
        ordainDays += duration;
        break;
      default:
        personalAndOtherDays += duration;
        break;
    }
  }

  const lateRecords = cycleDisciplineRecords.filter((r) => r.record_type === 'late');
  const disciplineAbsences = cycleDisciplineRecords.filter((r) => r.record_type === 'absent');
  const verbalWarnings = cycleDisciplineRecords.filter((r) => r.record_type === 'verbal_warning');
  const writtenWarnings = cycleDisciplineRecords.filter((r) => r.record_type === 'written_warning');
  const disciplineSuspensions = cycleDisciplineRecords.filter((r) => r.record_type === 'suspension');

  // Option A (ขาดงาน): นับขาดงานจากทั้งเมนูใหม่ (ตามวันทำงานจริง รองรับครึ่งวันเช้า/บ่าย) และใบลา 'ขาดงาน' ที่ Approved โดยไม่หักซ้ำเมื่อวันที่ทับซ้อนกัน
  const disciplineAbsentDays = disciplineAbsences.reduce(
    (sum, rec) => sum + getDisciplineAbsentDays(rec, holidays),
    0
  );

  const dedupedLeaveAbsences = leaveAbsences.filter((req) => {
    const reqStart = req.date_start;
    const reqEnd = req.date_end || req.date_start;
    return !disciplineAbsences.some((rec) =>
      areDateRangesOverlapping(reqStart, reqEnd, rec.record_date, rec.end_date || rec.record_date)
    );
  });

  const leaveOnlyAbsentDays = dedupedLeaveAbsences.reduce(
    (sum, req) => sum + Math.max(0, Number(req.leave_duration) || 0),
    0
  );

  // Option A (พักงาน): นับพักงานจากทั้งเมนูใหม่ และใบลา 'พักงาน' ที่ Approved โดยไม่หักซ้ำเมื่อวันที่ทับซ้อนกัน
  const dedupedLeaveSuspensions = leaveSuspensions.filter((req) => {
    const reqStart = req.date_start;
    const reqEnd = req.date_end || req.date_start;
    return !disciplineSuspensions.some((rec) =>
      areDateRangesOverlapping(reqStart, reqEnd, rec.record_date, rec.end_date || rec.record_date)
    );
  });

  const roundedSickWithCertDays = round2(sickWithCertDays);
  const roundedSickWithoutCertDays = round2(sickWithoutCertDays);
  const roundedPersonalAndOtherDays = round2(personalAndOtherDays);
  const roundedDisciplineAbsentDays = round2(disciplineAbsentDays);
  const roundedLeaveOnlyAbsentDays = round2(leaveOnlyAbsentDays);
  const roundedAbsentDays = round2(roundedDisciplineAbsentDays + roundedLeaveOnlyAbsentDays);
  const roundedAnnualDays = round2(annualDays);
  const roundedMaternityDays = round2(maternityDays);
  const roundedOrdainDays = round2(ordainDays);

  const sickWithCertBillableDays = Math.max(0, round2(roundedSickWithCertDays - SICK_WITH_CERT_FREE_DAYS));
  const lateCount = lateRecords.length;
  const verbalWarningCount = verbalWarnings.length;
  const writtenWarningCount = writtenWarnings.length;
  const totalWarningCount = verbalWarningCount + writtenWarningCount;
  const suspensionCount = disciplineSuspensions.length + dedupedLeaveSuspensions.length;

  const sickWithCertDeduction = round2(sickWithCertBillableDays * PENALTY_RATES.sickWithCertExcessPerDay);
  const sickWithoutCertDeduction = round2(roundedSickWithoutCertDays * PENALTY_RATES.sickWithoutCertPerDay);
  const personalAndOtherDeduction = round2(roundedPersonalAndOtherDays * PENALTY_RATES.personalAndOtherPerDay);
  const absentDeduction = round2(roundedAbsentDays * PENALTY_RATES.absentPerDay);
  const lateDeduction = round2(lateCount * PENALTY_RATES.latePerDay);
  const verbalWarningDeduction = round2(verbalWarningCount * PENALTY_RATES.verbalWarningPerItem);
  const writtenWarningDeduction = round2(writtenWarningCount * PENALTY_RATES.writtenWarningPerItem);
  const suspensionDeduction = round2(suspensionCount * PENALTY_RATES.suspensionPerItem);

  const totalDeduction = round2(
    sickWithCertDeduction +
      sickWithoutCertDeduction +
      personalAndOtherDeduction +
      absentDeduction +
      lateDeduction +
      verbalWarningDeduction +
      writtenWarningDeduction +
      suspensionDeduction
  );

  const rawScore = round2(MAX_ATTENDANCE_SCORE - totalDeduction);
  const finalScore = Math.max(MIN_ATTENDANCE_SCORE, rawScore);
  const isFloored = rawScore < MIN_ATTENDANCE_SCORE;

  return {
    cycle: resolvedCycle,
    maxScore: MAX_ATTENDANCE_SCORE,
    totalDeduction,
    rawScore,
    finalScore,
    isFloored,
    tone: getScoreTone(finalScore),
    breakdown: {
      sickWithCert: {
        days: roundedSickWithCertDays,
        freeDays: SICK_WITH_CERT_FREE_DAYS,
        billableDays: sickWithCertBillableDays,
        deduction: sickWithCertDeduction,
        rate: PENALTY_RATES.sickWithCertExcessPerDay
      },
      sickWithoutCert: {
        days: roundedSickWithoutCertDays,
        deduction: sickWithoutCertDeduction,
        rate: PENALTY_RATES.sickWithoutCertPerDay
      },
      personalAndOther: {
        days: roundedPersonalAndOtherDays,
        deduction: personalAndOtherDeduction,
        rate: PENALTY_RATES.personalAndOtherPerDay
      },
      absent: {
        days: roundedAbsentDays,
        disciplineDays: roundedDisciplineAbsentDays,
        leaveOnlyDays: roundedLeaveOnlyAbsentDays,
        recordCount: disciplineAbsences.length,
        deduction: absentDeduction,
        rate: PENALTY_RATES.absentPerDay
      },
      late: {
        count: lateCount,
        deduction: lateDeduction,
        rate: PENALTY_RATES.latePerDay
      },
      verbalWarning: {
        count: verbalWarningCount,
        deduction: verbalWarningDeduction,
        rate: PENALTY_RATES.verbalWarningPerItem
      },
      writtenWarning: {
        count: writtenWarningCount,
        deduction: writtenWarningDeduction,
        rate: PENALTY_RATES.writtenWarningPerItem
      },
      suspension: {
        count: suspensionCount,
        disciplineCount: disciplineSuspensions.length,
        leaveOnlyCount: dedupedLeaveSuspensions.length,
        deduction: suspensionDeduction,
        rate: PENALTY_RATES.suspensionPerItem
      }
    },
    exemptLeaves: {
      annualDays: roundedAnnualDays,
      maternityDays: roundedMaternityDays,
      ordainDays: roundedOrdainDays
    },
    totals: {
      totalWarningCount,
      disciplineRecordCount: cycleDisciplineRecords.length,
      leaveAbsenceCount: dedupedLeaveAbsences.length,
      overlapSkippedAbsentLeaveCount: leaveAbsences.length - dedupedLeaveAbsences.length,
      leaveSuspensionCount: dedupedLeaveSuspensions.length,
      overlapSkippedLeaveCount: leaveSuspensions.length - dedupedLeaveSuspensions.length
    },
    cycleDisciplineRecords,
    dedupedLeaveAbsences,
    overlappingLeaveAbsences: leaveAbsences.filter((req) => !dedupedLeaveAbsences.includes(req)),
    dedupedLeaveSuspensions,
    overlappingLeaveSuspensions: leaveSuspensions.filter((req) => !dedupedLeaveSuspensions.includes(req))
  };
};
