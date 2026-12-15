import { supabase } from '../lib/supabase';

const getPolicyLeaveType = (leaveType) => {
  const normalized = typeof leaveType === 'string' ? leaveType.trim() : '';
  if (
    normalized === 'ลาป่วย' ||
    normalized === 'ลาป่วยมีใบรับรองแพทย์' ||
    normalized === 'ลาป่วยไม่มีใบรับรองแพทย์' ||
    normalized.toLowerCase() === 'sick' ||
    normalized.toLowerCase() === 'sick leave'
  ) {
    return 'ลาป่วย';
  }
  return normalized;
};

// ==========================================
// 1. Fetching Data (Get All)
// ==========================================

export const fetchAllUsers = async () => {
  const { data, error } = await supabase
    .from('users')
    .select('id, email, fullname, agency_id, department_id, role, approver_step1_id, approver_step2_id, approver_step3_id, line_user_id, avatar_url, employee_id, created_at, auth_id');
  if (error) throw error;
  return (data || []).sort((a, b) => {
    const numA = parseInt((a.id || '').replace(/[^0-9]/g, ''), 10) || 0;
    const numB = parseInt((b.id || '').replace(/[^0-9]/g, ''), 10) || 0;
    if (numA !== numB) return numA - numB;
    return (a.id || '').localeCompare(b.id || '');
  });
};

export const fetchAllAgencies = async () => {
  const { data, error } = await supabase.from('agencies').select('*');
  if (error) throw error;
  return data || [];
};

export const fetchAllDepartments = async () => {
  const { data, error } = await supabase.from('departments').select('*');
  if (error) throw error;
  return data || [];
};

export const fetchAllLeaveTypes = async () => {
  const { data, error } = await supabase.from('leave_types').select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
};

// Annual reports can exceed PostgREST's per-response row limit.
const fetchAllRows = async (makeQuery) => {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await makeQuery().range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
};

export const fetchAllUserPolicies = async () => fetchAllRows(() =>
  supabase.from('user_policies').select('*').order('id', { ascending: true })
);

export const fetchAllRequests = async () => {
  // We need to fetch requests along with their approval steps and attachments
  const data = await fetchAllRows(() => supabase
    .from('leave_requests')
    .select(`
      *,
      approvers:approval_steps(*),
      attachments:attachments(*)
    `)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false }));
  
  // Format the returned data to match the existing state structure
  return (data || []).map(req => {
    let approvers = [...(req.approvers || [])].sort((a, b) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0));

    // ตรวจสอบความถูกต้อง: หากใบลาถูกปฏิเสธ (Rejected) หรือมี Step ใดเป็น Rejected ให้ปรับทุก Step ถัดไปเป็น Rejected เสมอ
    const hasRejectedStep = approvers.find(a => a.status === 'Rejected');
    if (req.status === 'Rejected' || hasRejectedStep) {
      const rejectStepNum = hasRejectedStep ? Number(hasRejectedStep.step_number) : (Number(req.current_step) || 1);
      approvers = approvers.map(a => {
        const stepNum = Number(a.step_number) || 1;
        if (stepNum > rejectStepNum && a.status === 'Pending') {
          return {
            ...a,
            status: 'Rejected',
            comment: a.comment || `ไม่อนุมัติ (ตามลำดับขั้นที่ ${rejectStepNum})`
          };
        }
        return a;
      });
    }

    return {
      ...req,
      approvers,
      attachments: req.attachments || []
    };
  });
};

export const fetchAllHolidays = async () => {
  const { data, error } = await supabase.from('holidays').select('*').order('date', { ascending: true });
  if (error) throw error;
  return data || [];
};

// Persist only editable holiday fields; let the database generate the UUID.
const holidayPayload = ({ date, title }) => {
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') ||
      !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw new Error('กรุณาระบุวันที่ให้ถูกต้อง');
  }
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  if (!trimmedTitle) throw new Error('กรุณาระบุชื่อวันหยุด');
  return { date, title: trimmedTitle, year: Number(date.slice(0, 4)) };
};

