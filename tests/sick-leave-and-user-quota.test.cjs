const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const loadEsm = (relPath) =>
  import(pathToFileURL(path.join(__dirname, '..', relPath)).href);

test('sick leave splits into 2 request options while sharing 1 combined 30-day quota', async () => {
  const utils = await loadEsm('src/lib/leaveTypeUtils.js');

  const dbLeaveTypes = [
    { id: '1', name: 'ลาป่วย', color: 'text-rose-500', bg: 'bg-rose-500' },
    { id: '2', name: 'ลากิจได้รับค่าจ้าง', color: 'text-blue-500', bg: 'bg-blue-500' },
    { id: '3', name: 'ลาพักร้อน', color: 'text-amber-500', bg: 'bg-amber-500' }
  ];

  // Dropdown ยื่นคำขอ: แตก "ลาป่วย" เป็น 2 ประเภทย่อย
  const reqOptions = utils.getRequestLeaveTypeOptions(dbLeaveTypes);
  assert.deepEqual(
    reqOptions.map((o) => o.value),
    ['ลาป่วยมีใบรับรองแพทย์', 'ลาป่วยไม่มีใบรับรองแพทย์', 'ลากิจได้รับค่าจ้าง', 'ลาพักร้อน']
  );

  // Dropdown โควต้า: คง "ลาป่วย" เพียง 1 โควต้า
  const quotaOptions = utils.getQuotaLeaveTypeOptions(dbLeaveTypes);
  assert.deepEqual(
    quotaOptions.map((o) => o.name),
    ['ลาป่วย', 'ลากิจได้รับค่าจ้าง', 'ลาพักร้อน']
  );
  assert.equal(quotaOptions[0].isSharedSickQuota, true);

  // Mapping โควต้าร่วมกัน
  assert.equal(utils.getPolicyLeaveType('ลาป่วยมีใบรับรองแพทย์'), 'ลาป่วย');
  assert.equal(utils.getPolicyLeaveType('ลาป่วยไม่มีใบรับรองแพทย์'), 'ลาป่วย');
  assert.equal(utils.getPolicyLeaveType('ลาป่วย'), 'ลาป่วย');
  assert.equal(utils.isSamePolicyLeaveType('ลาป่วยมีใบรับรองแพทย์', 'ลาป่วยไม่มีใบรับรองแพทย์'), true);
  assert.equal(utils.isSamePolicyLeaveType('ลาป่วยมีใบรับรองแพทย์', 'ลาป่วย'), true);
  assert.equal(utils.isSamePolicyLeaveType('ลาป่วยมีใบรับรองแพทย์', 'ลาพักร้อน'), false);
  assert.equal(utils.getDefaultMaxDays('ลาป่วยมีใบรับรองแพทย์'), 30);
  assert.equal(utils.getDefaultMaxDays('ลาป่วยไม่มีใบรับรองแพทย์'), 30);

  // ค้นหา policy เดิมของพนักงานเมื่อยื่นลาป่วยทั้ง 2 แบบ
  const policies = [
    { id: 'p1', user_id: 'USER-010', leave_type: 'ลาป่วย', max_days: 30, used_days: 4, remaining_days: 26, year: 2026 }
  ];
  assert.equal(utils.findUserPolicyForLeaveType(policies, 'USER-010', 'ลาป่วยมีใบรับรองแพทย์', 2026)?.id, 'p1');
  assert.equal(utils.findUserPolicyForLeaveType(policies, 'USER-010', 'ลาป่วยไม่มีใบรับรองแพทย์', 2026)?.id, 'p1');

  // แก้ไขใบลาเก่าที่เคยบันทึกเป็น "ลาป่วย" เฉยๆ ต้องไม่หลุดค่า
  const legacyOptions = utils.getRequestLeaveTypeOptions(dbLeaveTypes, 'ลาป่วย');
  assert.equal(legacyOptions[0].value, 'ลาป่วย');
  assert.equal(legacyOptions[0].isLegacy, true);

  // เงื่อนไขบังคับแนบไฟล์: เฉพาะลาป่วยมีใบรับรองแพทย์เท่านั้น
  assert.equal(utils.isAttachmentRequiredForLeaveType('ลาป่วยมีใบรับรองแพทย์'), true);
  assert.equal(utils.isAttachmentRequiredForLeaveType('ลาป่วยไม่มีใบรับรองแพทย์'), false);
  assert.equal(utils.isAttachmentRequiredForLeaveType('ลาพักร้อน'), false);
});

