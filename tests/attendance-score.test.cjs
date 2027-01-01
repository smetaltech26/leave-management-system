const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const loadEsm = (relPath) =>
  import(pathToFileURL(path.join(__dirname, '..', relPath)).href);

test('evaluation cycle boundaries strictly follow 21/11 to 20/11', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');

  assert.equal(utils.getScoreCycleForDate('2026-11-20').label, '21/11/2025 - 20/11/2026');
  assert.equal(utils.getScoreCycleForDate('2026-11-21').label, '21/11/2026 - 20/11/2027');
  assert.equal(utils.getScoreCycleForDate('2026-12-23').label, '21/11/2026 - 20/11/2027');
  assert.equal(utils.getScoreCycleForDate('2027-01-05').label, '21/11/2026 - 20/11/2027');
  assert.equal(utils.getScoreCycleForDate('2027-11-20').label, '21/11/2026 - 20/11/2027');
  assert.equal(utils.getScoreCycleForDate('2027-11-21').label, '21/11/2027 - 20/11/2028');

  const cycle = utils.buildScoreCycle(2026);
  assert.equal(utils.isDateInScoreCycle('2026-11-20', cycle), false);
  assert.equal(utils.isDateInScoreCycle('2026-11-21', cycle), true);
  assert.equal(utils.isDateInScoreCycle('2027-11-20', cycle), true);
  assert.equal(utils.isDateInScoreCycle('2027-11-21', cycle), false);
});

test('counts only Approved leaves and still includes archived Nov 21 - Dec 31 exclude_from_quota leaves', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const cycle = utils.buildScoreCycle(2026);

  const requests = [
    // Archived Nov 21 - Dec 31 leave after New Year reset -> MUST still count!
    {
      id: '2026-LEV-0900',
      user_id: 'USER-010',
      leave_type: 'ขาดงาน',
      date_start: '2026-11-25',
      date_end: '2026-11-25',
      leave_duration: 1,
      status: 'Approved',
      exclude_from_quota: true
    },
    // Before cycle (20/11/2026) -> ignored
    {
      id: '2026-LEV-0850',
      user_id: 'USER-010',
      leave_type: 'ขาดงาน',
      date_start: '2026-11-20',
      date_end: '2026-11-20',
      leave_duration: 1,
      status: 'Approved',
      exclude_from_quota: true
    },
    // Pending / Rejected / Cancelled -> ignored
    {
      id: 'LEV-0001',
      user_id: 'USER-010',
      leave_type: 'ขาดงาน',
      date_start: '2027-01-10',
      date_end: '2027-01-10',
      leave_duration: 2,
      status: 'Pending'
    },
    {
      id: 'LEV-0002',
      user_id: 'USER-010',
      leave_type: 'ขาดงาน',
      date_start: '2027-01-12',
      date_end: '2027-01-12',
      leave_duration: 3,
      status: 'Rejected'
    },
    {
      id: 'LEV-0003',
      user_id: 'USER-010',
      leave_type: 'ขาดงาน',
      date_start: '2027-01-13',
      date_end: '2027-01-13',
      leave_duration: 4,
      status: 'Cancelled'
    }
  ];

  const result = utils.calculateAttendanceScore({
    userId: 'USER-010',
    requests,
    disciplineRecords: [],
    cycle
  });

  assert.equal(result.breakdown.absent.days, 1);
  assert.equal(result.breakdown.absent.deduction, 1);
  assert.equal(result.totalDeduction, 1);
  assert.equal(result.finalScore, 99);
});

