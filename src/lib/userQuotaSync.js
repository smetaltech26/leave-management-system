import {
  getPolicyLeaveType,
  isSamePolicyLeaveType,
  isAnnualLeaveType,
  normalizeEffectiveDate,
  getDefaultMaxDays,
  getQuotaLeaveTypeOptions,
  STANDARD_QUOTA_DEFAULTS
} from './leaveTypeUtils.js';

/**
 * สร้างรายการโควต้ามาตรฐานเริ่มต้น (กรองเฉพาะประเภทที่มีใน leaveTypes ของระบบถ้ามี)
 */
export const buildStandardQuotaDrafts = (leaveTypes = [], year = new Date().getFullYear()) => {
  const availableOptions = getQuotaLeaveTypeOptions(leaveTypes);
  const availableSet = new Set(availableOptions.map((o) => o.name));

  const matched = STANDARD_QUOTA_DEFAULTS.filter((item) => availableSet.has(item.leave_type));
  const source = matched.length > 0 ? matched : STANDARD_QUOTA_DEFAULTS;

  return source.map((item) => ({
    id: null,
    leave_type: item.leave_type,
    max_days: item.max_days,
    used_days: 0,
    year,
    effective_date: ''
  }));
};

/**
 * โหลดโควต้าปีปัจจุบันของพนักงานเดิมสำหรับแสดงในฟอร์มแก้ไข
 */
export const loadEditableQuotasForUser = (userPolicies = [], userId, year = new Date().getFullYear()) => {
  if (!userId) return [];
  const matching = (userPolicies || []).filter(
    (p) => p && p.user_id === userId && (!p.year || Number(p.year) === Number(year))
  );

  // Deduplicate by policy leave type (กรณีมีข้อมูลซ้ำ ให้ใช้ตัวที่ตรงปีปัจจุบันก่อน)
  const byType = new Map();
  for (const p of matching) {
    const policyType = getPolicyLeaveType(p.leave_type);
    if (!policyType) continue;
    const existing = byType.get(policyType);
    if (!existing || Number(p.year) === Number(year)) {
      byType.set(policyType, {
        id: p.id || null,
        leave_type: policyType,
        max_days: Number(p.max_days) || 0,
        used_days: Number(p.used_days) || 0,
        year: Number(p.year) || year,
        effective_date: isAnnualLeaveType(policyType) ? (normalizeEffectiveDate(p.effective_date) || '') : ''
      });
    }
  }

  return Array.from(byType.values());
};

/**
 * คำนวณแผนการสร้าง / แก้ไข / ลบ โควต้า โดยไม่แตะต้องรายการที่ไม่มีการเปลี่ยนแปลงและไม่แตะปีอื่น
 */