test('Excel export separates sick leave with/without medical certificate in detail and summary sheets', async () => {
  const exporter = await loadEsm('src/lib/reportExport.js');

  const users = [
    { id: 'USER-003', fullname: 'สมชาย ใจดี', employee_id: '160', agency_id: 'AG1', department_id: 'DP1' }
  ];
  const agencies = [{ id: 'AG1', name: 'Machine' }];
  const departments = [{ id: 'DP1', name: 'ฝ่ายผลิต MA' }];
  const leaveTypes = [
    { id: '1', name: 'ลาป่วย' },
    { id: '2', name: 'ลาพักร้อน' }
  ];
  const userPolicies = [
    { id: 'pol-1', user_id: 'USER-003', leave_type: 'ลาป่วย', max_days: 30, used_days: 3.5, remaining_days: 26.5, year: 2026 }
  ];
  const requests = [
    {
      id: 'LEV-0001',
      user_id: 'USER-003',
      leave_type: 'ลาป่วยมีใบรับรองแพทย์',
      date_start: '2026-06-01',
      date_end: '2026-06-02',
      leave_duration: 2,
      leave_period: 'Full',
      description: 'ไข้หวัดใหญ่',
      status: 'Approved'
    },
    {
      id: 'LEV-0002',
      user_id: 'USER-003',
      leave_type: 'ลาป่วยไม่มีใบรับรองแพทย์',
      date_start: '2026-06-10',
      date_end: '2026-06-10',
      leave_duration: 1,
      leave_period: 'Full',
      description: 'ปวดศีรษะ',
      status: 'Pending'
    },
    {
      id: 'LEV-0003',
      user_id: 'USER-003',
      leave_type: 'ลาป่วยไม่มีใบรับรองแพทย์',
      date_start: '2026-06-12',
      date_end: '2026-06-12',
      leave_duration: 1,
      leave_period: 'Full',
      description: 'ยกเลิกแล้ว',
      status: 'Rejected'
    },
    {
      id: 'LEV-0004',
      user_id: 'USER-003',
      leave_type: 'ลาพักร้อน',
      date_start: '2026-06-20',
      date_end: '2026-06-20',
      leave_duration: 0.5,
      leave_period: 'Morning',
      description: 'ธุระส่วนตัว',
      status: 'Approved'
    }
  ];

  // Sheet 1: รายละเอียดคงโครงสร้างเดิมและแยกประเภทลาป่วยชัดเจน
  const detailRows = exporter.buildReportDetailRows(requests, users);
  assert.equal(detailRows.length, 4);
  assert.equal(detailRows[0]['ประเภท'], 'ลาป่วยมีใบรับรองแพทย์');
  assert.equal(detailRows[1]['ประเภท'], 'ลาป่วยไม่มีใบรับรองแพทย์');
  assert.equal(detailRows[0]['วันที่เริ่ม'], '01/06/2026');
  assert.equal(detailRows[3]['ช่วง'], 'เช้า');

  // Sheet 2: สรุปรายพนักงาน แยกคอลัมน์มี/ไม่มีใบรับรองแพทย์ และคำนวณโควต้ารวม (ไม่รวม Rejected)
  const summaryRows = exporter.buildReportSummaryRows(requests, users, agencies, departments, leaveTypes, userPolicies);
  assert.equal(summaryRows.length, 1);
  assert.equal(summaryRows[0]['ลาป่วยมีใบรับรองแพทย์ (วัน)'], 2);
  assert.equal(summaryRows[0]['ลาป่วยไม่มีใบรับรองแพทย์ (วัน)'], 1);
  assert.equal(summaryRows[0]['รวมลาป่วยทั้งหมด (วัน)'], 3);
  assert.equal(summaryRows[0]['สิทธิ์ลาป่วยรวม (วัน)'], 30);
  assert.equal(summaryRows[0]['ลาป่วยคงเหลือ (วัน)'], 27);
  assert.equal(summaryRows[0]['ลาพักร้อน (วัน)'], 0.5);
  assert.equal(summaryRows[0]['รวมวันลาทุกประเภท (วัน)'], 3.5);
});

