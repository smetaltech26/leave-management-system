import {
  getDisciplineTypeMeta,
  classifyLeaveTypeForScore,
  areDateRangesOverlapping,
  calculateWorkingDaysInRange,
  getDisciplineAbsentDays,
  formatDayPeriodSuffix,
  calculateAttendanceScore,
  getCurrentScoreCycle,
  formatCycleDateDMY,
  formatLateTime,
  normalizeIsoDate
} from './attendanceScoreUtils.js';
import { computeExcelColWidths } from './reportExport.js';

export { computeExcelColWidths };

const round2 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

/**
 * รวมรายการบันทึกมาสาย/ขาดงาน/ใบเตือน/พักงาน จาก employee_discipline_records
 * และใบลา 'ขาดงาน'/'พักงาน' (Approved) ที่วันที่ไม่ทับซ้อนกัน (Option A)
 */
export const buildUnifiedDisciplineReportRows = ({
  disciplineRecords = [],
  requests = [],
  holidays = []
}) => {
  const rows = [];

  for (const rec of disciplineRecords || []) {
    if (!rec) continue;
    const meta = getDisciplineTypeMeta(rec.record_type);
    const dateStart = normalizeIsoDate(rec.record_date) || String(rec.record_date || '').slice(0, 10);
    const dateEnd = normalizeIsoDate(rec.end_date) || dateStart;
    const isRange = rec.record_type === 'absent' || rec.record_type === 'suspension';
    const workingInfo = isRange ? calculateWorkingDaysInRange(dateStart, dateEnd, holidays) : null;
    const day_period = rec.record_type === 'absent' && dateStart === dateEnd ? (rec.day_period || 'Full') : 'Full';
    const periodLabel = formatDayPeriodSuffix(day_period);
    const quantity = rec.record_type === 'absent'
      ? getDisciplineAbsentDays(rec, holidays)
      : isRange
        ? Math.max(0, Number(workingInfo?.workingDays) || 0)
        : 1;
    const unit = isRange ? 'วันทำงาน' : meta.unit;
    const deduction = rec.record_type === 'absent' ? round2(quantity * meta.penalty) : round2(meta.penalty);

    rows.push({
      id: rec.id,
      recordId: rec.id,
      source: 'discipline',
      sourceLabel: 'บันทึกมาสาย & ใบเตือน',
      canDelete: true,
      user_id: rec.user_id,
      record_type: rec.record_type,
      typeLabel: meta.label,
      badgeClass: meta.badgeClass,
      date_start: dateStart,
      date_end: dateEnd,
      day_period,
      periodLabel,
      late_time: rec.record_type === 'late' ? formatLateTime(rec.late_time) : '',
      quantity,
      unit,
      deduction,
      note: rec.note || '',
      attachment_url: rec.attachment_url || null,
      attachment_name: rec.attachment_name || null,
      created_at: rec.created_at || `${dateStart}T00:00:00Z`,
      raw: rec
    });
  }

  const disciplineAbsences = (disciplineRecords || []).filter((r) => r && r.record_type === 'absent');
  const disciplineSuspensions = (disciplineRecords || []).filter((r) => r && r.record_type === 'suspension');

  for (const req of requests || []) {
    if (!req) continue;
    if (String(req.status || '').toLowerCase() !== 'approved') continue;
    const cat = classifyLeaveTypeForScore(req.leave_type, req.attachments);
    if (cat !== 'absent' && cat !== 'suspension') continue;

    const reqStart = normalizeIsoDate(req.date_start) || String(req.date_start || '').slice(0, 10);
    const reqEnd = normalizeIsoDate(req.date_end) || reqStart;
    const peers = cat === 'absent' ? disciplineAbsences : disciplineSuspensions;
    const overlaps = peers.some(
      (rec) =>
        rec.user_id === req.user_id &&
        areDateRangesOverlapping(reqStart, reqEnd, rec.record_date, rec.end_date || rec.record_date)
    );
    if (overlaps) continue;

    const meta = getDisciplineTypeMeta(cat);
    const duration = Math.max(0, Number(req.leave_duration) || 0);
    const day_period = req.leave_period || 'Full';
    const periodLabel = formatDayPeriodSuffix(day_period);
    const deduction = cat === 'absent' ? round2(duration * meta.penalty) : round2(meta.penalty);
    const firstAtt = Array.isArray(req.attachments) && req.attachments.length > 0 ? req.attachments[0] : null;

    rows.push({
      id: `leave-${req.id}`,
      recordId: req.id,
      source: 'leave_request',
      sourceLabel: `ใบลา (${req.id})`,
      canDelete: false,
      user_id: req.user_id,
      record_type: cat,
      typeLabel: meta.label,
      badgeClass: meta.badgeClass,
      date_start: reqStart,
      date_end: reqEnd,
      day_period,
      periodLabel,
      late_time: '',
      quantity: duration,
      unit: 'วัน',
      deduction,
      note: req.description || '',
      attachment_url: firstAtt?.file_url || null,
      attachment_name: firstAtt?.file_name || null,
      created_at: req.created_at || `${reqStart}T00:00:00Z`,
      raw: req
    });
  }

  return rows.sort((a, b) => {
    const dateCmp = String(b.date_start || '').localeCompare(String(a.date_start || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
};

/**
 * Sheet 1: รายงานขาด มาสาย ใบเตือน รายรายการ
 */
export const buildDisciplineExportDetailRows = (
  filteredRows = [],
  users = [],
  agencies = [],
  departments = []
) => {
  return filteredRows.map((row, index) => {
    const user = users.find((u) => u.id === row.user_id);
    const agencyName = agencies?.find((a) => a.id === user?.agency_id)?.name || user?.agency_id || '-';
    const deptName = departments?.find((d) => d.id === user?.department_id)?.name || user?.department_id || '-';
    return {
      'ลำดับ': index + 1,
      'แหล่งข้อมูล': row.sourceLabel,
      'พนักงาน': user?.fullname || row.user_id,
      'รหัสพนักงาน': user?.employee_id || '',
      'หน่วยงาน': agencyName,
      'ฝ่าย/แผนก': deptName,
      'ประเภท': row.typeLabel,
      'วันที่เริ่ม': formatCycleDateDMY(row.date_start),
      'วันที่สิ้นสุด': formatCycleDateDMY(row.date_end),
      'เวลามาสาย': row.late_time ? `${row.late_time} น.` : '-',
      'จำนวน': `${row.quantity} ${row.unit}${row.periodLabel ? ` (${row.periodLabel})` : ''}`,
      'คะแนนที่หัก': round2(row.deduction),
      'รายละเอียด / เหตุผล': row.note || '',
      'เอกสารแนบ': row.attachment_url ? (row.attachment_name || row.attachment_url) : ''
    };
  });
};

/**
 * Sheet 2: สรุปขาด มาสาย ใบเตือน รายพนักงาน (ตามรายการที่กรอง)
 */
export const buildDisciplineExportSummaryRows = (
  filteredRows = [],
  users = [],
  agencies = [],
  departments = [],
  allRequests = [],
  allDisciplineRecords = [],
  holidays = [],
  cycle = getCurrentScoreCycle()
) => {
  const byUser = new Map();

  for (const row of filteredRows) {
    const uid = row.user_id;
    if (!byUser.has(uid)) {
      byUser.set(uid, {
        user_id: uid,
        lateDays: 0,
        absentDays: 0,
        verbalWarnings: 0,
        writtenWarnings: 0,
        suspensions: 0,
        totalDeduction: 0
      });
    }
    const entry = byUser.get(uid);
    switch (row.record_type) {
      case 'late':
        entry.lateDays += 1;
        break;
      case 'absent':
        entry.absentDays += Number(row.quantity) || 0;
        break;
      case 'verbal_warning':
        entry.verbalWarnings += 1;
        break;
      case 'written_warning':
        entry.writtenWarnings += 1;
        break;
      case 'suspension':
        entry.suspensions += 1;
        break;
      default:
        break;
    }
    entry.totalDeduction += Number(row.deduction) || 0;
  }

  const sorted = Array.from(byUser.values()).sort((a, b) => {
    const numA = parseInt((a.user_id || '').replace(/[^0-9]/g, ''), 10) || 0;
    const numB = parseInt((b.user_id || '').replace(/[^0-9]/g, ''), 10) || 0;
    if (numA !== numB) return numA - numB;
    return String(a.user_id || '').localeCompare(String(b.user_id || ''));
  });

  return sorted.map((entry, index) => {
    const user = users.find((u) => u.id === entry.user_id);
    const agencyName = agencies?.find((a) => a.id === user?.agency_id)?.name || user?.agency_id || '-';
    const deptName = departments?.find((d) => d.id === user?.department_id)?.name || user?.department_id || '-';
    const score = calculateAttendanceScore({
      userId: entry.user_id,
      requests: allRequests,
      disciplineRecords: allDisciplineRecords,
      holidays,
      cycle
    });

    return {
      'ลำดับ': index + 1,
      'รหัสพนักงาน': user?.employee_id || '',
      'พนักงาน': user?.fullname || entry.user_id,
      'หน่วยงาน': agencyName,
      'ฝ่าย/แผนก': deptName,
      'มาสาย (วัน)': entry.lateDays,
      'ขาดงาน (วัน)': round2(entry.absentDays),
      'ใบเตือนด้วยวาจา (ใบ)': entry.verbalWarnings,
      'ใบเตือนด้วยลายลักษณ์อักษร (ใบ)': entry.writtenWarnings,
      'พักงาน (ครั้ง)': entry.suspensions,
      'รวมคะแนนที่หัก (รายการที่กรอง)': round2(entry.totalDeduction),
      'คะแนนคงเหลือรอบปัจจุบัน (เต็ม 100)': score.finalScore
    };
  });
};