test('calculates all leave, late, warning, and suspension deductions accurately', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const cycle = utils.buildScoreCycle(2026);

  const requests = [
    // Sick with cert: 15 days total -> 12 free, 3 billable * 0.25 = 0.75
    { id: '1', user_id: 'U1', leave_type: 'ลาป่วยมีใบรับรองแพทย์', date_start: '2027-01-05', leave_duration: 10, status: 'Approved' },
    { id: '2', user_id: 'U1', leave_type: 'ลาป่วยมีใบรับรองแพทย์', date_start: '2027-02-05', leave_duration: 5, status: 'Approved' },
    // Sick without cert: 2 days * 0.50 = 1.00
    { id: '3', user_id: 'U1', leave_type: 'ลาป่วยไม่มีใบรับรองแพทย์', date_start: '2027-03-01', leave_duration: 2, status: 'Approved' },
    // Personal paid + unpaid + other: (1 + 2 + 1) * 0.75 = 3.00
    { id: '4', user_id: 'U1', leave_type: 'ลากิจได้รับค่าจ้าง', date_start: '2027-03-10', leave_duration: 1, status: 'Approved' },
    { id: '5', user_id: 'U1', leave_type: 'ลากิจไม่ได้รับค่าจ้าง', date_start: '2027-03-15', leave_duration: 2, status: 'Approved' },
    { id: '6', user_id: 'U1', leave_type: 'ลาอื่นๆ', date_start: '2027-04-01', leave_duration: 1, status: 'Approved' },
    // Absent: 2 days * 1.00 = 2.00
    { id: '7', user_id: 'U1', leave_type: 'ขาดงาน', date_start: '2027-04-05', leave_duration: 2, status: 'Approved' },
    // Exempt: Annual, Maternity, Ordination -> 0
    { id: '8', user_id: 'U1', leave_type: 'ลาพักร้อน', date_start: '2027-05-01', leave_duration: 6, status: 'Approved' },
    { id: '9', user_id: 'U1', leave_type: 'ลาคลอด', date_start: '2027-05-10', leave_duration: 30, status: 'Approved' },
    { id: '10', user_id: 'U1', leave_type: 'ลาบวช', date_start: '2027-06-10', leave_duration: 15, status: 'Approved' }
  ];

  const disciplineRecords = [
    // Late: 3 * 0.25 = 0.75
    { id: 'd1', user_id: 'U1', record_type: 'late', record_date: '2026-12-01', late_time: '08:15:00' },
    { id: 'd2', user_id: 'U1', record_type: 'late', record_date: '2026-12-02', late_time: '08:30:00' },
    { id: 'd3', user_id: 'U1', record_type: 'late', record_date: '2027-01-20', late_time: '08:10:00' },
    // Verbal warnings: 2 * 2 = 4.00
    { id: 'd4', user_id: 'U1', record_type: 'verbal_warning', record_date: '2027-02-14' },
    { id: 'd5', user_id: 'U1', record_type: 'verbal_warning', record_date: '2027-03-14' },
    // Written warning: 1 * 3 = 3.00
    { id: 'd6', user_id: 'U1', record_type: 'written_warning', record_date: '2027-04-20' },
    // Suspension: 1 * 5 = 5.00
    { id: 'd7', user_id: 'U1', record_type: 'suspension', record_date: '2027-07-01', end_date: '2027-07-03' }
  ];

  const result = utils.calculateAttendanceScore({
    userId: 'U1',
    requests,
    disciplineRecords,
    cycle
  });

  // Total deduction = 0.75 + 1.00 + 3.00 + 2.00 + 0.75 + 4.00 + 3.00 + 5.00 = 19.50
  assert.equal(result.breakdown.sickWithCert.billableDays, 3);
  assert.equal(result.breakdown.sickWithCert.deduction, 0.75);
  assert.equal(result.breakdown.sickWithoutCert.deduction, 1);
  assert.equal(result.breakdown.personalAndOther.days, 4);
  assert.equal(result.breakdown.personalAndOther.deduction, 3);
  assert.equal(result.breakdown.absent.deduction, 2);
  assert.equal(result.breakdown.late.deduction, 0.75);
  assert.equal(result.breakdown.verbalWarning.deduction, 4);
  assert.equal(result.breakdown.writtenWarning.deduction, 3);
  assert.equal(result.breakdown.suspension.deduction, 5);
  assert.equal(result.exemptLeaves.annualDays, 6);
  assert.equal(result.exemptLeaves.maternityDays, 30);
  assert.equal(result.exemptLeaves.ordainDays, 15);
  assert.equal(result.totalDeduction, 19.5);
  assert.equal(result.finalScore, 80.5);
  assert.equal(result.isFloored, false);
});

test('sick leave with cert <= 12 days deducts 0 points; legacy sick leave uses attachments', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const cycle = utils.buildScoreCycle(2026);

  const result = utils.calculateAttendanceScore({
    userId: 'U2',
    requests: [
      { id: 's1', user_id: 'U2', leave_type: 'ลาป่วยมีใบรับรองแพทย์', date_start: '2027-01-01', leave_duration: 12, status: 'Approved' },
      { id: 's2', user_id: 'U2', leave_type: 'ลาป่วย', date_start: '2027-02-01', leave_duration: 2, status: 'Approved', attachments: [] },
      { id: 's3', user_id: 'U2', leave_type: 'ลาป่วย', date_start: '2027-02-10', leave_duration: 1, status: 'Approved', attachments: [{ id: 'a1' }] }
    ],
    disciplineRecords: [],
    cycle
  });

  // 12 + 1 = 13 with cert -> 1 * 0.25 = 0.25; 2 without cert -> 2 * 0.50 = 1.00
  assert.equal(result.breakdown.sickWithCert.days, 13);
  assert.equal(result.breakdown.sickWithCert.deduction, 0.25);
  assert.equal(result.breakdown.sickWithoutCert.days, 2);
  assert.equal(result.breakdown.sickWithoutCert.deduction, 1);
  assert.equal(result.finalScore, 98.75);
});