test('user quota inline sync plans only necessary creates/updates/deletes and preserves other years & users', async () => {
  const sync = await loadEsm('src/lib/userQuotaSync.js');

  const originalPolicies = [
    { id: 'p-sick-2026', user_id: 'USER-004', leave_type: 'ลาป่วย', max_days: 30, used_days: 2, remaining_days: 28, year: 2026 },
    { id: 'p-ann-2026', user_id: 'USER-004', leave_type: 'ลาพักร้อน', max_days: 7, used_days: 1, remaining_days: 6, year: 2026 },
    { id: 'p-oth-2026', user_id: 'USER-004', leave_type: 'ลาอื่นๆ', max_days: 15, used_days: 0, remaining_days: 15, year: 2026 },
    { id: 'p-sick-2025', user_id: 'USER-004', leave_type: 'ลาป่วย', max_days: 30, used_days: 5, remaining_days: 25, year: 2025 },
    { id: 'p-other-user', user_id: 'USER-005', leave_type: 'ลาป่วย', max_days: 30, used_days: 0, remaining_days: 30, year: 2026 }
  ];

  // โหลดเฉพาะปี 2026 ของ USER-004
  const loaded = sync.loadEditableQuotasForUser(originalPolicies, 'USER-004', 2026);
  assert.equal(loaded.length, 3);

  // แก้ไข: คงลาป่วยเดิม, เปลี่ยนลาพักร้อนเป็น 10 วัน, ลบลาอื่นๆ, เพิ่มลากิจได้รับค่าจ้าง 3 วัน
  const editedDrafts = [
    { id: 'p-sick-2026', leave_type: 'ลาป่วย', max_days: 30, used_days: 2, year: 2026 },
    { id: 'p-ann-2026', leave_type: 'ลาพักร้อน', max_days: 10, used_days: 1, year: 2026 },
    { id: null, leave_type: 'ลากิจได้รับค่าจ้าง', max_days: 3, used_days: 0, year: 2026 }
  ];

  const plan = sync.planQuotaMutations(editedDrafts, originalPolicies, 'USER-004', 2026);
  assert.equal(plan.toUpdate.length, 1);
  assert.equal(plan.toUpdate[0].id, 'p-ann-2026');
  assert.equal(plan.toUpdate[0].payload.max_days, 10);
  assert.equal(plan.toDelete.length, 1);
  assert.equal(plan.toDelete[0], 'p-oth-2026');
  assert.equal(plan.toCreate.length, 1);
  assert.equal(plan.toCreate[0].leave_type, 'ลากิจได้รับค่าจ้าง');

  // ทดสอบ sync + apply state
  const calls = { created: [], updated: [], deleted: [] };
  const fakeApi = {
    createUserPolicy: async (p) => {
      calls.created.push(p);
      return { ...p, id: 'p-pers-2026' };
    },
    updateUserPolicy: async (id, p) => {
      calls.updated.push({ id, p });
      return { ...p, id };
    },
    deleteUserPolicy: async (id) => {
      calls.deleted.push(id);
    }
  };

  const result = await sync.syncUserQuotasWithApi({
    api: fakeApi,
    userId: 'USER-004',
    drafts: editedDrafts,
    originalPolicies,
    year: 2026
  });

  const nextState = sync.applySyncedQuotasToState(originalPolicies, result);
  assert.equal(nextState.some((p) => p.id === 'p-oth-2026'), false);
  assert.equal(nextState.find((p) => p.id === 'p-ann-2026')?.remaining_days, 9);
  assert.equal(nextState.find((p) => p.id === 'p-pers-2026')?.max_days, 3);
  // ข้อมูลปี 2025 และพนักงานคนอื่นต้องไม่ถูกแตะ
  assert.equal(nextState.find((p) => p.id === 'p-sick-2025')?.used_days, 5);
  assert.equal(nextState.find((p) => p.id === 'p-other-user')?.max_days, 30);

  // ทดสอบ validation ค่าติดลบ
  assert.throws(
    () => sync.planQuotaMutations([{ leave_type: 'ลาป่วย', max_days: -1, used_days: 0 }], [], 'USER-004', 2026),
    /0 ถึง 365/
  );
});

