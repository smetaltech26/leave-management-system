const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const loadEsm = (relPath) =>
  import(pathToFileURL(path.join(__dirname, '..', relPath)).href);

test('buildRemainingAnnualLeaveRows includes only users with remaining annual leave > 0', async () => {
  const mod = await loadEsm('src/lib/annualLeaveReportExport.js');
  const agencies = [{ id: 'A1', name: 'SMT' }];
  const departments = [
    { id: 'D1', name: 'HR' },
    { id: 'D2', name: 'Production' }
  ];
  const users = [
    { id: 'U1', employee_id: '101', fullname: 'สมชาย เหลือเต็ม', agency_id: 'A1', department_id: 'D1' },
    { id: 'U2', employee_id: '102', fullname: 'สมหญิง เหลือบางส่วน', agency_id: 'A1', department_id: 'D1' },
    { id: 'U3', employee_id: '103', fullname: 'สมศักดิ์ ใช้หมดแล้ว', agency_id: 'A1', department_id: 'D2' },
    { id: 'U4', employee_id: '104', fullname: 'สมหมาย ไม่มีสิทธิ์', agency_id: 'A1', department_id: 'D2' },
    { id: 'U5', employee_id: '105', fullname: 'สมศรี ไม่มีpolicy', agency_id: 'A1', department_id: 'D2' }
  ];
  const userPolicies = [
    { user_id: 'U1', leave_type: 'ลาพักร้อน', max_days: 6, year: 2026 },
    { user_id: 'U2', leave_type: 'ลาพักร้อน', max_days: 6, year: 2026, effective_date: '2026-01-01' },
    { user_id: 'U3', leave_type: 'ลาพักร้อน', max_days: 6, year: 2026 },
    { user_id: 'U4', leave_type: 'ลาพักร้อน', max_days: 0, year: 2026 },
    // Other year policy must not affect 2026
    { user_id: 'U2', leave_type: 'ลาพักร้อน', max_days: 10, year: 2025 }
  ];
  const requests = [
    // U1: Rejected & archived requests must NOT deduct quota -> stays 6 remaining
    { id: 'R1', user_id: 'U1', leave_type: 'ลาพักร้อน', date_start: '2026-04-01', leave_duration: 2, status: 'Rejected' },
    { id: 'R2', user_id: 'U1', leave_type: 'ลาพักร้อน', date_start: '2026-05-01', leave_duration: 1, status: 'Cancelled' },
    { id: 'R3', user_id: 'U1', leave_type: 'ลาพักร้อน', date_start: '2026-12-01', leave_duration: 1, status: 'Approved', exclude_from_quota: true },
    { id: 'R4', user_id: 'U1', leave_type: 'ลาพักร้อน', date_start: '2025-12-01', leave_duration: 3, status: 'Approved' },
    // U2: 2 approved + 1.5 pending = 3.5 used -> 2.5 remaining
    { id: 'R5', user_id: 'U2', leave_type: 'ลาพักร้อน', date_start: '2026-06-01', leave_duration: 2, status: 'Approved' },
    { id: 'R6', user_id: 'U2', leave_type: 'ลาพักร้อน', date_start: '2026-07-01', leave_duration: 1.5, status: 'Pending' },
    // U3: 6 approved -> 0 remaining -> MUST BE EXCLUDED
    { id: 'R7', user_id: 'U3', leave_type: 'ลาพักร้อน', date_start: '2026-08-01', leave_duration: 6, status: 'Approved' }
  ];

  const result = mod.buildRemainingAnnualLeaveRows({
    users,
    userPolicies,
    requests,
    agencies,
    departments,
    year: 2026,
    now: new Date('2026-12-24T08:00:00Z')
  });

  assert.equal(result.year, 2026);
  assert.equal(result.totalWithQuotaCount, 3); // U1, U2, U3
  assert.equal(result.rows.length, 2); // Only U1 and U2 still have > 0 remaining
  assert.equal(result.rows[0].userId, 'U1');
  assert.equal(result.rows[0].remainingDays, 6);
  assert.equal(result.rows[0].usedDays, 0);
  assert.equal(result.rows[1].userId, 'U2');
  assert.equal(result.rows[1].approvedUsedDays, 2);
  assert.equal(result.rows[1].pendingUsedDays, 1.5);
  assert.equal(result.rows[1].usedDays, 3.5);
  assert.equal(result.rows[1].remainingDays, 2.5);

  // Export detail & dept summary sheets
  const detail = mod.buildRemainingAnnualLeaveExportRows(result.rows);
  assert.equal(detail.length, 2);
  assert.equal(detail[0]['พักร้อนคงเหลือ (วัน)'], 6);
  assert.equal(detail[1]['รออนุมัติ (วัน)'], 1.5);
  assert.equal(detail[1]['วันที่เริ่มมีสิทธิ์'], '01/01/2026');

  const summary = mod.buildRemainingAnnualLeaveDeptSummaryRows(result.rows);
  assert.equal(summary.length, 1);
  assert.equal(summary[0]['ฝ่าย/แผนก'], 'HR');
  assert.equal(summary[0]['จำนวนพนักงานที่เหลือสิทธิ์ (คน)'], 2);
  assert.equal(summary[0]['สิทธิ์พักร้อนรวม (วัน)'], 12);
  assert.equal(summary[0]['ใช้ไปแล้วรวม (วัน)'], 3.5);
  assert.equal(summary[0]['พักร้อนคงเหลือรวม (วัน)'], 8.5);
});