test('Option A deduplicates overlapping suspension leave requests and discipline records', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const cycle = utils.buildScoreCycle(2026);

  const requests = [
    // Overlaps with d1 (2027-03-01..2027-03-03) -> must NOT double count
    { id: 'LEV-SUSP-1', user_id: 'U3', leave_type: 'พักงาน', date_start: '2027-03-02', date_end: '2027-03-04', leave_duration: 3, status: 'Approved' },
    // Different date -> MUST count as separate suspension
    { id: 'LEV-SUSP-2', user_id: 'U3', leave_type: 'พักงาน', date_start: '2027-05-10', date_end: '2027-05-11', leave_duration: 2, status: 'Approved' }
  ];
  const disciplineRecords = [
    { id: 'd1', user_id: 'U3', record_type: 'suspension', record_date: '2027-03-01', end_date: '2027-03-03' }
  ];

  const result = utils.calculateAttendanceScore({
    userId: 'U3',
    requests,
    disciplineRecords,
    cycle
  });

  assert.equal(result.breakdown.suspension.disciplineCount, 1);
  assert.equal(result.breakdown.suspension.leaveOnlyCount, 1);
  assert.equal(result.breakdown.suspension.count, 2);
  assert.equal(result.breakdown.suspension.deduction, 10);
  assert.equal(result.totals.overlapSkippedLeaveCount, 1);
  assert.equal(result.finalScore, 90);
});

test('floors finalScore at 0 while preserving full actual totalDeduction', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const cycle = utils.buildScoreCycle(2026);

  // 21 suspensions * 5 = 105 pts deduction
  const disciplineRecords = Array.from({ length: 21 }, (_, idx) => ({
    id: `s-${idx}`,
    user_id: 'U4',
    record_type: 'suspension',
    record_date: `2027-01-${String(idx + 1).padStart(2, '0')}`
  }));

  const result = utils.calculateAttendanceScore({
    userId: 'U4',
    requests: [],
    disciplineRecords,
    cycle
  });

  assert.equal(result.totalDeduction, 105);
  assert.equal(result.rawScore, -5);
  assert.equal(result.finalScore, 0);
  assert.equal(result.isFloored, true);
});

test('working-calendar helpers block Sundays/holidays and count only working days for suspension', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const holidays = [
    { date: '2026-12-31', title: 'วันสิ้นปี' }
  ];

  // 2026-12-27 is Sunday -> non-working day
  assert.equal(utils.getNonWorkingDayReason('2026-12-27', holidays)?.type, 'sunday');
  // 2026-12-31 is company holiday -> non-working day
  assert.equal(utils.getNonWorkingDayReason('2026-12-31', holidays)?.type, 'holiday');
  // 2026-12-23 (Wed) is a working day
  assert.equal(utils.getNonWorkingDayReason('2026-12-23', holidays), null);

  // Range ending on Sunday 2026-12-27 -> invalid
  const endsOnSunday = utils.calculateWorkingDaysInRange('2026-12-23', '2026-12-27', holidays);
  assert.equal(endsOnSunday.valid, false);
  assert.equal(endsOnSunday.endNonWorking?.type, 'sunday');
  assert.equal(endsOnSunday.workingDays, 4);

  // Range starting on holiday 2026-12-31 -> invalid
  const startsOnHoliday = utils.calculateWorkingDaysInRange('2026-12-31', '2026-12-31', holidays);
  assert.equal(startsOnHoliday.valid, false);
  assert.equal(startsOnHoliday.startNonWorking?.type, 'holiday');
  assert.equal(startsOnHoliday.workingDays, 0);

  // Wed-Sat (2026-12-23..2026-12-26) -> valid, 4 working days
  const wedToSat = utils.calculateWorkingDaysInRange('2026-12-23', '2026-12-26', holidays);
  assert.equal(wedToSat.valid, true);
  assert.equal(wedToSat.workingDays, 4);
  assert.equal(wedToSat.excludedNonWorkingDays.length, 0);

  // Sat-Mon (2026-12-26..2026-12-28) skipping Sun Dec 27 -> valid, 2 working days
  const spanningSunday = utils.calculateWorkingDaysInRange('2026-12-26', '2026-12-28', holidays);
  assert.equal(spanningSunday.valid, true);
  assert.equal(spanningSunday.workingDays, 2);
  assert.equal(spanningSunday.excludedNonWorkingDays.length, 1);
  assert.equal(spanningSunday.excludedNonWorkingDays[0].date, '2026-12-27');
});

test('Option A for absent records: counts working days and deduplicates overlapping absent leave requests', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const cycle = utils.buildScoreCycle(2026);
  const holidays = [{ date: '2026-12-31', title: 'วันสิ้นปี' }];

  const requests = [
    // Overlaps with d1 (2026-12-26..2026-12-28) -> must NOT double-count
    { id: 'LEV-ABS-1', user_id: 'U5', leave_type: 'ขาดงาน', date_start: '2026-12-26', date_end: '2026-12-26', leave_duration: 1, status: 'Approved' },
    // Different date -> MUST count alongside discipline record
    { id: 'LEV-ABS-2', user_id: 'U5', leave_type: 'ขาดงาน', date_start: '2027-01-12', date_end: '2027-01-13', leave_duration: 2, status: 'Approved' }
  ];
  const disciplineRecords = [
    // Sat 26 - Mon 28 (skipping Sun 27) = 2 working days
    { id: 'd1', user_id: 'U5', record_type: 'absent', record_date: '2026-12-26', end_date: '2026-12-28' }
  ];

  const result = utils.calculateAttendanceScore({
    userId: 'U5',
    requests,
    disciplineRecords,
    holidays,
    cycle
  });

  assert.equal(result.breakdown.absent.disciplineDays, 2);
  assert.equal(result.breakdown.absent.leaveOnlyDays, 2);
  assert.equal(result.breakdown.absent.days, 4);
  assert.equal(result.breakdown.absent.deduction, 4);
  assert.equal(result.totals.overlapSkippedAbsentLeaveCount, 1);
  assert.equal(result.totals.leaveAbsenceCount, 1);
  assert.equal(result.finalScore, 96);
});