export const createHoliday = async (values) => {
  const { data, error } = await supabase.from('holidays')
    .insert([holidayPayload(values)]).select('*').single();
  if (error) throw error;
  return data;
};

export const updateHoliday = async (id, values) => {
  if (!id) throw new Error('ไม่พบรหัสวันหยุด');
  const { data, error } = await supabase.from('holidays')
    .update(holidayPayload(values)).eq('id', id).select('*').single();
  if (error) throw error;
  return data;
};

export const deleteHoliday = async (id) => {
  if (!id) throw new Error('ไม่พบรหัสวันหยุด');
  // Require a returned row: an RLS-filtered/no-op delete must not look successful.
  const { data, error } = await supabase.from('holidays')
    .delete().eq('id', id).select('id').single();
  if (error) throw error;
  return data;
};

export const fetchAllPermissions = async () => {
  const { data, error } = await supabase.from('role_permissions').select('*');
  if (error) throw error;
  
  // Format to match old permissions.json structure for easier integration
  return (data || []).map(p => ({
      MenuItems: p.id,
    'เมนู': p.menu_name,
    SuperAdmin: p.SuperAdmin,
    Admin: p.Admin,
    SuperUser: p.SuperUser,
    User: p.User
  }));
};

// ==========================================
// 2. Leave Requests Management
// ==========================================

export const createLeaveRequest = async (requestData, approvers, attachments) => {
  // Always query the next global LEV ID from the database to avoid duplicate key conflicts
  let targetId = requestData.id;
  try {
    const { data: generatedId, error: rpcErr } = await supabase.rpc('get_next_leave_request_id');
    if (!rpcErr && generatedId) {
      targetId = generatedId;
    }
  } catch (e) {
    console.warn("Could not fetch generated ID via RPC, using targetId:", targetId, e);
  }

  // 1. Insert Request
  const { data: reqData, error: reqError } = await supabase
    .from('leave_requests')
    .insert([{
      id: targetId,
      user_id: requestData.user_id,
      leave_type: requestData.leave_type,
      description: requestData.description,
      date_start: requestData.date_start,
      date_end: requestData.date_end,
      leave_duration: requestData.leave_duration,
      leave_period: requestData.leave_period || 'Full',
      total_steps: requestData.total_steps,
      current_step: 1,
      status: 'Pending'
    }])
    .select()
    .single();

  if (reqError) throw reqError;

  // 2. Insert Approvers
  if (approvers && approvers.length > 0) {
    const approversToInsert = approvers.map((a, idx) => ({
      id: `${targetId}-STEP${a.step_number || (idx + 1)}`,
      request_id: targetId,
      step_number: a.step_number || (idx + 1),
      approver_id: a.approver_id,
      status: 'Pending'
    }));
    const { error: appError } = await supabase.from('approval_steps').insert(approversToInsert);
    if (appError) throw appError;
  }

  // 3. Insert Attachments
  if (attachments && attachments.length > 0) {
    const attToInsert = [];
    for (let i = 0; i < attachments.length; i++) {
      const att = attachments[i];
      let finalFileUrl = att.file_url;
      const attId = `${targetId}-ATT-${i + 1}`;
      
      // Upload to Supabase Storage if there's a raw file
      if (att.raw_file) {
        const fileExt = att.raw_file.name.split('.').pop() || 'png';
        const filePath = `${targetId}/${attId}.${fileExt}`;
        
        // We assume 'attachments' bucket exists and is public
        const { error: uploadError } = await supabase.storage
          .from('attachments')
          .upload(filePath, att.raw_file, {
            cacheControl: '3600',
            upsert: true
          });
          
        if (!uploadError) {
          const { data } = supabase.storage.from('attachments').getPublicUrl(filePath);
          finalFileUrl = data.publicUrl;
        } else {
          console.error("Upload file error:", uploadError);
        }
      }

      attToInsert.push({
        id: attId,
        request_id: targetId,
        file_url: finalFileUrl,
        file_name: att.file_name,
        uploaded_by: requestData.user_id
      });
    }

    const { error: attError } = await supabase.from('attachments').insert(attToInsert);
    if (attError) throw attError;
  }

  // Refetch the completely formed request to return
  const { data: newReq, error: fetchError } = await supabase
    .from('leave_requests')
    .select(`*, approvers:approval_steps(*), attachments:attachments(*)`)
    .eq('id', targetId)
    .single();

  if (fetchError) throw fetchError;
  return newReq;
};