test('annual leave effective_date blocks dates before eligibility and allows advance requests on/after eligibility date', async () => {
  const utils = await loadEsm('src/lib/leaveTypeUtils.js');
  const sync = await loadEsm('src/lib/userQuotaSync.js');

  const annualPolicyWithDate = {
    id: 'p-ann-1',
    user_id: 'USER-099',
    leave_type: 'ลาพักร้อน',
    max_days: 6,
    used_days: 0,
    year: 2026,
    effective_date: '2027-01-01'
  };

  // เลือกวันเริ่มลาก่อนวันเริ่มมีสิทธิ์ -> ห้ามลาพักร้อน
  const before = utils.checkAnnualLeaveEligibility('ลาพักร้อน', '2026-12-31', annualPolicyWithDate);
  assert.equal(before.eligible, false);
  assert.equal(before.effectiveDate, '2027-01-01');
  assert.match(before.message, /01\/01\/2027/);

  // ยื่นล่วงหน้าสำหรับวันลาที่ตรงวันเริ่มมีสิทธิ์หรือหลังจากนั้น -> อนุญาต
  const onDate = utils.checkAnnualLeaveEligibility('ลาพักร้อน', '2027-01-01', annualPolicyWithDate);
  assert.equal(onDate.eligible, true);
  const afterDate = utils.checkAnnualLeaveEligibility('ลาพักร้อน', '2027-02-15', annualPolicyWithDate);
  assert.equal(afterDate.eligible, true);

  // ไม่ได้กำหนด effective_date -> ใช้สิทธิ์ได้ทันที
  const noLimit = utils.checkAnnualLeaveEligibility('ลาพักร้อน', '2026-06-01', { ...annualPolicyWithDate, effective_date: null });
  assert.equal(noLimit.eligible, true);

  // ประเภทการลาอื่นไม่ได้รับผลกระทบ
  const sickLeave = utils.checkAnnualLeaveEligibility('ลาป่วยมีใบรับรองแพทย์', '2026-06-01', annualPolicyWithDate);
  assert.equal(sickLeave.eligible, true);

  // planQuotaMutations ตรวจจับการแก้ไข effective_date และไม่บันทึก effective_date ให้ประเภทอื่น
  const plan = sync.planQuotaMutations(
    [
      { id: 'p-ann-1', leave_type: 'ลาพักร้อน', max_days: 6, used_days: 0, year: 2026, effective_date: '2027-03-01' },
      { id: null, leave_type: 'ลาป่วย', max_days: 30, used_days: 0, year: 2026, effective_date: '2027-03-01' }
    ],
    [annualPolicyWithDate],
    'USER-099',
    2026
  );
  assert.equal(plan.toUpdate.length, 1);
  assert.equal(plan.toUpdate[0].payload.effective_date, '2027-03-01');
  assert.equal(plan.toCreate.length, 1);
  assert.equal(plan.toCreate[0].effective_date, null);
});