export const planQuotaMutations = (drafts = [], originalPolicies = [], userId, year = new Date().getFullYear()) => {
  const cleanDrafts = [];
  const seenTypes = new Set();

  for (const d of drafts || []) {
    const policyType = getPolicyLeaveType(d?.leave_type);
    if (!policyType || seenTypes.has(policyType)) continue;
    seenTypes.add(policyType);

    const maxDays = Number(d.max_days);
    const usedDays = Number(d.used_days || 0);
    if (!Number.isFinite(maxDays) || maxDays < 0 || maxDays > 365) {
      throw new Error(`จำนวนสิทธิ์ทั้งหมดของ "${policyType}" ต้องอยู่ระหว่าง 0 ถึง 365 วัน`);
    }
    if (!Number.isFinite(usedDays) || usedDays < 0 || usedDays > 365) {
      throw new Error(`จำนวนวันใช้ไปแล้วของ "${policyType}" ต้องอยู่ระหว่าง 0 ถึง 365 วัน`);
    }

    const rawEff = isAnnualLeaveType(policyType) ? (d.effective_date || '') : '';
    const effectiveDate = rawEff ? normalizeEffectiveDate(rawEff) : null;
    if (rawEff && !effectiveDate) {
      throw new Error(`รูปแบบวันที่เริ่มมีสิทธิ์ของ "${policyType}" ไม่ถูกต้อง`);
    }

    cleanDrafts.push({
      id: d.id || null,
      user_id: userId,
      leave_type: policyType,
      max_days: maxDays,
      used_days: usedDays,
      year: Number(d.year) || year,
      effective_date: effectiveDate
    });
  }

  const origForYear = (originalPolicies || []).filter(
    (p) => p && p.user_id === userId && (!p.year || Number(p.year) === Number(year))
  );

  const toCreate = [];
  const toUpdate = [];
  const toDelete = [];
  const matchedOrigIds = new Set();

  for (const draft of cleanDrafts) {
    const orig = origForYear.find(
      (p) => (draft.id && p.id === draft.id) || isSamePolicyLeaveType(p.leave_type, draft.leave_type)
    );

    if (orig) {
      matchedOrigIds.add(orig.id);
      const origMax = Number(orig.max_days) || 0;
      const origUsed = Number(orig.used_days) || 0;
      const origType = getPolicyLeaveType(orig.leave_type);
      const origEff = isAnnualLeaveType(origType) ? normalizeEffectiveDate(orig.effective_date) : null;
      if (
        origMax !== draft.max_days ||
        origUsed !== draft.used_days ||
        orig.leave_type !== origType ||
        origEff !== draft.effective_date
      ) {
        toUpdate.push({
          id: orig.id,
          payload: {
            user_id: userId,
            leave_type: draft.leave_type,
            max_days: draft.max_days,
            used_days: draft.used_days,
            year: Number(orig.year) || draft.year,
            effective_date: draft.effective_date
          }
        });
      }
    } else {
      toCreate.push({
        user_id: userId,
        leave_type: draft.leave_type,
        max_days: draft.max_days,
        used_days: draft.used_days,
        year: draft.year,
        effective_date: draft.effective_date
      });
    }
  }

  for (const orig of origForYear) {
    if (orig.id && !matchedOrigIds.has(orig.id)) {
      toDelete.push(orig.id);
    }
  }

  return { toCreate, toUpdate, toDelete };
};

/**
 * ดำเนินการ sync โควต้ากับ API และคืนรายการเปลี่ยนแปลงสำหรับอัปเดต state
 */
export const syncUserQuotasWithApi = async ({
  api,
  userId,
  drafts,
  originalPolicies,
  year = new Date().getFullYear()
}) => {
  const { toCreate, toUpdate, toDelete } = planQuotaMutations(drafts, originalPolicies, userId, year);

  const deletedIds = [];
  const savedPolicies = [];

  for (const id of toDelete) {
    await api.deleteUserPolicy(id);
    deletedIds.push(id);
  }

  for (const item of toUpdate) {
    const updated = await api.updateUserPolicy(item.id, item.payload);
    savedPolicies.push({
      ...updated,
      remaining_days: (Number(updated.max_days) || 0) - (Number(updated.used_days) || 0)
    });
  }

  for (const payload of toCreate) {
    const created = await api.createUserPolicy(payload);
    savedPolicies.push({
      ...created,
      remaining_days: (Number(created.max_days) || 0) - (Number(created.used_days) || 0)
    });
  }

  return { deletedIds, savedPolicies };
};

/**
 * รวมผลลัพธ์จาก syncUserQuotasWithApi เข้ากับ state userPolicies เดิม
 */
export const applySyncedQuotasToState = (prevPolicies = [], { deletedIds = [], savedPolicies = [] }) => {
  const deletedSet = new Set(deletedIds);
  let next = (prevPolicies || []).filter((p) => !deletedSet.has(p.id));

  for (const saved of savedPolicies) {
    const idx = next.findIndex(
      (p) =>
        p.id === saved.id ||
        (p.user_id === saved.user_id &&
          isSamePolicyLeaveType(p.leave_type, saved.leave_type) &&
          Number(p.year || 0) === Number(saved.year || 0))
    );
    if (idx !== -1) {
      next = [...next];
      next[idx] = saved;
    } else {
      next = [...next, saved];
    }
  }

  return next;
};

export const getNextAvailableQuotaDefault = (leaveTypes = [], currentDrafts = []) => {
  const options = getQuotaLeaveTypeOptions(leaveTypes);
  const usedTypes = new Set((currentDrafts || []).map((d) => getPolicyLeaveType(d.leave_type)));
  const firstUnused = options.find((o) => !usedTypes.has(o.name)) || options[0];
  const leaveType = firstUnused?.name || 'ลาป่วย';
  return {
    leave_type: leaveType,
    max_days: getDefaultMaxDays(leaveType),
    used_days: 0,
    effective_date: ''
  };
};