test('discipline report export unifies records without double-counting and generates 2 Excel sheets', async () => {
  const exp = await loadEsm('src/lib/disciplineReportExport.js');
  const users = [{ id: 'U1', fullname: 'สมชาย ใจดี', employee_id: '101', agency_id: 'A1', department_id: 'D1' }];
  const agencies = [{ id: 'A1', name: 'SMT' }];
  const departments = [{ id: 'D1', name: 'HR' }];
  const holidays = [{ date: '2026-12-31', title: 'วันสิ้นปี' }];

  const disciplineRecords = [
    { id: 'd1', user_id: 'U1', record_type: 'late', record_date: '2026-12-23', late_time: '08:15:00', note: 'รถติด', created_at: '2026-12-23T01:20:00Z' },
    { id: 'd2', user_id: 'U1', record_type: 'absent', record_date: '2026-12-26', end_date: '2026-12-28', note: 'ไม่มาทำงาน', created_at: '2026-12-26T02:00:00Z' },
    { id: 'd3', user_id: 'U1', record_type: 'written_warning', record_date: '2026-12-20', note: 'เตือนครั้งที่ 1', attachment_url: 'https://x.test/w.pdf', attachment_name: 'warn.pdf', created_at: '2026-12-20T02:00:00Z' }
  ];
  const requests = [
    // Overlaps with d2 -> must be skipped in unified report
    { id: 'LEV-100', user_id: 'U1', leave_type: 'ขาดงาน', date_start: '2026-12-26', date_end: '2026-12-26', leave_duration: 1, status: 'Approved', description: 'ซ้ำ' },
    // Non-overlapping suspension leave -> must be included
    { id: 'LEV-101', user_id: 'U1', leave_type: 'พักงาน', date_start: '2026-12-10', date_end: '2026-12-11', leave_duration: 2, status: 'Approved', description: 'พักงานตามคำสั่ง' }
  ];

  const unified = exp.buildUnifiedDisciplineReportRows({ disciplineRecords, requests, holidays });
  assert.equal(unified.length, 4); // late + absent (d2) + written_warning + suspension (LEV-101)
  assert.equal(unified.find((r) => r.recordId === 'd2')?.quantity, 2); // skips Sun Dec 27
  assert.equal(unified.find((r) => r.recordId === 'LEV-100'), undefined);
  assert.equal(unified.find((r) => r.recordId === 'LEV-101')?.source, 'leave_request');

  const detailRows = exp.buildDisciplineExportDetailRows(unified, users, agencies, departments);
  assert.equal(detailRows.length, 4);
  assert.equal(detailRows.find((r) => r['ประเภท'] === 'มาสาย')?.['เวลามาสาย'], '08:15 น.');
  assert.equal(detailRows.find((r) => r['ประเภท'] === 'ใบเตือนด้วยลายลักษณ์อักษร')?.['เอกสารแนบ'], 'warn.pdf');

  const summaryRows = exp.buildDisciplineExportSummaryRows(unified, users, agencies, departments, requests, disciplineRecords, holidays);
  assert.equal(summaryRows.length, 1);
  assert.equal(summaryRows[0]['มาสาย (วัน)'], 1);
  assert.equal(summaryRows[0]['ขาดงาน (วัน)'], 2);
  assert.equal(summaryRows[0]['ใบเตือนด้วยลายลักษณ์อักษร (ใบ)'], 1);
  assert.equal(summaryRows[0]['พักงาน (ครั้ง)'], 1);
  // 0.25 + 2 + 3 + 5 = 10.25 -> score = 89.75
  assert.equal(summaryRows[0]['รวมคะแนนที่หัก (รายการที่กรอง)'], 10.25);
  assert.equal(summaryRows[0]['คะแนนคงเหลือรอบปัจจุบัน (เต็ม 100)'], 89.75);
});