export const updateLeaveRequest = async (updatedReqData) => {
  const { id, description, date_start, date_end, leave_duration, leave_type, attachments, user_id } = updatedReqData;
  const { error } = await supabase
    .from('leave_requests')
    .update({ description, date_start, date_end, leave_duration, leave_type })
    .eq('id', id);
    
  if (error) throw error;

  // จัดการอัปโหลดไฟล์แนบใหม่ (กรณีแก้ไขใบลาแล้วแนบไฟล์เพิ่ม)
  if (attachments && Array.isArray(attachments)) {
    for (let i = 0; i < attachments.length; i++) {
      const att = attachments[i];
      if (att.raw_file) {
        const fileExt = att.raw_file.name.split('.').pop() || 'jpg';
        const attId = `${id}-ATT-${Date.now()}`;
        const filePath = `${id}/${attId}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from('attachments')
          .upload(filePath, att.raw_file, {
            cacheControl: '3600',
            upsert: true
          });
          
        let finalFileUrl = att.file_url;
        if (!uploadError) {
          const { data } = supabase.storage.from('attachments').getPublicUrl(filePath);
          finalFileUrl = data.publicUrl;
        }

        await supabase.from('attachments').insert([{
          id: attId,
          request_id: id,
          file_url: finalFileUrl,
          file_name: att.file_name,
          uploaded_by: user_id || updatedReqData.user_id
        }]);
      }
    }
  }
};

export const deleteLeaveRequest = async (requestId) => {
  // Cascading deletes will handle approval_steps and attachments
  const { error } = await supabase.from('leave_requests').delete().eq('id', requestId);
  if (error) throw error;
};

// No direct-delete fallback: authorization, deletion and refunds belong to one transaction.
export const deleteReportRequests = async (requestIds) => {
  if (!Array.isArray(requestIds) || !requestIds.length ||
      requestIds.some(id => typeof id !== 'string' || !id.trim())) {
    throw new Error('กรุณาเลือกรายการที่ต้องการลบ');
  }
  const ids = [...new Set(requestIds)];
  const { data, error } = await supabase.rpc('lms_delete_report_requests', { p_request_ids: ids });
  if (error) {
    if (error.code === 'PGRST202') {
      throw new Error('ยังไม่ได้ติดตั้งฟังก์ชันลบรายงานในฐานข้อมูล กรุณาติดต่อผู้ดูแลระบบ');
    }
    throw error;
  }
  const returned = new Set(Array.isArray(data?.deleted_ids) ? data.deleted_ids : []);
  if (!Array.isArray(data?.deleted_ids) || returned.size !== ids.length ||
      ids.some(id => !returned.has(id)) || !Array.isArray(data?.policies) ||
      data.policies.some(policy => !policy || typeof policy.id !== 'string')) {
    throw new Error('ไม่สามารถยืนยันผลการลบได้ กรุณาโหลดข้อมูลใหม่ก่อนดำเนินการต่อ');
  }
  return data;
};

// ==========================================
// 3. Approval Workflow
// ==========================================

export const approveStep = async (requestId, stepNumber, comment, isFinalStep) => {
  // 1. Update the approval step
  const { error: stepError } = await supabase
    .from('approval_steps')
    .update({ status: 'Approved', comment, action_date: new Date().toISOString() })
    .eq('request_id', requestId)
    .eq('step_number', stepNumber);
    
  if (stepError) throw stepError;

  // 2. Update the main request
  const reqUpdate = {
    current_step: isFinalStep ? stepNumber : stepNumber + 1,
    status: isFinalStep ? 'Approved' : 'Pending'
  };
  
  const { error: reqError } = await supabase
    .from('leave_requests')
    .update(reqUpdate)
    .eq('id', requestId);
    
  if (reqError) throw reqError;
};

export const rejectStep = async (requestId, stepNumber, comment) => {
  const numStep = Number(stepNumber) || 1;

  // 1. พยายามเรียก RPC reject_leave_request (รันด้วย SECURITY DEFINER ข้ามข้อจำกัด RLS ของ PostgreSQL)
  try {
    const { error: rpcError } = await supabase.rpc('reject_leave_request', {
      p_request_id: requestId,
      p_step_number: numStep,
      p_comment: comment || ''
    });
    if (!rpcError) {
      return;
    }
  } catch (e) {
    console.warn("RPC reject_leave_request fallback to direct update:", e);
  }

  // 2. Fallback: Update the approval step(s)
  const { error: stepError } = await supabase
    .from('approval_steps')
    .update({ status: 'Rejected', comment, action_date: new Date().toISOString() })
    .eq('request_id', requestId)
    .gte('step_number', numStep);
    
  if (stepError) throw stepError;

  // 3. Update the main request
  const { error: reqError } = await supabase
    .from('leave_requests')
    .update({ status: 'Rejected', reject_reason: comment })
    .eq('id', requestId);
    
  if (reqError) throw reqError;
};

// ==========================================
// 4. User Policies (Quotas)
// ==========================================

const isMissingEffectiveDateColumnError = (err) => {
  const msg = String(err?.message || err?.details || '').toLowerCase();
  return msg.includes('effective_date') && (msg.includes('column') || msg.includes('schema cache'));
};

const normalizeEffectiveDateField = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

export const createUserPolicy = async (policyData) => {
  const currentYear = new Date().getFullYear();
  const effectiveDate = normalizeEffectiveDateField(policyData.effective_date);
  const payload = {
    user_id: policyData.user_id,
    leave_type: getPolicyLeaveType(policyData.leave_type),
    max_days: Number(policyData.max_days) || 0,
    used_days: Number(policyData.used_days) || 0,
    year: Number(policyData.year) || currentYear
  };
  if (effectiveDate !== null || Object.prototype.hasOwnProperty.call(policyData, 'effective_date')) {
    payload.effective_date = effectiveDate;
  }
  
  const { data, error } = await supabase
    .from('user_policies')
    .upsert([payload], { onConflict: 'user_id,leave_type,year' })
    .select()
    .single();
    
  if (error) {
    if (isMissingEffectiveDateColumnError(error)) {
      if (effectiveDate) {
        throw new Error('ยังไม่ได้เพิ่มคอลัมน์ effective_date ในตาราง user_policies กรุณารันไฟล์ SQL Migration (20261215_annual_leave_effective_date.sql) บน Supabase ก่อนบันทึกวันที่เริ่มมีสิทธิ์ลาพักร้อน');
      }
      const { effective_date: _ignored, ...fallbackPayload } = payload;
      const retry = await supabase
        .from('user_policies')
        .upsert([fallbackPayload], { onConflict: 'user_id,leave_type,year' })
        .select()
        .single();
      if (retry.error) throw retry.error;
      return retry.data;
    }
    throw error;
  }
  return data;
};

export const updateUserPolicy = async (id, policyData) => {
  const effectiveDate = normalizeEffectiveDateField(policyData.effective_date);
  const payload = {
    user_id: policyData.user_id,
    leave_type: getPolicyLeaveType(policyData.leave_type),
    max_days: Number(policyData.max_days) || 0,
    used_days: Number(policyData.used_days) || 0
  };
  if (policyData.year) {
    payload.year = Number(policyData.year);
  }
  if (effectiveDate !== null || Object.prototype.hasOwnProperty.call(policyData, 'effective_date')) {
    payload.effective_date = effectiveDate;
  }
  
  const { data, error } = await supabase
    .from('user_policies')
    .update(payload)
    .eq('id', id)
    .select()
    .single();
    
  if (error) {
    if (isMissingEffectiveDateColumnError(error)) {
      if (effectiveDate) {
        throw new Error('ยังไม่ได้เพิ่มคอลัมน์ effective_date ในตาราง user_policies กรุณารันไฟล์ SQL Migration (20261215_annual_leave_effective_date.sql) บน Supabase ก่อนบันทึกวันที่เริ่มมีสิทธิ์ลาพักร้อน');
      }
      const { effective_date: _ignored, ...fallbackPayload } = payload;
      const retry = await supabase
        .from('user_policies')
        .update(fallbackPayload)
        .eq('id', id)
        .select()
        .single();
      if (retry.error) throw retry.error;
      return retry.data;
    }
    throw error;
  }
  return data;
};

export const deleteUserPolicy = async (id) => {
  const { error } = await supabase
    .from('user_policies')
    .delete()
    .eq('id', id);
    
  if (error) throw error;
};

export const updateUserPolicyUsedDays = async (userId, leaveType, diffAmount, targetYear = null) => {
  const policyLeaveType = getPolicyLeaveType(leaveType);
  const resolvedYear = Number(targetYear) || new Date().getFullYear();
  // Fetch policy for target calendar year
  const { data: policy, error: fetchError } = await supabase
    .from('user_policies')
    .select('*')
    .eq('user_id', userId)
    .eq('leave_type', policyLeaveType)
    .eq('year', resolvedYear)
    .single();

  if (fetchError && fetchError.code !== 'PGRST116') {
     throw fetchError;
  }
  
  if (policy) {
    const newUsed = Math.max(0, Number(policy.used_days) + Number(diffAmount));
    const { error: updateError } = await supabase
      .from('user_policies')
      .update({ used_days: newUsed })
      .eq('id', policy.id);
      
    if (updateError) throw updateError;
  } else if (diffAmount > 0) {
    console.warn("No user policy found to update for:", userId, policyLeaveType);
  }
};

// ==========================================
// 5. Users
// ==========================================

export const updateUserProfile = async (userId, updateData) => {
  const { error } = await supabase
    .from('users')
    .update(updateData)
    .eq('id', userId);
    
  if (error) throw error;
};

export const adminCreateUser = async (userData) => {
  const { data, error } = await supabase.rpc('admin_create_user_account', {
    p_id: userData.id,
    p_fullname: userData.fullname,
    p_email: userData.email,
    p_password: userData.password || '',
    p_agency_id: userData.agency_id || null,
    p_department_id: userData.department_id || null,
    p_role: userData.role || 'Employee',
    p_employee_id: userData.employee_id || null,
    p_line_user_id: userData.line_user_id || null,
    p_avatar_url: userData.avatar_url || null
  });

  if (error) throw error;
  return data;
};

export const adminUpdateUser = async (userData) => {
  const { data, error } = await supabase.rpc('admin_update_user_account', {
    p_id: userData.id,
    p_fullname: userData.fullname,
    p_email: userData.email,
    p_password: userData.password || null,
    p_agency_id: userData.agency_id || null,
    p_department_id: userData.department_id || null,
    p_role: userData.role || null,
    p_employee_id: userData.employee_id || null,
    p_line_user_id: userData.line_user_id || null,
    p_avatar_url: userData.avatar_url || null
  });

  if (error) throw error;
  return data;
};

export const adminDeleteUser = async (userId) => {
  const { data, error } = await supabase.rpc('admin_delete_user_account', {
    p_user_id: userId
  });

  if (error) throw error;
  return data;
};

// ==========================================
// 6. Permissions
// ==========================================

export const updateRolePermissions = async (permissions) => {
  // Convert back to DB format
  const records = permissions.map(p => ({
    id: p.MenuItems,
    menu_name: p['เมนู'],
    "SuperAdmin": p.SuperAdmin,
    "Admin": p.Admin,
    "SuperUser": p.SuperUser,
    "User": p.User
  }));
  
  const { error } = await supabase.from('role_permissions').upsert(records);
  if (error) throw error;
};

// ==========================================
// 8. Admin Leave Modifications
// ==========================================
export const adminUpdateLeaveRequest = async (requestId, payload) => {
  const { error } = await supabase
    .from('leave_requests')
    .update(payload)
    .eq('id', requestId);
    
  if (error) throw error;
};

export const adminResetApprovalSteps = async (requestId) => {
  const { error } = await supabase
    .from('approval_steps')
    .update({ status: 'Pending', comment: '', action_date: null })
    .eq('request_id', requestId);
    
  if (error) throw error;
};

// ==========================================
// 9. Leave Types Management
// ==========================================
export const createLeaveType = async (payload) => {
  const { data, error } = await supabase
    .from('leave_types')
    .insert([payload])
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const updateLeaveType = async (id, payload) => {
  const { error } = await supabase
    .from('leave_types')
    .update(payload)
    .eq('id', id);
  if (error) throw error;
};

export const deleteLeaveType = async (id) => {
  const { error } = await supabase
    .from('leave_types')
    .delete()
    .eq('id', id);
  if (error) throw error;
};


// ==========================================
// 10. SuperAdmin Annual Reset & Storage Cleanup
// ==========================================
export const ANNUAL_RESET_CONFIRMATION_TEXT = 'Reset เลขที่คำขอทั้งหมดเป็น LEV-0001';
export const STORAGE_PURGE_CONFIRMATION_TEXT = 'ลบไฟล์แนบทั้งหมดใน Storage';
const ATTACHMENTS_BUCKET = 'attachments';

// No direct-delete fallback: authorization, deletion, and ID reset check belong to one atomic RPC transaction.
export const resetLeaveRequestsForNewYear = async (confirmationText) => {
  if (confirmationText !== ANNUAL_RESET_CONFIRMATION_TEXT) {
    throw new Error('คำยืนยันไม่ถูกต้อง กรุณาพิมพ์ข้อความยืนยันให้ตรงทุกตัวอักษร');
  }

  const { data, error } = await supabase.rpc('lms_reset_leave_requests_for_new_year', {
    p_confirmation: confirmationText
  });

  if (error) {
    if (error.code === 'PGRST202') {
      throw new Error('ยังไม่ได้ติดตั้งฟังก์ชันรีเซ็ตข้อมูลในฐานข้อมูล (lms_reset_leave_requests_for_new_year) กรุณารัน SQL Migration ก่อนใช้งาน');
    }
    throw error;
  }

  if (
    !data ||
    typeof data.deleted_requests !== 'number' ||
    typeof data.deleted_approval_steps !== 'number' ||
    typeof data.deleted_attachments !== 'number' ||
    data.next_request_id !== 'LEV-0001'
  ) {
    throw new Error('ไม่สามารถยืนยันผลการรีเซ็ตข้อมูลได้ กรุณาโหลดหน้าเว็บใหม่และตรวจสอบข้อมูลอีกครั้ง');
  }

  return data;
};

// Recursively list all file paths inside the 'attachments' bucket only (never touches 'avatars').
export const listAllAttachmentStorageFiles = async () => {
  const filePaths = [];
  const queue = [''];
  const pageSize = 100;

  while (queue.length > 0) {
    const prefix = queue.shift();
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.storage
        .from(ATTACHMENTS_BUCKET)
        .list(prefix, {
          limit: pageSize,
          offset,
          sortBy: { column: 'name', order: 'asc' }
        });

      if (error) throw error;
      const items = Array.isArray(data) ? data : [];

      for (const item of items) {
        if (!item?.name) continue;
        const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
        const isFolder = item.id === null || item.metadata === null;
        if (isFolder) {
          queue.push(fullPath);
        } else {
          filePaths.push(fullPath);
        }
      }

      if (items.length < pageSize) break;
    }
  }

  return filePaths;
};

export const extractAttachmentStoragePath = (fileUrl) => {
  if (typeof fileUrl !== 'string' || !fileUrl.trim()) return '';
  const cleanUrl = fileUrl.split('?')[0].trim();
  const marker = `/${ATTACHMENTS_BUCKET}/`;
  const idx = cleanUrl.indexOf(marker);
  if (idx === -1) return '';
  const rawPath = cleanUrl.slice(idx + marker.length).replace(/^\/+/, '');
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
};

export const listRetainedAttachmentStoragePaths = async () => {
  if (typeof supabase?.from !== 'function') return new Set();
  const rows = await fetchAllRows(() =>
    supabase.from('attachments').select('file_url').order('id', { ascending: true })
  );
  const retained = new Set();
  for (const row of rows) {
    const p = extractAttachmentStoragePath(row?.file_url);
    if (p) retained.add(p);
  }
  return retained;
};

export const getAttachmentStorageSummary = async () => {
  const [allPaths, retainedSet] = await Promise.all([
    listAllAttachmentStorageFiles(),
    listRetainedAttachmentStoragePaths()
  ]);
  const orphanPaths = allPaths.filter((p) => !retainedSet.has(p));
  const retainedCount = allPaths.length - orphanPaths.length;
  return {
    total_files: allPaths.length,
    retained_files: retainedCount,
    orphan_files: orphanPaths.length,
    orphan_paths: orphanPaths
  };
};

export const purgeAttachmentStorageBucket = async (confirmationText) => {
  if (confirmationText !== STORAGE_PURGE_CONFIRMATION_TEXT) {
    throw new Error('คำยืนยันไม่ถูกต้อง กรุณาพิมพ์ข้อความยืนยันให้ตรงทุกตัวอักษร');
  }

  const [allPaths, retainedSet] = await Promise.all([
    listAllAttachmentStorageFiles(),
    listRetainedAttachmentStoragePaths()
  ]);
  const targetPaths = allPaths.filter((p) => !retainedSet.has(p));
  const retainedCount = allPaths.length - targetPaths.length;

  if (targetPaths.length === 0) {
    return retainedCount > 0
      ? { deleted_files: 0, remaining_files: allPaths.length, retained_files: retainedCount }
      : { deleted_files: 0, remaining_files: 0 };
  }

  const batchSize = 100;
  let removedCount = 0;
  for (let i = 0; i < targetPaths.length; i += batchSize) {
    const batch = targetPaths.slice(i, i + batchSize);
    const { data, error } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .remove(batch);

    if (error) throw error;
    if (Array.isArray(data)) {
      removedCount += data.length;
    }
  }

  const remainingAll = await listAllAttachmentStorageFiles();
  const remainingOrphans = remainingAll.filter((p) => !retainedSet.has(p));
  if (remainingOrphans.length > 0 && removedCount === 0) {
    throw new Error('ไม่สามารถลบไฟล์ใน Storage Bucket ได้ (สิทธิ์ RLS ยังไม่อนุญาต) กรุณารัน SQL Migration เพิ่มสิทธิ์ลบสำหรับ SuperAdmin ก่อน');
  }

  const deletedCount = Math.max(0, targetPaths.length - remainingOrphans.length);
  return retainedCount > 0
    ? { deleted_files: deletedCount, remaining_files: remainingAll.length, retained_files: retainedCount }
    : { deleted_files: deletedCount, remaining_files: remainingAll.length };
};