test('annual leave report Excel export centers every header and body cell across both sheets', async () => {
  const XLSX = require('xlsx');
  const mod = await loadEsm('src/lib/annualLeaveReportExport.js');
  const { buildCenteredXlsxBytes } = await loadEsm('src/lib/reportExport.js');

  const detail = mod.buildRemainingAnnualLeaveExportRows([
    {
      employeeId: '101',
      fullname: 'สมชาย ใจดี',
      agencyName: 'SMT',
      departmentName: 'HR',
      year: 2026,
      maxDays: 6,
      usedDays: 2,
      pendingUsedDays: 0,
      remainingDays: 4,
      effectiveDate: '2026-01-01'
    }
  ]);
  const summary = mod.buildRemainingAnnualLeaveDeptSummaryRows([
    {
      agencyName: 'SMT',
      departmentName: 'HR',
      maxDays: 6,
      usedDays: 2,
      remainingDays: 4
    }
  ]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detail), 'รายงานพักร้อนคงเหลือ');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'สรุปตามแผนก');

  const bytes = buildCenteredXlsxBytes(XLSX, wb);
  const cfb = XLSX.CFB.read(bytes, { type: 'array' });
  const decoder = new TextDecoder('utf-8');
  const stylesXml = decoder.decode(new Uint8Array(XLSX.CFB.find(cfb, '/xl/styles.xml').content));
  assert.equal((stylesXml.match(/<alignment horizontal="center" vertical="center"\/>/g) || []).length, 3);
  assert.ok(stylesXml.includes('<font><b/>'));
  assert.ok(stylesXml.includes('formatCode="dd/mm/yyyy"'));

  const parsedRaw = XLSX.read(bytes, { type: 'array', cellNF: true });
  const effCell = parsedRaw.Sheets['รายงานพักร้อนคงเหลือ'].K2;
  assert.equal(effCell.t, 'n');
  assert.equal(effCell.v, 46023); // 2026-01-01 exact Excel 1900-system serial
  assert.equal(effCell.z, 'dd/mm/yyyy');
  assert.equal(effCell.w, '01/01/2026');

  for (const sheetPath of ['/xl/worksheets/sheet1.xml', '/xl/worksheets/sheet2.xml']) {
    const xml = decoder.decode(new Uint8Array(XLSX.CFB.find(cfb, sheetPath).content));
    const cellTags = xml.match(/<c\b[^>]*>/g) || [];
    assert.ok(cellTags.length > 0);
    for (const tag of cellTags) {
      assert.equal((tag.match(/\bs="/g) || []).length, 1);
    }
  }
});

test('selectExportAnnualLeaveRows exports all filtered rows when empty, or only selected visible employees', async () => {
  const mod = await loadEsm('src/lib/annualLeaveReportExport.js');
  const rows = [
    { userId: 'U1', employeeId: '101', fullname: 'เอ', agencyName: 'SMT', departmentName: 'HR', year: 2026, maxDays: 6, usedDays: 1, pendingUsedDays: 0, remainingDays: 5, effectiveDate: null },
    { userId: 'U2', employeeId: '102', fullname: 'บี', agencyName: 'SMT', departmentName: 'HR', year: 2026, maxDays: 6, usedDays: 2, pendingUsedDays: 0, remainingDays: 4, effectiveDate: null },
    { userId: 'U3', employeeId: '103', fullname: 'ซี', agencyName: 'SMT', departmentName: 'QA', year: 2026, maxDays: 6, usedDays: 3, pendingUsedDays: 0, remainingDays: 3, effectiveDate: null }
  ];

  // Empty selection -> exports all filtered rows
  assert.deepEqual(mod.selectExportAnnualLeaveRows(rows, []).map((r) => r.userId), ['U1', 'U2', 'U3']);

  // Specific selection including a hidden/stale ID -> exports only matching visible selected rows
  const picked = mod.selectExportAnnualLeaveRows(rows, ['U2', 'U999']);
  assert.deepEqual(picked.map((r) => r.userId), ['U2']);

  // Only stale IDs -> safely falls back to all filtered rows
  assert.deepEqual(mod.selectExportAnnualLeaveRows(rows, ['U999']).map((r) => r.userId), ['U1', 'U2', 'U3']);

  // Export detail & dept summary from selected rows only
  const detail = mod.buildRemainingAnnualLeaveExportRows(picked);
  const summary = mod.buildRemainingAnnualLeaveDeptSummaryRows(picked);
  assert.equal(detail.length, 1);
  assert.equal(detail[0]['พนักงาน'], 'บี');
  assert.equal(summary.length, 1);
  assert.equal(summary[0]['ฝ่าย/แผนก'], 'HR');
  assert.equal(summary[0]['จำนวนพนักงานที่เหลือสิทธิ์ (คน)'], 1);
  assert.equal(summary[0]['พักร้อนคงเหลือรวม (วัน)'], 4);
});

test('getCurrentAnnualLeaveReportYear and default report show only the latest active year after reset', async () => {
  const mod = await loadEsm('src/lib/annualLeaveReportExport.js');
  const agencies = [{ id: 'A1', name: 'SMT' }];
  const departments = [{ id: 'D1', name: 'HR' }];
  const users = [
    { id: 'U1', employee_id: '101', fullname: 'สมชาย', agency_id: 'A1', department_id: 'D1' }
  ];

  // Before reset: only 2026 policies exist -> active year is 2026
  const beforeResetPolicies = [
    { user_id: 'U1', leave_type: 'ลาพักร้อน', max_days: 6, year: 2026 }
  ];
  assert.equal(mod.getCurrentAnnualLeaveReportYear(beforeResetPolicies, new Date('2026-12-24T08:00:00Z')), 2026);

  // After reset: 2027 policies exist alongside retained 2026 policies -> MUST strictly display 2027 only
  const afterResetPolicies = [
    { user_id: 'U1', leave_type: 'ลาพักร้อน', max_days: 6, year: 2026 },
    { user_id: 'U1', leave_type: 'ลาพักร้อน', max_days: 7, year: 2027 }
  ];
  assert.equal(mod.getCurrentAnnualLeaveReportYear(afterResetPolicies, new Date('2027-01-01T08:00:00Z')), 2027);

  const requests = [
    { id: '2026-LEV-0500', user_id: 'U1', leave_type: 'ลาพักร้อน', date_start: '2026-12-10', leave_duration: 3, status: 'Approved', exclude_from_quota: true },
    { id: 'LEV-0001', user_id: 'U1', leave_type: 'ลาพักร้อน', date_start: '2027-01-10', leave_duration: 1, status: 'Approved' }
  ];
  const reportAfterReset = mod.buildRemainingAnnualLeaveRows({
    users,
    userPolicies: afterResetPolicies,
    requests,
    agencies,
    departments,
    now: new Date('2027-01-15T08:00:00Z')
  });
  assert.equal(reportAfterReset.year, 2027);
  assert.equal(reportAfterReset.rows.length, 1);
  assert.equal(reportAfterReset.rows[0].year, 2027);
  assert.equal(reportAfterReset.rows[0].maxDays, 7);
  assert.equal(reportAfterReset.rows[0].usedDays, 1);
  assert.equal(reportAfterReset.rows[0].remainingDays, 6);

  // Empty policies fallback to current Bangkok calendar year
  assert.equal(mod.getCurrentAnnualLeaveReportYear([], new Date('2027-01-01T08:00:00Z')), 2027);
});