test('buildCenteredXlsxBytes centers all header and body cells across multiple sheets without duplicate s attributes', async () => {
  const XLSX = require('xlsx');
  const { buildCenteredXlsxBytes } = await loadEsm('src/lib/reportExport.js');

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet([
    { 'ลำดับ': 1, 'พนักงาน': 'สมชาย', 'คะแนน': 99.75 },
    { 'ลำดับ': 2, 'พนักงาน': 'สมหญิง', 'คะแนน': 95 }
  ]);
  const ws2 = XLSX.utils.json_to_sheet([
    { 'รหัส': '101', 'สรุป': 'ปกติ' }
  ]);
  XLSX.utils.book_append_sheet(wb, ws1, 'รายงาน');
  XLSX.utils.book_append_sheet(wb, ws2, 'สรุป');

  const bytes = buildCenteredXlsxBytes(XLSX, wb);
  assert.ok(bytes instanceof Uint8Array && bytes.length > 0);

  // Verify workbook data remains completely intact
  const parsed = XLSX.read(bytes, { type: 'array' });
  assert.deepEqual(parsed.SheetNames, ['รายงาน', 'สรุป']);
  assert.equal(parsed.Sheets['รายงาน'].B2.v, 'สมชาย');
  assert.equal(parsed.Sheets['รายงาน'].C2.v, 99.75);
  assert.equal(parsed.Sheets['สรุป'].B2.v, 'ปกติ');

  // Inspect styles.xml and both worksheet xml entries
  const cfb = XLSX.CFB.read(bytes, { type: 'array' });
  const decoder = new TextDecoder('utf-8');
  const stylesXml = decoder.decode(new Uint8Array(XLSX.CFB.find(cfb, '/xl/styles.xml').content));
  const alignMatches = stylesXml.match(/<alignment horizontal="center" vertical="center"\/>/g) || [];
  assert.equal(alignMatches.length, 3);
  assert.ok(stylesXml.includes('<font><b/>'));
  assert.ok(stylesXml.includes('formatCode="dd/mm/yyyy"'));

  for (const sheetPath of ['/xl/worksheets/sheet1.xml', '/xl/worksheets/sheet2.xml']) {
    const xml = decoder.decode(new Uint8Array(XLSX.CFB.find(cfb, sheetPath).content));
    const cellTags = xml.match(/<c\b[^>]*>/g) || [];
    assert.ok(cellTags.length > 0);
    for (const tag of cellTags) {
      const sCount = (tag.match(/\bs="/g) || []).length;
      assert.equal(sCount, 1, `Expected exactly 1 style attribute on ${tag}`);
    }
    // Header row uses style index 2, body rows use style index 1
    assert.ok(/<row r="1"[^>]*>[\s\S]*?s="2"/.test(xml));
    assert.ok(/<row r="2"[^>]*>[\s\S]*?s="1"/.test(xml));
  }
});

test('half-day morning/afternoon absent records deduct 0.5 and show period label across report and export', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');
  const exp = await loadEsm('src/lib/disciplineReportExport.js');
  const cycle = utils.buildScoreCycle(2025); // covers Sep 2026
  const users = [{ id: 'U9', fullname: 'ธีรพงษ์ ทดสอบ', employee_id: '296', agency_id: 'A1', department_id: 'D1' }];

  const requests = [
    { id: 'LEV-0740', user_id: 'U9', leave_type: 'ขาดงาน', date_start: '2026-09-15', date_end: '2026-09-15', leave_duration: 0.5, leave_period: 'Morning', status: 'Approved', description: 'ครึ่งเช้า' }
  ];
  const disciplineRecords = [
    { id: 'd-pm', user_id: 'U9', record_type: 'absent', record_date: '2026-09-22', day_period: 'Afternoon', note: 'ครึ่งบ่าย' }
  ];

  const score = utils.calculateAttendanceScore({ userId: 'U9', requests, disciplineRecords, cycle });
  assert.equal(score.breakdown.absent.disciplineDays, 0.5);
  assert.equal(score.breakdown.absent.leaveOnlyDays, 0.5);
  assert.equal(score.breakdown.absent.days, 1);
  assert.equal(score.breakdown.absent.deduction, 1);
  assert.equal(score.finalScore, 99);

  const unified = exp.buildUnifiedDisciplineReportRows({ disciplineRecords, requests });
  const leaveRow = unified.find((r) => r.recordId === 'LEV-0740');
  const discRow = unified.find((r) => r.recordId === 'd-pm');
  assert.equal(leaveRow.periodLabel, 'เช้า');
  assert.equal(discRow.periodLabel, 'บ่าย');
  assert.equal(discRow.quantity, 0.5);

  const detail = exp.buildDisciplineExportDetailRows(unified, users, [], []);
  assert.equal(detail.find((r) => r['แหล่งข้อมูล'] === 'ใบลา (LEV-0740)')['จำนวน'], '0.5 วัน (เช้า)');
  assert.equal(detail.find((r) => r['แหล่งข้อมูล'] === 'บันทึกมาสาย & ใบเตือน')['จำนวน'], '0.5 วันทำงาน (บ่าย)');
});

test('salary review evaluation cycle strictly follows 21/03 to 20/03 and scores independently from bonus cycle', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');

  assert.equal(utils.getSalaryScoreCycleForDate('2026-03-20').label, '21/03/2025 - 20/03/2026');
  assert.equal(utils.getSalaryScoreCycleForDate('2026-03-21').label, '21/03/2026 - 20/03/2027');
  assert.equal(utils.getSalaryScoreCycleForDate('2026-12-24').label, '21/03/2026 - 20/03/2027');
  assert.equal(utils.getSalaryScoreCycleForDate('2027-03-20').label, '21/03/2026 - 20/03/2027');
  assert.equal(utils.getSalaryScoreCycleForDate('2027-03-21').label, '21/03/2027 - 20/03/2028');

  const salaryCycle = utils.buildSalaryScoreCycle(2026);
  const bonusCycle = utils.buildScoreCycle(2026);

  assert.equal(salaryCycle.type, 'salary');
  assert.equal(salaryCycle.ruleRangeLabel, '21 มี.ค. – 20 มี.ค.');
  assert.equal(bonusCycle.type, 'bonus');
  assert.equal(bonusCycle.ruleRangeLabel, '21 พ.ย. – 20 พ.ย.');

  const requests = [
    // Before both 2026 cycles -> ignored in both
    { id: 'L-OLD', user_id: 'U-CYCLE', leave_type: 'ขาดงาน', date_start: '2026-03-20', date_end: '2026-03-20', leave_duration: 1, status: 'Approved' },
    // Salary cycle 2026 only (2026-05-10)
    { id: 'L-SAL', user_id: 'U-CYCLE', leave_type: 'ขาดงาน', date_start: '2026-05-10', date_end: '2026-05-10', leave_duration: 2, status: 'Approved' },
    // Both salary & bonus cycles 2026 (2026-12-10)
    { id: 'L-BOTH', user_id: 'U-CYCLE', leave_type: 'ลากิจได้รับค่าจ้าง', date_start: '2026-12-10', date_end: '2026-12-10', leave_duration: 1, status: 'Approved' }
  ];

  const disciplineRecords = [
    { id: 'D-OLD', user_id: 'U-CYCLE', record_type: 'verbal_warning', record_date: '2026-03-20' },
    { id: 'D-SAL', user_id: 'U-CYCLE', record_type: 'verbal_warning', record_date: '2026-05-10' },
    { id: 'D-BOTH', user_id: 'U-CYCLE', record_type: 'late', record_date: '2026-12-10', late_time: '08:20:00' }
  ];

  const salaryResult = utils.calculateAttendanceScore({ userId: 'U-CYCLE', requests, disciplineRecords, cycle: salaryCycle });
  const bonusResult = utils.calculateAttendanceScore({ userId: 'U-CYCLE', requests, disciplineRecords, cycle: bonusCycle });

  // Salary: L-SAL (2) + L-BOTH (0.75) + D-SAL (2) + D-BOTH (0.25) = 5 -> 95
  assert.equal(salaryResult.totalDeduction, 5);
  assert.equal(salaryResult.finalScore, 95);

  // Bonus: L-BOTH (0.75) + D-BOTH (0.25) = 1 -> 99
  assert.equal(bonusResult.totalDeduction, 1);
  assert.equal(bonusResult.finalScore, 99);
});