test('retained Nov-Dec requests are excluded from next-year quota and quotas restart Jan 1 each year', async () => {
  const utils = await loadEsm('src/lib/leaveTypeUtils.js');

  const novArchived = {
    id: '2026-LEV-0850',
    user_id: 'USER-010',
    leave_type: 'ลาป่วยมีใบรับรองแพทย์',
    date_start: '2026-11-12',
    leave_duration: 2,
    status: 'Approved',
    exclude_from_quota: true
  };
  const decActivePriorYear = {
    id: '2026-LEV-0950',
    user_id: 'USER-010',
    leave_type: 'ลาพักร้อน',
    date_start: '2026-12-20',
    leave_duration: 1,
    status: 'Approved',
    exclude_from_quota: false
  };
  const janNewYear = {
    id: 'LEV-0001',
    user_id: 'USER-010',
    leave_type: 'ลาป่วยไม่มีใบรับรองแพทย์',
    date_start: '2027-01-05',
    leave_duration: 1,
    status: 'Approved',
    exclude_from_quota: false
  };

  assert.equal(utils.isNovDecRequest(novArchived), true);
  assert.equal(utils.isNovDecRequest(decActivePriorYear), true);
  assert.equal(utils.isNovDecRequest(janNewYear), false);

  // รายการ พ.ย.–ธ.ค. ปีก่อน (ทั้งที่ mark exclude_from_quota หรืออยู่คนละปี) ต้องไม่ถูกนับในโควต้าปี 2027
  assert.equal(utils.isRequestCountedInQuota(novArchived, 2026), false);
  assert.equal(utils.isRequestCountedInQuota(novArchived, 2027), false);
  assert.equal(utils.isRequestCountedInQuota(decActivePriorYear, 2027), false);
  assert.equal(utils.isRequestCountedInQuota(janNewYear, 2027), true);

  // เมื่อมี policy หลายปี (2026 + 2027) ต้องเลือกเฉพาะปีล่าสุดไม่แสดงการ์ดเบิ้ล
  const multiYearPolicies = [
    { id: 'p26', user_id: 'USER-010', leave_type: 'ลาป่วย', max_days: 30, used_days: 5, year: 2026 },
    { id: 'p27', user_id: 'USER-010', leave_type: 'ลาป่วย', max_days: 30, used_days: 0, year: 2027 }
  ];
  assert.equal(utils.getActiveQuotaYearForUser(multiYearPolicies, 'USER-010', 2026), 2027);
  const activePolicies = utils.getActivePoliciesForUser(multiYearPolicies, 'USER-010', 2026);
  assert.equal(activePolicies.length, 1);
  assert.equal(activePolicies[0].id, 'p27');
});

test('isRequestInCurrentHomeHistory shows only active-year non-archived requests for the current user', async () => {
  const utils = await loadEsm('src/lib/leaveTypeUtils.js');

  const archived2026 = {
    id: '2026-LEV-0250',
    user_id: 'USER-010',
    date_start: '2026-04-10',
    exclude_from_quota: true
  };
  const active2026 = {
    id: 'LEV-0800',
    user_id: 'USER-010',
    date_start: '2026-12-20',
    exclude_from_quota: false
  };
  const active2027 = {
    id: 'LEV-0001',
    user_id: 'USER-010',
    date_start: '2027-01-05',
    exclude_from_quota: false
  };
  const otherUser2027 = {
    id: 'LEV-0002',
    user_id: 'USER-999',
    date_start: '2027-01-06',
    exclude_from_quota: false
  };

  // In quota year 2027: only active2027 appears on Home Dashboard recent history
  assert.equal(utils.isRequestInCurrentHomeHistory(archived2026, 'USER-010', 2027), false);
  assert.equal(utils.isRequestInCurrentHomeHistory(active2026, 'USER-010', 2027), false);
  assert.equal(utils.isRequestInCurrentHomeHistory(active2027, 'USER-010', 2027), true);
  assert.equal(utils.isRequestInCurrentHomeHistory(otherUser2027, 'USER-010', 2027), false);

  // In quota year 2026: active2026 appears, archived excluded
  assert.equal(utils.isRequestInCurrentHomeHistory(archived2026, 'USER-010', 2026), false);
  assert.equal(utils.isRequestInCurrentHomeHistory(active2026, 'USER-010', 2026), true);
});
