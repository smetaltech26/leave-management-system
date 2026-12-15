import React, { useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Plus, Edit2, Trash2, Shield, User, MapPin, X, Save, Users, UserCheck, Hourglass, Eye, Upload, ChevronLeft, ChevronRight, Loader2, Lock, CalendarCheck2, Sparkles, Info } from 'lucide-react';
import UserProfileModal from './UserProfileModal';
import { getLeaveTypeMeta } from '../ui/LeaveTypeBadge';
import { useModal } from '../../contexts/ModalContext';
import * as api from '../../services/supabaseApi';
import {
  getQuotaLeaveTypeOptions,
  getDefaultMaxDays,
  getPolicyLeaveType,
  isSickLeaveType,
  isAnnualLeaveType,
  formatDateDMY
} from '../../lib/leaveTypeUtils';
import {
  buildStandardQuotaDrafts,
  loadEditableQuotasForUser,
  syncUserQuotasWithApi,
  applySyncedQuotasToState,
  getNextAvailableQuotaDefault
} from '../../lib/userQuotaSync';

export default function UserManagement({ users, setUsers, pendingCount = 0, userPolicies = [], setUserPolicies, requests = [], agencies = [], departments = [], leaveTypes = [] }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 24;
  const { showConfirm, showAlert } = useModal();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const desktopPaginationRef = useRef(null);
  const mobilePaginationRef = useRef(null);
  const activePaginationRef = useRef(null);
  const clickYRef = useRef(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [viewingUser, setViewingUser] = useState(null);

  const currentYear = new Date().getFullYear();
  const quotaLeaveTypeOptions = useMemo(() => getQuotaLeaveTypeOptions(leaveTypes), [leaveTypes]);

  // ฟอร์มสำหรับพนักงานใหม่/แก้ไข
  const [formData, setFormData] = useState({
    id: '',
    fullname: '',
    email: '',
    password: '',
    agency: '',
    department: '',
    role: 'Employee',
    line_user_id: '',
    avatar_url: '',
    employee_id: '',
  });

  // โควต้าวันลาของพนักงานที่กำลังเพิ่มหรือแก้ไข
  const [quotaDrafts, setQuotaDrafts] = useState([]);
  const [newQuotaForm, setNewQuotaForm] = useState({
    leave_type: 'ลาป่วย',
    max_days: 30,
    used_days: 0,
    effective_date: ''
  });

  const sortedUsers = [...users].sort((a, b) => {
    if (!a.id) return 1;
    if (!b.id) return -1;
    const numA = parseInt(a.id.replace('USER-', '')) || 0;
    const numB = parseInt(b.id.replace('USER-', '')) || 0;
    if (numA !== numB) return numA - numB;
    return a.id.localeCompare(b.id);
  });

  const filteredUsers = sortedUsers.filter(u => 
    u.fullname.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentUsers = filteredUsers.slice(startIndex, startIndex + itemsPerPage);

  const handlePageChange = (newPage, type) => {
    const ref = type === 'mobile' ? mobilePaginationRef : desktopPaginationRef;
    if (ref.current) {
      clickYRef.current = ref.current.getBoundingClientRect().top;
      activePaginationRef.current = ref;
    }
    setCurrentPage(newPage);
  };

  useLayoutEffect(() => {
    if (clickYRef.current !== null && activePaginationRef.current?.current) {
      const newTop = activePaginationRef.current.current.getBoundingClientRect().top;
      const diff = newTop - clickYRef.current;
      window.scrollBy(0, diff);
      clickYRef.current = null;
    }
  }, [currentPage, currentUsers]);

  const handleOpenModal = (user = null) => {
    if (user) {
      setEditingUser(user);
      setFormData({
        id: user.id,
        fullname: user.fullname,
        email: user.email,
        password: '',
        agency: user.agency_id || '',
        department: user.department_id || '',
        role: user.role,
        line_user_id: user.line_user_id || '',
        avatar_url: user.avatar_url || '',
        employee_id: user.employee_id || '',
      });
      const existingQuotas = loadEditableQuotasForUser(userPolicies, user.id, currentYear);
      setQuotaDrafts(existingQuotas);
      setNewQuotaForm(getNextAvailableQuotaDefault(leaveTypes, existingQuotas));
    } else {
      setEditingUser(null);
      // หาเลข UID ที่มีค่าสูงสุดในระบบ แล้วบวก 1 เพื่อไม่ให้ซ้ำกับคนที่ถูกลบไปแล้ว
      const maxUserNum = users.reduce((max, u) => {
        const match = (u.id || '').match(/USER-(\d+)/i);
        const num = match ? parseInt(match[1], 10) : 0;
        return num > max ? num : max;
      }, 0);
      const nextId = `USER-${String(maxUserNum + 1).padStart(3, '0')}`;

      setFormData({
        id: nextId,
        fullname: '',
        email: '',
        password: '',
        agency: '',
        department: '',
        role: 'Employee',
        line_user_id: '',
        avatar_url: '',
        employee_id: '',
      });
      const defaultQuotas = buildStandardQuotaDrafts(leaveTypes, currentYear);
      setQuotaDrafts(defaultQuotas);
      setNewQuotaForm(getNextAvailableQuotaDefault(leaveTypes, defaultQuotas));
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setEditingUser(null);
  };

  // ปิด Modal ด้วยปุ่ม Escape เมื่อไม่ได้กำลังบันทึก
  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        setIsModalOpen(false);
        setEditingUser(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, isSubmitting]);

  const handleNewQuotaTypeChange = (selectedType) => {
    const policyType = getPolicyLeaveType(selectedType);
    const existing = quotaDrafts.find(q => getPolicyLeaveType(q.leave_type) === policyType);
    if (existing) {
      setNewQuotaForm({
        leave_type: policyType,
        max_days: existing.max_days,
        used_days: existing.used_days,
        effective_date: isAnnualLeaveType(policyType) ? (existing.effective_date || '') : ''
      });
    } else {
      setNewQuotaForm({
        leave_type: policyType,
        max_days: getDefaultMaxDays(policyType),
        used_days: 0,
        effective_date: ''
      });
    }
  };

  const handleAddOrUpdateQuotaDraft = () => {
    const policyType = getPolicyLeaveType(newQuotaForm.leave_type);
    if (!policyType) return;
    const maxDays = newQuotaForm.max_days === '' ? 0 : Number(newQuotaForm.max_days);
    const usedDays = newQuotaForm.used_days === '' ? 0 : Number(newQuotaForm.used_days);
    if (!Number.isFinite(maxDays) || maxDays < 0 || maxDays > 365) return;
    if (!Number.isFinite(usedDays) || usedDays < 0 || usedDays > 365) return;
    const effectiveDate = isAnnualLeaveType(policyType) ? (newQuotaForm.effective_date || '') : '';

    let nextDrafts;
    const idx = quotaDrafts.findIndex(q => getPolicyLeaveType(q.leave_type) === policyType);
    if (idx !== -1) {
      nextDrafts = [...quotaDrafts];
      nextDrafts[idx] = { ...nextDrafts[idx], max_days: maxDays, used_days: usedDays, effective_date: effectiveDate };
    } else {
      nextDrafts = [
        ...quotaDrafts,
        { id: null, leave_type: policyType, max_days: maxDays, used_days: usedDays, year: currentYear, effective_date: effectiveDate }
      ];
    }
    setQuotaDrafts(nextDrafts);
    setNewQuotaForm(getNextAvailableQuotaDefault(leaveTypes, nextDrafts));
  };

  const handleUpdateQuotaDraftField = (leaveType, field, rawValue) => {
    const parsed = field === 'effective_date' ? rawValue : (rawValue === '' ? '' : Number(rawValue));
    setQuotaDrafts(prev =>
      prev.map(item =>
        item.leave_type === leaveType
          ? { ...item, [field]: parsed }
          : item
      )
    );
  };

  const handleRemoveQuotaDraft = (leaveType) => {
    const nextDrafts = quotaDrafts.filter(item => item.leave_type !== leaveType);
    setQuotaDrafts(nextDrafts);
    setNewQuotaForm(getNextAvailableQuotaDefault(leaveTypes, nextDrafts));
  };

  const handleFillStandardQuotas = () => {
    const standards = buildStandardQuotaDrafts(leaveTypes, currentYear);
    const existingTypes = new Set(quotaDrafts.map(q => getPolicyLeaveType(q.leave_type)));
    const additions = standards.filter(s => !existingTypes.has(s.leave_type));
    if (additions.length === 0) return;
    const nextDrafts = [...quotaDrafts, ...additions];
    setQuotaDrafts(nextDrafts);
    setNewQuotaForm(getNextAvailableQuotaDefault(leaveTypes, nextDrafts));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_DIM = 256;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_DIM) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            }
          } else {
            if (height > MAX_DIM) {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          setFormData(prev => ({ ...prev, avatar_url: compressedDataUrl }));
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    // ตรวจสอบความยาวรหัสผ่านอย่างน้อย 6 หลัก
    if (!editingUser) {
      if (!formData.password || formData.password.trim().length < 6) {
        await showAlert("พนักงานใหม่ต้องกำหนดรหัสผ่านอย่างน้อย 6 หลักค่ะ", { type: 'error', title: 'แจ้งเตือน' });
        return;
      }
    } else if (formData.password && formData.password.trim().length > 0 && formData.password.trim().length < 6) {
      await showAlert("หากต้องการเปลี่ยนรหัสผ่าน กรุณากำหนดรหัสผ่านอย่างน้อย 6 หลักค่ะ", { type: 'error', title: 'แจ้งเตือน' });
      return;
    }

    setIsSubmitting(true);

    // ตรวจสอบความถูกต้องของตัวเลขโควต้าวันลาก่อนบันทึก
    for (const q of quotaDrafts) {
      const maxVal = q.max_days === '' ? NaN : Number(q.max_days);
      const usedVal = q.used_days === '' ? 0 : Number(q.used_days);
      if (!Number.isFinite(maxVal) || maxVal < 0 || maxVal > 365) {
        await showAlert(`กรุณาระบุสิทธิ์ทั้งหมดของ "${q.leave_type}" ให้ถูกต้อง (0 - 365 วัน)`, { type: 'error', title: 'ข้อมูลโควต้าไม่ถูกต้อง' });
        setIsSubmitting(false);
        return;
      }
      if (!Number.isFinite(usedVal) || usedVal < 0 || usedVal > 365) {
        await showAlert(`กรุณาระบุวันลาที่ใช้ไปแล้วของ "${q.leave_type}" ให้ถูกต้อง (0 - 365 วัน)`, { type: 'error', title: 'ข้อมูลโควต้าไม่ถูกต้อง' });
        setIsSubmitting(false);
        return;
      }
    }

    try {
      if (editingUser) {
        // อัปเดตพนักงานเดิม
        const payload = {
          id: editingUser.id,
          fullname: formData.fullname,
          email: formData.email,
          password: formData.password && formData.password.trim() ? formData.password.trim() : null,
          agency_id: formData.agency || null,
          department_id: formData.department || null,
          role: formData.role,
          employee_id: formData.employee_id || null,
          line_user_id: formData.line_user_id || null,
          avatar_url: formData.avatar_url || null
        };

        const updated = await api.adminUpdateUser(payload);
        setUsers(prev => prev.map(u => u.id === editingUser.id ? { ...u, ...updated } : u));

        let quotaError = null;
        try {
          const syncResult = await syncUserQuotasWithApi({
            api,
            userId: editingUser.id,
            drafts: quotaDrafts,
            originalPolicies: userPolicies,
            year: currentYear
          });
          if (typeof setUserPolicies === 'function') {
            setUserPolicies(prev => applySyncedQuotasToState(prev, syncResult));
          }
        } catch (qErr) {
          console.error("Sync User Quotas Error:", qErr);
          quotaError = qErr;
        }

        setIsModalOpen(false);
        setEditingUser(null);

        if (quotaError) {
          await showAlert(
            `บันทึกข้อมูลพนักงานเรียบร้อยแล้ว แต่ไม่สามารถอัปเดตโควต้าวันลาบางรายการได้: ${quotaError.message || quotaError}`,
            { type: 'error', title: 'บันทึกโควต้าไม่ครบถ้วน' }
          );
        } else {
          await showAlert("บันทึกการแก้ไขข้อมูลพนักงานและโควต้าวันลาเรียบร้อยแล้วค่ะ ✨", { type: 'success', title: 'สำเร็จ' });
        }
      } else {
        // เพิ่มพนักงานใหม่
        const payload = {
          id: formData.id,
          fullname: formData.fullname,
          email: formData.email,
          password: formData.password.trim(),
          agency_id: formData.agency || null,
          department_id: formData.department || null,
          role: formData.role,
          employee_id: formData.employee_id || null,
          line_user_id: formData.line_user_id || null,
          avatar_url: formData.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(formData.fullname)}&background=random`
        };

        const created = await api.adminCreateUser(payload);
        setUsers(prev => [...prev, created]);
        const targetUserId = created?.id || formData.id;

        let quotaError = null;
        try {
          const syncResult = await syncUserQuotasWithApi({
            api,
            userId: targetUserId,
            drafts: quotaDrafts,
            originalPolicies: [],
            year: currentYear
          });
          if (typeof setUserPolicies === 'function') {
            setUserPolicies(prev => applySyncedQuotasToState(prev, syncResult));
          }
        } catch (qErr) {
          console.error("Create User Quotas Error:", qErr);
          quotaError = qErr;
        }

        setIsModalOpen(false);
        setEditingUser(null);

        if (quotaError) {
          await showAlert(
            `เพิ่มพนักงานใหม่รหัส ${targetUserId} เรียบร้อยแล้ว แต่ไม่สามารถบันทึกโควต้าวันลาบางรายการได้: ${quotaError.message || quotaError}`,
            { type: 'error', title: 'บันทึกโควต้าไม่ครบถ้วน' }
          );
        } else {
          await showAlert(`เพิ่มพนักงานใหม่รหัส ${targetUserId} พร้อมกำหนดโควต้าวันลาเรียบร้อยแล้วค่ะ 🎉`, { type: 'success', title: 'เพิ่มพนักงานสำเร็จ' });
        }
      }
    } catch (err) {
      console.error("Save User Error:", err);
      await showAlert("ไม่สามารถบันทึกข้อมูลพนักงานได้: " + (err.message || err.toString()), { type: 'error', title: 'เกิดข้อผิดพลาด' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isProtectedUser = (id) => id === 'USER-002' || id === 'USER-004';

  const handleDeleteUser = async (id) => {
    if (isSubmitting) return;
    if (isProtectedUser(id)) {
      await showAlert(`บัญชีผู้ดูแลระบบหลัก (${id}) เป็นบัญชีสำคัญของระบบ ไม่สามารถลบได้ค่ะ`, { type: 'error', title: 'ไม่อนุญาต' });
      return;
    }
    if (await showConfirm('คุณต้องการลบพนักงานรหัสนี้ใช่หรือไม่? บัญชีและข้อมูลทั้งหมดจะถูกลบออกจากระบบ')) {
      setIsSubmitting(true);
      try {
        await api.adminDeleteUser(id);
        setUsers(prev => prev.filter(u => u.id !== id));
        if (typeof setUserPolicies === 'function') {
          setUserPolicies(prev => prev.filter(p => p.user_id !== id));
        }
        await showAlert("ลบพนักงานออกจากระบบเรียบร้อยแล้วค่ะ ✨", { type: 'success', title: 'ลบสำเร็จ' });
      } catch (err) {
        console.error("Delete User Error:", err);
        await showAlert("ไม่สามารถลบพนักงานได้: " + (err.message || err.toString()), { type: 'error', title: 'เกิดข้อผิดพลาด' });
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const totalUsers = users.length;
  const normalUsers = users.filter(u => u.role === 'Employee' || u.role === 'User').length;
  const highLevelUsers = totalUsers - normalUsers;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-blue-500 dark:bg-slate-800/80 dark:border dark:border-blue-500/30 rounded-2xl p-3 sm:p-4 text-white dark:text-blue-400 shadow-lg shadow-blue-500/20 dark:shadow-none flex items-center justify-between">
          <div>
            <div className="text-[10px] sm:text-sm font-medium text-blue-100 dark:text-blue-300">ผู้ใช้งาน</div>
            <div className="text-2xl sm:text-3xl font-bold mt-0.5 sm:mt-1">{totalUsers}</div>
          </div>
          <div className="p-2 sm:p-3 bg-white/20 dark:bg-blue-500/20 rounded-xl">
            <User className="w-5 h-5 sm:w-6 sm:h-6 text-white dark:text-blue-400" />
          </div>
        </div>
        <div className="bg-emerald-500 dark:bg-slate-800/80 dark:border dark:border-emerald-500/30 rounded-2xl p-3 sm:p-4 text-white dark:text-emerald-400 shadow-lg shadow-emerald-500/20 dark:shadow-none flex items-center justify-between">
          <div>
            <div className="text-[10px] sm:text-sm font-medium text-emerald-100 dark:text-emerald-300">ผู้ใช้งาน(ทั่วไป)</div>
            <div className="text-2xl sm:text-3xl font-bold mt-0.5 sm:mt-1">{normalUsers}</div>
          </div>
          <div className="p-2 sm:p-3 bg-white/20 dark:bg-emerald-500/20 rounded-xl">
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-white dark:text-emerald-400" />
          </div>
        </div>
        <div className="bg-amber-500 dark:bg-slate-800/80 dark:border dark:border-amber-500/30 rounded-2xl p-3 sm:p-4 text-white dark:text-amber-400 shadow-lg shadow-amber-500/20 dark:shadow-none flex items-center justify-between">
          <div>
            <div className="text-[10px] sm:text-sm font-medium text-amber-100 dark:text-amber-300">ผู้ใช้งาน(ระดับสูง)</div>
            <div className="text-2xl sm:text-3xl font-bold mt-0.5 sm:mt-1">{highLevelUsers}</div>
          </div>
          <div className="p-2 sm:p-3 bg-white/20 dark:bg-amber-500/20 rounded-xl">
            <UserCheck className="w-5 h-5 sm:w-6 sm:h-6 text-white dark:text-amber-400" />
          </div>
        </div>
        <div className="bg-rose-500 dark:bg-slate-800/80 dark:border dark:border-rose-500/30 rounded-2xl p-3 sm:p-4 text-white dark:text-rose-400 shadow-lg shadow-rose-500/20 dark:shadow-none flex items-center justify-between">
          <div>
            <div className="text-[10px] sm:text-sm font-medium text-rose-100 dark:text-rose-300">รออนุมัติ</div>
            <div className="text-2xl sm:text-3xl font-bold mt-0.5 sm:mt-1">{pendingCount}</div>
          </div>
          <div className="p-2 sm:p-3 bg-white/20 dark:bg-rose-500/20 rounded-xl">
            <Hourglass className="w-5 h-5 sm:w-6 sm:h-6 text-white dark:text-rose-400" />
          </div>
        </div>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-main)] flex items-center gap-2">
            <Shield className="w-6 h-6 text-blue-500" />
            ข้อมูลพนักงาน
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">เพิ่ม แก้ไข และกำหนดสิทธิ์พนักงานทั้งหมด</p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="bg-blue-600 hover:bg-blue-700 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 dark:text-blue-300 dark:border dark:border-blue-500/40 text-white px-4 py-2.5 rounded-2xl flex items-center gap-2 font-bold shadow-sm active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" />
          เพิ่มพนักงานใหม่
        </button>
      </div>

      {/* ค้นหา */}
      <div className="relative max-w-md">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search className="h-5 w-5 text-slate-400" />
        </div>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
          placeholder="ค้นหาชื่อ, รหัส, อีเมล..."
          className="block w-full pl-10 pr-3 py-2.5 border border-slate-200 dark:border-[var(--card-border)] rounded-xl bg-white dark:bg-[var(--card-bg)] text-sm text-[var(--text-main)] focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* ตารางข้อมูล (Desktop) */}
      <div className="hidden md:block bg-white dark:bg-[var(--card-bg)] rounded-2xl shadow-sm border border-slate-200 dark:border-[var(--card-border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase tracking-wider text-[var(--text-muted)] border-b border-slate-200 dark:border-[var(--card-border)]">
                <th className="p-4 font-bold">UID</th>
                <th className="py-4 pr-4 pl-[84px] font-bold">พนักงาน</th>
                <th className="p-4 font-bold text-center">รหัสพนักงาน</th>
                <th className="p-4 font-bold">สิทธิ์ (Role)</th>
                <th className="p-4 font-bold">หน่วยงาน / ฝ่าย</th>
                <th className="p-4 font-bold text-center">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--card-border)] text-sm">
              {currentUsers.map(user => (
                <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20 transition-colors">
                  <td className="p-4 text-[var(--text-muted)] font-medium text-xs">{user.id}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <img src={user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullname)}&background=random`} alt="Avatar" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                      <div>
                        <div className="font-bold text-[var(--text-main)] text-sm">{user.fullname}</div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate max-w-[200px]">{user.email || '-'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    {user.employee_id ? (
                      <span className="text-[var(--text-main)] font-bold text-sm">{user.employee_id}</span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border inline-block ${
                      user.role === 'SuperAdmin' ? 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300' :
                      user.role === 'Admin' ? 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300' :
                      user.role === 'SuperUser' ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300' :
                      user.role === 'Manager' ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300' :
                      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700 dark:text-slate-300'
                    }`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="p-4 text-[var(--text-muted)]">
                    {agencies?.find(a => a.id === user.agency_id)?.name || user.agency_id || '-'} / {departments?.find(d => d.id === user.department_id)?.name || user.department_id || '-'}
                  </td>
                  <td className="p-4">
                    <div className="flex justify-center gap-1.5">
                      <button onClick={() => setViewingUser(user)} title="ดูข้อมูล" className="p-2 text-blue-600 bg-blue-100 dark:bg-blue-500/20 hover:bg-blue-200 dark:hover:bg-blue-500/40 rounded-lg transition-colors">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleOpenModal(user)} title="แก้ไขข้อมูล" className="p-2 text-amber-600 bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/40 rounded-lg transition-colors">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {isProtectedUser(user.id) ? (
                        <button disabled title="บัญชีผู้ดูแลระบบหลัก (ไม่สามารถลบได้)" className="p-2 text-slate-400 bg-slate-100 dark:bg-slate-800 dark:text-slate-500 rounded-lg cursor-not-allowed transition-colors">
                          <Lock className="w-4 h-4" />
                        </button>
                      ) : (
                        <button onClick={() => handleDeleteUser(user.id)} title="ลบพนักงาน" className="p-2 text-rose-600 bg-rose-100 dark:bg-rose-500/20 hover:bg-rose-200 dark:hover:bg-rose-500/40 rounded-lg transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {currentUsers.length > 0 && currentUsers.length < itemsPerPage && (
                Array.from({ length: itemsPerPage - currentUsers.length }).map((_, idx) => (
                  <tr key={`empty-${idx}`} className="opacity-0 pointer-events-none border-b-0">
                    <td className="p-4"><div className="h-14"></div></td>
                    <td className="p-4"></td>
                    <td className="p-4"></td>
                    <td className="p-4"></td>
                    <td className="p-4"></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {currentUsers.length === 0 && (
            <div className="p-8 text-center text-[var(--text-muted)]">ไม่พบข้อมูลพนักงาน</div>
          )}
        </div>
        
        {filteredUsers.length > 0 && (
          <div ref={desktopPaginationRef} className="hidden md:flex p-4 border-t border-slate-200 dark:border-[var(--card-border)] bg-slate-50/50 dark:bg-[var(--card-bg)] flex-col items-center justify-center gap-4">
            <span className="text-sm text-[var(--text-muted)] text-center">
              แสดง {startIndex + 1} ถึง {Math.min(startIndex + itemsPerPage, filteredUsers.length)} จากทั้งหมด {filteredUsers.length} รายการ
            </span>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => handlePageChange(Math.max(1, currentPage - 1), 'desktop')}
                disabled={currentPage === 1}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-lg text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-[var(--text-main)]"
              >
                ย้อนกลับ
              </button>
              <span className="text-sm font-bold px-3 text-[var(--text-main)]">หน้า {currentPage} / {totalPages}</span>
              <button 
                onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1), 'desktop')}
                disabled={currentPage === totalPages}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-lg text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-[var(--text-main)]"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile View (Cards) */}
      <div className="md:hidden space-y-4">
        {currentUsers.map(user => (
          <div key={user.id} className="bg-white dark:bg-[var(--card-bg)] rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-[var(--card-border)] flex flex-col relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-slate-50 dark:bg-slate-800/80 px-3 py-1 text-[10px] font-bold text-[var(--text-muted)] rounded-bl-xl border-b border-l border-slate-200 dark:border-[var(--card-border)]">
              {user.id}
            </div>
            
            <div className="flex items-center gap-4 mb-4 mt-2">
              <img src={user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullname)}&background=random`} alt="Avatar" className="w-14 h-14 rounded-xl object-cover shrink-0 border-2 border-slate-100 dark:border-slate-800 shadow-sm" />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[var(--text-main)] text-sm truncate">{user.fullname}</div>
                <div className="flex items-center gap-1 mt-1 text-[var(--text-muted)] text-xs">
                  รหัสพนักงาน: <span className="font-bold text-[var(--text-main)]">{user.employee_id || '-'}</span>
                </div>
                <div className="mt-1">
                  <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border inline-block ${
                        user.role === 'SuperAdmin' ? 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300' :
                        user.role === 'Admin' ? 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300' :
                        user.role === 'SuperUser' ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300' :
                        user.role === 'Manager' ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300' :
                        'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700 dark:text-slate-300'
                      }`}>
                        {user.role}
                  </span>
                </div>
              </div>
            </div>
            
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 mb-4 space-y-2 text-xs">
              <div className="flex justify-between items-center text-[var(--text-muted)]">
                <span>อีเมล:</span>
                <span className="font-medium text-[var(--text-main)] truncate max-w-[60%]">{user.email || '-'}</span>
              </div>
              <div className="flex justify-between items-center text-[var(--text-muted)]">
                <span>หน่วยงาน/ฝ่าย:</span>
                <span className="font-medium text-[var(--text-main)] text-right truncate max-w-[60%]">
                  {agencies?.find(a => a.id === user.agency_id)?.name || user.agency_id || '-'} / {departments?.find(d => d.id === user.department_id)?.name || user.department_id || '-'}
                </span>
              </div>
            </div>

            <div className="flex justify-center gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button onClick={() => setViewingUser(user)} className="flex-1 flex items-center justify-center gap-1.5 p-2.5 text-blue-600 bg-blue-100 dark:bg-blue-500/20 hover:bg-blue-200 dark:hover:bg-blue-500/40 rounded-xl transition-colors font-semibold text-xs">
                <Eye className="w-4 h-4" /> ดู
              </button>
              <button onClick={() => handleOpenModal(user)} className="flex-1 flex items-center justify-center gap-1.5 p-2.5 text-amber-600 bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/40 rounded-xl transition-colors font-semibold text-xs">
                <Edit2 className="w-4 h-4" /> แก้ไข
              </button>
              {isProtectedUser(user.id) ? (
                <div title="บัญชีผู้ดูแลระบบหลัก (ไม่สามารถลบได้)" className="flex-1 flex items-center justify-center gap-1.5 p-2.5 text-slate-400 bg-slate-100 dark:bg-slate-800 dark:text-slate-500 rounded-xl font-semibold text-xs cursor-not-allowed">
                  <Lock className="w-4 h-4" /> ล็อค
                </div>
              ) : (
                <button onClick={() => handleDeleteUser(user.id)} className="flex-1 flex items-center justify-center gap-1.5 p-2.5 text-rose-600 bg-rose-100 dark:bg-rose-500/20 hover:bg-rose-200 dark:hover:bg-rose-500/40 rounded-xl transition-colors font-semibold text-xs">
                  <Trash2 className="w-4 h-4" /> ลบ
                </button>
              )}
            </div>
          </div>
        ))}

        {currentUsers.length === 0 && (
          <div className="p-8 text-center text-[var(--text-muted)] bg-white dark:bg-[var(--card-bg)] rounded-2xl shadow-sm border border-slate-200 dark:border-[var(--card-border)]">ไม่พบข้อมูลพนักงาน</div>
        )}
        
        {/* Pagination (Mobile) */}
        {filteredUsers.length > 0 && (
          <div ref={mobilePaginationRef} className="pt-4 pb-2 flex flex-col items-center justify-center gap-3">
             <span className="text-xs text-[var(--text-muted)]">
              แสดง {startIndex + 1}-{Math.min(startIndex + itemsPerPage, filteredUsers.length)} จาก {filteredUsers.length}
            </span>
            <div className="flex items-center justify-between w-full">
              <button 
                onClick={() => handlePageChange(Math.max(1, currentPage - 1), 'mobile')}
                disabled={currentPage === 1}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] rounded-xl text-sm font-medium disabled:opacity-50 text-[var(--text-main)] shadow-sm"
              >
                ย้อนกลับ
              </button>
              <span className="text-sm font-bold text-[var(--text-main)]">{currentPage} / {totalPages}</span>
              <button 
                onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1), 'mobile')}
                disabled={currentPage === totalPages}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] rounded-xl text-sm font-medium disabled:opacity-50 text-[var(--text-main)] shadow-sm"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal เพิ่ม/แก้ไขพนักงาน + กำหนดโควต้าวันลา (iOS Safari Ready + Portal) */}
      {isModalOpen && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-start md:items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-modal-title"
          onClick={handleCloseModal}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-w-2xl max-h-[calc(100svh-1.5rem)] md:max-h-[88dvh] min-h-0 rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Fixed Header */}
            <div className="px-5 py-4 sm:px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/90 dark:bg-slate-800/50 shrink-0">
              <div className="min-w-0 pr-3">
                <h3 id="user-modal-title" className="font-bold text-lg text-[var(--text-main)] truncate">
                  {editingUser ? 'แก้ไขข้อมูลพนักงาน' : 'เพิ่มพนักงานใหม่'}
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  จัดการข้อมูลส่วนตัว บัญชีเข้าใช้งาน และโควต้าวันลาประจำปี {currentYear} จบในหน้าเดียว
                </p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                disabled={isSubmitting}
                onClick={handleCloseModal}
                className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-full transition-colors disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-4 sm:p-6">
              <form id="user-management-form" onSubmit={handleSaveUser} className="space-y-6">
                {/* Section 1: ข้อมูลพนักงาน */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <h4 className="text-sm font-bold text-[var(--text-main)]">ข้อมูลพนักงานและบัญชีผู้ใช้</h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div>
                      <label htmlFor="emp-uid" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">UID (รหัสระบบ)</label>
                      <input
                        id="emp-uid"
                        type="text"
                        value={formData.id}
                        disabled
                        className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="emp-code" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">ID (รหัสพนักงาน) <span className="text-rose-500">*</span></label>
                      <input
                        id="emp-code"
                        type="text"
                        required
                        value={formData.employee_id}
                        onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                        placeholder="เช่น 150, 272"
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="emp-role" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">ระดับสิทธิ์ (Role) <span className="text-rose-500">*</span></label>
                      <select
                        id="emp-role"
                        value={formData.role}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      >
                        <option value="Employee">User (พนักงาน)</option>
                        <option value="SuperUser">SuperUser (หัวหน้า/รอง)</option>
                        <option value="Admin">Admin / Manager (บุคคล/ผู้จัดการ)</option>
                        <option value="SuperAdmin">SuperAdmin</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="emp-fullname" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">ชื่อ-นามสกุล <span className="text-rose-500">*</span></label>
                    <input
                      id="emp-fullname"
                      type="text"
                      required
                      value={formData.fullname}
                      onChange={(e) => setFormData({ ...formData, fullname: e.target.value })}
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      placeholder="เช่น สมชาย ใจดี"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">รูปโปรไฟล์ (Avatar)</label>
                    <div className="flex items-center gap-4">
                      <div className="shrink-0 w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center">
                        {formData.avatar_url ? (
                          <img src={formData.avatar_url} alt="ตัวอย่างรูปโปรไฟล์" className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-6 h-6 text-slate-400" aria-hidden="true" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <label className="cursor-pointer group flex flex-col items-center justify-center w-full px-4 py-3 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 border-dashed rounded-xl hover:border-blue-500 dark:hover:border-blue-500 transition-colors">
                          <div className="flex items-center gap-2 text-slate-500 group-hover:text-blue-500 transition-colors">
                            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="text-sm font-medium truncate">เลือกรูปภาพจากเครื่อง</span>
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleFileChange}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label htmlFor="emp-email" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">อีเมล / Username <span className="text-rose-500">*</span></label>
                      <input
                        id="emp-email"
                        type="text"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm placeholder:text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                        placeholder="email@smetaltech.co.th"
                      />
                    </div>
                    <div>
                      <label htmlFor="emp-password" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">
                        รหัสผ่าน (Password) {!editingUser && <span className="text-rose-500">*</span>}
                      </label>
                      <input
                        id="emp-password"
                        type="password"
                        required={!editingUser}
                        minLength={6}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm placeholder:text-[11px] sm:placeholder:text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                        placeholder={editingUser ? "เว้นว่างไว้หากไม่เปลี่ยนรหัส" : "กำหนดรหัสผ่านอย่างน้อย 6 หลัก"}
                        title="รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label htmlFor="emp-agency" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">ฝ่าย (Agency)</label>
                      <select
                        id="emp-agency"
                        value={formData.agency}
                        onChange={(e) => setFormData({ ...formData, agency: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      >
                        <option value="">-- เลือกฝ่าย --</option>
                        {agencies?.map(a => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="emp-department" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">แผนก (Department)</label>
                      <select
                        id="emp-department"
                        value={formData.department}
                        onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      >
                        <option value="">-- เลือกแผนก --</option>
                        {departments?.map(d => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="emp-line-id" className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">
                      LINE User ID (แจ้งเตือน 1:1) <span className="font-normal text-[10px] normal-case">(ทางเลือก)</span>
                    </label>
                    <input
                      id="emp-line-id"
                      type="text"
                      value={formData.line_user_id}
                      onChange={(e) => setFormData({ ...formData, line_user_id: e.target.value })}
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 text-blue-600 dark:text-blue-400 font-mono border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      placeholder="เช่น U1a2b3c4d5e6f..."
                    />
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">ใช้สำหรับส่งข้อความแจ้งเตือนสถานะการลาตรงเข้า LINE ส่วนตัว</p>
                  </div>
                </div>

                {/* Section 2: กำหนดโควต้าวันลา */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <CalendarCheck2 className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-[var(--text-main)]">กำหนดโควต้าวันลา (ปี {currentYear})</h4>
                          <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                            {quotaDrafts.length} ประเภท
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          เพิ่ม แก้ไข หรือลบสิทธิ์วันลาของพนักงานคนนี้ได้ทันทีในหน้านี้
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleFillStandardQuotas}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-bold rounded-xl bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors shrink-0 shadow-xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>เติมโควต้ามาตรฐาน</span>
                    </button>
                  </div>

                  {/* แถบเพิ่มโควต้าวันลาใหม่ (คล้ายหน้าเพิ่มโควต้า) */}
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-5">
                        <label htmlFor="add-quota-type" className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
                          ประเภทการลา
                        </label>
                        <select
                          id="add-quota-type"
                          value={newQuotaForm.leave_type}
                          onChange={(e) => handleNewQuotaTypeChange(e.target.value)}
                          className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        >
                          {quotaLeaveTypeOptions.map(opt => (
                            <option key={opt.id} value={opt.name}>{opt.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:col-span-5">
                        <div>
                          <label htmlFor="add-quota-max" className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
                            สิทธิ์ทั้งหมด (วัน)
                          </label>
                          <input
                            id="add-quota-max"
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            max="365"
                            value={newQuotaForm.max_days}
                            onChange={(e) => setNewQuotaForm(prev => ({ ...prev, max_days: e.target.value === '' ? '' : Number(e.target.value) }))}
                            className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="add-quota-used" className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
                            ใช้ไปแล้ว (วัน)
                          </label>
                          <input
                            id="add-quota-used"
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            max="365"
                            value={newQuotaForm.used_days}
                            onChange={(e) => setNewQuotaForm(prev => ({ ...prev, used_days: e.target.value === '' ? '' : Number(e.target.value) }))}
                            className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={handleAddOrUpdateQuotaDraft}
                          className="w-full min-h-[42px] px-3 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 dark:text-blue-300 dark:border dark:border-blue-500/40 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-95"
                        >
                          <Plus className="w-4 h-4" />
                          <span>เพิ่มสิทธิ์</span>
                        </button>
                      </div>
                    </div>

                    {isSickLeaveType(newQuotaForm.leave_type) && (
                      <div className="flex items-start gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-500/10 px-3 py-2 rounded-xl border border-rose-200/70 dark:border-rose-500/20">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>โควต้า "ลาป่วย" ใช้ร่วมกันทั้ง <strong>ลาป่วยมีใบรับรองแพทย์</strong> และ <strong>ลาป่วยไม่มีใบรับรองแพทย์</strong> (มาตรฐาน 30 วัน)</span>
                      </div>
                    )}

                    {isAnnualLeaveType(newQuotaForm.leave_type) && (
                      <div className="rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <div className="flex-1 min-w-0">
                          <label htmlFor="add-quota-effective-date" className="block text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            วันที่เริ่มมีสิทธิ์ลาพักร้อน <span className="font-normal opacity-80">(ไม่ระบุ = ใช้สิทธิ์ได้ทันที)</span>
                          </label>
                          <p className="text-[10px] text-amber-700/80 dark:text-amber-300/75 mt-0.5">
                            พนักงานจะลาพักร้อนได้เฉพาะวันที่ลาตั้งแต่วันที่กำหนดเป็นต้นไป
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            id="add-quota-effective-date"
                            type="date"
                            value={newQuotaForm.effective_date || ''}
                            onChange={(e) => setNewQuotaForm(prev => ({ ...prev, effective_date: e.target.value }))}
                            className="px-3 py-2 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-amber-300 dark:border-amber-500/40 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-amber-500 outline-none"
                          />
                          {newQuotaForm.effective_date && (
                            <button
                              type="button"
                              onClick={() => setNewQuotaForm(prev => ({ ...prev, effective_date: '' }))}
                              className="px-2.5 py-2 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 rounded-xl transition-colors"
                            >
                              ล้าง
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* รายการโควต้าที่กำหนดไว้ (แก้ไขตัวเลขได้ทันที) */}
                  {quotaDrafts.length > 0 ? (
                    <div className="space-y-2.5">
                      {quotaDrafts.map((item) => {
                        const meta = getLeaveTypeMeta(item.leave_type);
                        const Icon = meta.icon;
                        const maxNum = item.max_days === '' ? 0 : Number(item.max_days);
                        const usedNum = item.used_days === '' ? 0 : Number(item.used_days);
                        const remainNum = Math.max(0, Number((maxNum - usedNum).toFixed(2)));
                        const isSick = isSickLeaveType(item.leave_type);
                        const isAnnual = isAnnualLeaveType(item.leave_type);

                        return (
                          <div
                            key={item.leave_type}
                            className="bg-white dark:bg-slate-900 rounded-2xl p-3 sm:p-3.5 border border-slate-200/90 dark:border-slate-700/80 shadow-xs space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                              {/* ชื่อประเภทการลา + คงเหลือ */}
                              <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:flex-1 min-w-0">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                                    <Icon className={`w-4 h-4 ${meta.iconColor}`} aria-hidden="true" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-sm text-[var(--text-main)] truncate">{item.leave_type}</div>
                                    {isSick ? (
                                      <div className="text-[10px] text-rose-500 dark:text-rose-400 truncate">รวมมี/ไม่มีใบรับรองแพทย์</div>
                                    ) : isAnnual && item.effective_date ? (
                                      <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold truncate">
                                        เริ่มมีสิทธิ์ตั้งแต่ {formatDateDMY(item.effective_date)}
                                      </div>
                                    ) : (
                                      <div className="text-[10px] text-[var(--text-muted)]">ปี {item.year || currentYear}</div>
                                    )}
                                  </div>
                                </div>

                                {/* Badge คงเหลือ (มือถือแสดงตรงหัวแถว) */}
                                <span className={`sm:hidden px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                                  remainNum > 0
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                                    : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                                }`}>
                                  เหลือ {remainNum} วัน
                                </span>
                              </div>

                              {/* ช่องแก้ไขสิทธิ์ & ใช้ไปแล้ว + ปุ่มลบ */}
                              <div className="flex items-end sm:items-center gap-2 sm:gap-2.5 shrink-0">
                                <div className="flex-1 sm:w-24">
                                  <label className="block text-[10px] font-bold text-[var(--text-muted)] mb-1">สิทธิ์ (วัน)</label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min="0"
                                    max="365"
                                    aria-label={`สิทธิ์ทั้งหมดของ ${item.leave_type}`}
                                    value={item.max_days}
                                    onChange={(e) => handleUpdateQuotaDraftField(item.leave_type, 'max_days', e.target.value)}
                                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-center focus:ring-2 focus:ring-blue-500 outline-none"
                                  />
                                </div>

                                <div className="flex-1 sm:w-24">
                                  <label className="block text-[10px] font-bold text-[var(--text-muted)] mb-1">ใช้ไป (วัน)</label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min="0"
                                    max="365"
                                    aria-label={`ใช้ไปแล้วของ ${item.leave_type}`}
                                    value={item.used_days}
                                    onChange={(e) => handleUpdateQuotaDraftField(item.leave_type, 'used_days', e.target.value)}
                                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-center focus:ring-2 focus:ring-blue-500 outline-none"
                                  />
                                </div>

                                {/* Badge คงเหลือ (Desktop) */}
                                <div className="hidden sm:flex flex-col items-end min-w-[72px] pt-4">
                                  <span className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                                    remainNum > 0
                                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                                      : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                                  }`}>
                                    เหลือ {remainNum}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleRemoveQuotaDraft(item.leave_type)}
                                  aria-label={`ลบโควต้า ${item.leave_type}`}
                                  title={`ลบโควต้า ${item.leave_type}`}
                                  className="mt-4 sm:mt-4 p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center text-rose-600 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-xl transition-colors shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {/* ช่องกำหนดวันที่เริ่มมีสิทธิ์ลาพักร้อน */}
                            {isAnnual && (
                              <div className="pt-2.5 border-t border-amber-100 dark:border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50/60 dark:bg-amber-500/5 -mx-3 sm:-mx-3.5 -mb-3 sm:-mb-3.5 px-3 sm:px-3.5 py-2.5 rounded-b-2xl">
                                <div className="min-w-0">
                                  <label
                                    htmlFor={`quota-effective-${item.leave_type}`}
                                    className="block text-[11px] font-bold text-amber-800 dark:text-amber-300"
                                  >
                                    วันที่เริ่มมีสิทธิ์ลาพักร้อน
                                  </label>
                                  <p className="text-[10px] text-amber-700/80 dark:text-amber-300/75">
                                    {item.effective_date
                                      ? `ใช้สิทธิ์ลาพักร้อนได้ตั้งแต่วันที่ ${formatDateDMY(item.effective_date)} เป็นต้นไป`
                                      : 'เว้นว่างไว้หากต้องการให้ใช้สิทธิ์ได้ทันที'}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <input
                                    id={`quota-effective-${item.leave_type}`}
                                    type="date"
                                    aria-label="วันที่เริ่มมีสิทธิ์ลาพักร้อน"
                                    value={item.effective_date || ''}
                                    onChange={(e) => handleUpdateQuotaDraftField(item.leave_type, 'effective_date', e.target.value)}
                                    className="w-full sm:w-auto min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-amber-300 dark:border-amber-500/40 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-amber-500 outline-none"
                                  />
                                  {item.effective_date && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateQuotaDraftField(item.leave_type, 'effective_date', '')}
                                      className="px-2.5 py-1.5 min-h-[38px] text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-white/80 dark:bg-slate-900 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20 rounded-xl transition-colors shrink-0"
                                    >
                                      ล้างวันที่
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 p-5 text-center space-y-2">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">ยังไม่ได้กำหนดโควต้าวันลาสำหรับพนักงานคนนี้</p>
                      <p className="text-[11px] text-[var(--text-muted)]">เลือกประเภทการลาด้านบนแล้วกด "+ เพิ่มสิทธิ์" หรือกด "เติมโควต้ามาตรฐาน"</p>
                    </div>
                  )}
                </div>
              </form>
            </div>

            {/* Fixed Footer */}
            <div className="px-4 py-3.5 sm:px-6 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex gap-3 shrink-0">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCloseModal}
                className="flex-1 min-h-[44px] py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form="user-management-form"
                disabled={isSubmitting}
                className="flex-1 min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 dark:text-blue-300 dark:border dark:border-blue-500/40 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all disabled:opacity-50 text-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังบันทึก...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>บันทึกข้อมูล</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {viewingUser && (
        <UserProfileModal 
          user={viewingUser} 
          userPolicies={userPolicies} 
          requests={requests} 
          agencies={agencies}
          departments={departments}
          leaveTypes={leaveTypes}
          onClose={() => setViewingUser(null)} 
        />
      )}
    </div>
  );
}