test('getEmployeeAllDisciplineHistory returns entries across all dates without cycle cutoff and deduplicates Option A overlaps', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');

  const disciplineRecords = [
    // Outside 21/11-20/11 bonus cycle (22/10/2026) -> MUST still appear!
    { id: 'd-oct', user_id: 'U-ALL', record_type: 'absent', record_date: '2026-10-22', note: 'test' },
    // Inside current bonus cycle (24/12/2026) -> MUST also appear!
    { id: 'd-dec', user_id: 'U-ALL', record_type: 'late', record_date: '2026-12-24', late_time: '08:20:00', note: 'รถติด' },
    // Other user -> excluded
    { id: 'd-other', user_id: 'U-OTHER', record_type: 'verbal_warning', record_date: '2026-12-20', note: 'คนอื่น' }
  ];

  const requests = [
    // Overlaps d-oct -> deduplicated
    { id: 'LEV-OVLP', user_id: 'U-ALL', leave_type: 'ขาดงาน', date_start: '2026-10-22', date_end: '2026-10-22', leave_duration: 1, status: 'Approved' },
    // Separate suspension -> included
    { id: 'LEV-SUSP', user_id: 'U-ALL', leave_type: 'พักงาน', date_start: '2026-08-10', date_end: '2026-08-10', leave_duration: 1, status: 'Approved' },
    // Rejected -> ignored
    { id: 'LEV-REJ', user_id: 'U-ALL', leave_type: 'ขาดงาน', date_start: '2026-09-01', date_end: '2026-09-01', leave_duration: 1, status: 'Rejected' }
  ];

  const res = utils.getEmployeeAllDisciplineHistory({
    userId: 'U-ALL',
    requests,
    disciplineRecords
  });

  assert.equal(res.records.length, 2);
  assert.deepEqual(res.records.map((r) => r.id), ['d-dec', 'd-oct']);
  assert.equal(res.dedupedLeaveAbsences.length, 0);
  assert.equal(res.dedupedLeaveSuspensions.length, 1);
  assert.equal(res.counts.lateCount, 1);
  assert.equal(res.counts.absentDays, 1);
  assert.equal(res.counts.suspensionCount, 1);
  assert.equal(res.counts.totalHistoryCount, 3);
});

test('dashboard score visibility helpers normalize Employee->User and toggle single or both cards', async () => {
  const utils = await loadEsm('src/lib/attendanceScoreUtils.js');

  const basePerms = [
    { MenuItems: 'sidebarManu1', 'เมนู': 'หน้าหลัก', SuperAdmin: true, Admin: true, SuperUser: true, User: true },
    { MenuItems: utils.DASHBOARD_SCORE_SALARY_PERM_ID, 'เมนู': 'Dashboard คะแนนปรับเงินเดือน (หน้าแรก)', SuperAdmin: true, Admin: true, SuperUser: true, User: true },
    { MenuItems: utils.DASHBOARD_SCORE_BONUS_PERM_ID, 'เมนู': 'Dashboard คะแนนโบนัส (หน้าแรก)', SuperAdmin: true, Admin: true, SuperUser: true, User: false }
  ];

  assert.equal(utils.isDashboardScoreCardVisible(basePerms, utils.DASHBOARD_SCORE_SALARY_PERM_ID, 'Employee'), true);
  assert.equal(utils.isDashboardScoreCardVisible(basePerms, utils.DASHBOARD_SCORE_BONUS_PERM_ID, 'Employee'), false);
  assert.equal(utils.isDashboardScoreCardVisible(basePerms, utils.DASHBOARD_SCORE_BONUS_PERM_ID, 'SuperAdmin'), true);
  // Missing row defaults to visible (safe fallback)
  assert.equal(utils.isDashboardScoreCardVisible([], utils.DASHBOARD_SCORE_SALARY_PERM_ID, 'User'), true);

  // Toggle single card off
  const hideSalary = utils.toggleDashboardScoreVisibilityInPermissions(basePerms, [utils.DASHBOARD_SCORE_SALARY_PERM_ID], false);
  assert.equal(utils.isDashboardScoreCardVisible(hideSalary, utils.DASHBOARD_SCORE_SALARY_PERM_ID, 'SuperAdmin'), false);
  assert.equal(utils.isDashboardScoreCardVisible(hideSalary, utils.DASHBOARD_SCORE_SALARY_PERM_ID, 'Employee'), false);
  assert.equal(utils.isDashboardScoreCardVisible(hideSalary, utils.DASHBOARD_SCORE_BONUS_PERM_ID, 'SuperAdmin'), true);

  // Toggle both cards on when missing -> appends both rows cleanly
  const appended = utils.toggleDashboardScoreVisibilityInPermissions(
    [],
    [utils.DASHBOARD_SCORE_SALARY_PERM_ID, utils.DASHBOARD_SCORE_BONUS_PERM_ID],
    false
  );
  assert.equal(appended.length, 2);
  assert.equal(utils.isDashboardScoreCardVisible(appended, utils.DASHBOARD_SCORE_SALARY_PERM_ID, 'SuperAdmin'), false);
  assert.equal(utils.isDashboardScoreCardVisible(appended, utils.DASHBOARD_SCORE_BONUS_PERM_ID, 'User'), false);
});

test('parseExcelDateSerial and buildCenteredXlsxBytes export native Excel dates across all 3 report builders', async () => {
  const XLSX = require('xlsx');
  const {
    parseExcelDateSerial,
    buildCenteredXlsxBytes,
    buildReportDetailRows
  } = await loadEsm('src/lib/reportExport.js');
  const { buildDisciplineExportDetailRows } = await loadEsm('src/lib/disciplineReportExport.js');
  const { buildRemainingAnnualLeaveExportRows } = await loadEsm('src/lib/annualLeaveReportExport.js');

  assert.equal(parseExcelDateSerial('25/12/2026'), 46381);
  assert.equal(parseExcelDateSerial('2026-12-25'), 46381);
  assert.equal(parseExcelDateSerial('12/10/2569'), parseExcelDateSerial('2026-10-12'));
  assert.equal(parseExcelDateSerial('29/02/2028') !== null, true);
  assert.equal(parseExcelDateSerial('31/02/2026'), null);
  assert.equal(parseExcelDateSerial('29/02/2026'), null);
  assert.equal(parseExcelDateSerial('-'), null);
  assert.equal(parseExcelDateSerial('101'), null);

  const users = [{ id: 'U1', employee_id: '101', fullname: 'สมชาย', agency_id: 'A1', department_id: 'D1' }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      buildReportDetailRows(
        [
          {
            id: 'LEV-0001',
            user_id: 'U1',
            leave_type: 'ลาพักร้อน',
            date_start: '2026-12-25',
            date_end: '2027-01-01',
            leave_duration: 2,
            leave_period: 'Full',
            description: 'ทดสอบ',
            status: 'Approved'
          },
          {
            id: 'LEV-0002',
            user_id: 'U1',
            leave_type: 'ลาป่วยมีใบรับรองแพทย์',
            date_start: '2569-10-12',
            date_end: '2028-02-29',
            leave_duration: 1,
            leave_period: 'Full',
            description: 'ไม่ใช่วันที่: 31/02/2026',
            status: 'Approved'
          }
        ],
        users
      )
    ),
    'รายงานการลา'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      buildDisciplineExportDetailRows(
        [
          {
            sourceLabel: 'บันทึกใหม่',
            user_id: 'U1',
            typeLabel: 'มาสาย',
            date_start: '2026-11-21',
            date_end: '2026-11-21',
            late_time: '08:15',
            quantity: 1,
            unit: 'วัน',
            deduction: 0.25,
            note: 'รถติด'
          }
        ],
        users,
        [{ id: 'A1', name: 'SMT' }],
        [{ id: 'D1', name: 'HR' }]
      )
    ),
    'รายงานขาด มาสาย ใบเตือน'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      buildRemainingAnnualLeaveExportRows([
        {
          employeeId: '101',
          fullname: 'สมชาย',
          agencyName: 'SMT',
          departmentName: 'HR',
          year: 2027,
          maxDays: 6,
          usedDays: 1,
          pendingUsedDays: 0,
          remainingDays: 5,
          effectiveDate: '2027-01-15'
        }
      ])
    ),
    'รายงานพักร้อนคงเหลือ'
  );

  const bytes = buildCenteredXlsxBytes(XLSX, wb);
  const parsedRaw = XLSX.read(bytes, { type: 'array', cellNF: true });
  const parsed = XLSX.read(bytes, { type: 'array', cellDates: true, cellNF: true });

  const checkDate = (sheetName, addr, y, m, d) => {
    const rawCell = parsedRaw.Sheets[sheetName][addr];
    assert.ok(rawCell, `Missing raw cell ${sheetName}!${addr}`);
    assert.equal(rawCell.t, 'n', `${sheetName}!${addr} raw Excel cell must be numeric serial`);
    const dd = String(d).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    const expectedIso = `${String(y).padStart(4, '0')}-${mm}-${dd}`;
    assert.equal(rawCell.v, parseExcelDateSerial(expectedIso));
    assert.equal(rawCell.z, 'dd/mm/yyyy');
    assert.equal(rawCell.w, `${dd}/${mm}/${y}`);

    const cell = parsed.Sheets[sheetName][addr];
    assert.ok(cell, `Missing cell ${sheetName}!${addr}`);
    assert.equal(cell.t, 'd', `${sheetName}!${addr} should be parsed as Excel Date`);
    assert.equal(cell.z, 'dd/mm/yyyy');
  };

  checkDate('รายงานการลา', 'F2', 2026, 12, 25);
  checkDate('รายงานการลา', 'G2', 2027, 1, 1);
  checkDate('รายงานการลา', 'F3', 2026, 10, 12);
  checkDate('รายงานการลา', 'G3', 2028, 2, 29);
  assert.equal(parsed.Sheets['รายงานการลา'].J3.t, 's');
  assert.equal(parsed.Sheets['รายงานการลา'].F1.t, 's');

  checkDate('รายงานขาด มาสาย ใบเตือน', 'H2', 2026, 11, 21);
  checkDate('รายงานขาด มาสาย ใบเตือน', 'I2', 2026, 11, 21);

  checkDate('รายงานพักร้อนคงเหลือ', 'K2', 2027, 1, 15);
  assert.equal(parsed.Sheets['รายงานพักร้อนคงเหลือ'].B2.t, 's');

  // Verify XML style indices dynamically from styles.xml: header (bold+center), date (dd/mm/yyyy+center), body (center)
  const cfb = XLSX.CFB.read(bytes, { type: 'array' });
  const decoder = new TextDecoder('utf-8');
  const stylesXml = decoder.decode(new Uint8Array(XLSX.CFB.find(cfb, '/xl/styles.xml').content));
  const cellXfsBlock = stylesXml.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/)[2];
  const xfs = cellXfsBlock.match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
  const totalXfs = xfs.length;
  const bodyIdx = totalXfs - 3;
  const headerIdx = totalXfs - 2;
  const dateIdx = totalXfs - 1;
  assert.ok(xfs[dateIdx].includes('applyNumberFormat="1"'));
  assert.ok(xfs[dateIdx].includes('horizontal="center" vertical="center"'));

  const sheet1Xml = decoder.decode(
    new Uint8Array(XLSX.CFB.find(cfb, '/xl/worksheets/sheet1.xml').content)
  );
  assert.ok(new RegExp(`<c r="F1"[^>]*\\bs="${headerIdx}"`).test(sheet1Xml));
  assert.ok(new RegExp(`<c r="F2"[^>]*\\bs="${dateIdx}"`).test(sheet1Xml));
  assert.ok(new RegExp(`<c r="G2"[^>]*\\bs="${dateIdx}"`).test(sheet1Xml));
  assert.ok(new RegExp(`<c r="C2"[^>]*\\bs="${bodyIdx}"`).test(sheet1Xml));
});
