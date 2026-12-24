import React, { useState } from 'react';
import { ShieldCheck, Info, Save, Loader2, Eye, EyeOff } from 'lucide-react';
import * as api from '../../services/supabaseApi';
import { useModal } from '../../contexts/ModalContext';
import {
  DASHBOARD_SCORE_SALARY_PERM_ID,
  DASHBOARD_SCORE_BONUS_PERM_ID,
  toggleDashboardScoreVisibilityInPermissions
} from '../../lib/attendanceScoreUtils';

export default function PermissionsPage({ permissions, setPermissions }) {
  const roles = ["SuperAdmin", "Admin", "SuperUser", "User"];
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingQuickToggle, setIsSavingQuickToggle] = useState(false);
  const { showAlert } = useModal();

  const isAnyRoleEnabled = (permId) => {
    const perm = (permissions || []).find((p) => p.MenuItems === permId);
    if (!perm) return true;
    return roles.some((r) => perm[r] === true);
  };

  const salaryVisible = isAnyRoleEnabled(DASHBOARD_SCORE_SALARY_PERM_ID);
  const bonusVisible = isAnyRoleEnabled(DASHBOARD_SCORE_BONUS_PERM_ID);
  const bothHidden = !salaryVisible && !bonusVisible;

  const handleQuickDashboardToggle = async (targetPermIds, nextVisible) => {
    if (isSavingQuickToggle || isSaving) return;
    setIsSavingQuickToggle(true);
    try {
      const nextPermissions = toggleDashboardScoreVisibilityInPermissions(permissions, targetPermIds, nextVisible);
      await api.updateRolePermissions(nextPermissions);
      setPermissions(nextPermissions);
    } catch (err) {
      console.error('Error toggling dashboard score visibility:', err);
      await showAlert('ไม่สามารถอัปเดตการแสดงผล Dashboard ได้: ' + (err?.message || ''), { type: 'error', title: 'ผิดพลาด' });
    } finally {
      setIsSavingQuickToggle(false);
    }
  };

  const handleToggle = (menuItemCode, role) => {
    setPermissions(prev => prev.map(perm => {
      if (perm.MenuItems === menuItemCode) {
        return {
          ...perm,
          [role]: !perm[role]
        };
      }
      return perm;
    }));
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await api.updateRolePermissions(permissions);
      await showAlert('บันทึกสิทธิ์การใช้งานเรียบร้อยแล้ว', { type: 'success', title: 'สำเร็จ' });
    } catch (err) {
      console.error("Error saving permissions:", err);
      await showAlert('เกิดข้อผิดพลาดในการบันทึกสิทธิ์: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col space-y-2">
        <h2 className="text-2xl font-extrabold text-[var(--text-main)] flex items-center gap-3">
          <ShieldCheck className="w-8 h-8 text-blue-500" />
          สิทธิการใช้งาน (Permission Matrix)
        </h2>
        <p className="text-[var(--text-muted)] text-sm">
          ตั้งค่าสิทธิ์การเข้าถึงเมนูต่างๆ ในระบบสำหรับแต่ละระดับพนักงาน
        </p>
      </div>

      <div className="bg-[var(--card-bg)] rounded-3xl border border-slate-200 dark:border-[var(--card-border)] shadow-sm p-4 md:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-[var(--text-main)] flex items-center gap-2">
              {bothHidden ? <EyeOff className="w-5 h-5 text-slate-400" aria-hidden="true" /> : <Eye className="w-5 h-5 text-emerald-500" aria-hidden="true" />}
              <span>การแสดงผล Dashboard คะแนนหน้าแรก (2 บล็อก)</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              กดเปิด/ปิดเพื่อแสดงหรือซ่อนบล็อกคะแนนในหน้าแรกสำหรับทุกกลุ่มผู้ใช้ทันที (หรือปรับละเอียดแยกรายสิทธิ์ในตารางด้านล่างได้)
            </p>
          </div>
          <button
            type="button"
            disabled={isSavingQuickToggle || isSaving}
            onClick={() =>
              handleQuickDashboardToggle(
                [DASHBOARD_SCORE_SALARY_PERM_ID, DASHBOARD_SCORE_BONUS_PERM_ID],
                bothHidden
              )
            }
            className={`self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
              bothHidden
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            {isSavingQuickToggle ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : bothHidden ? <Eye className="w-4 h-4" aria-hidden="true" /> : <EyeOff className="w-4 h-4" aria-hidden="true" />}
            <span>{bothHidden ? 'เปิดทั้ง 2 บล็อก' : 'ซ่อนทั้ง 2 บล็อก'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl p-3.5 border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-indigo-800 dark:text-indigo-200">สำหรับประเมินปรับเงินเดือน</div>
              <div className="text-xs text-[var(--text-muted)] tabular-nums">รอบ 21/03 – 20/03 • {salaryVisible ? 'กำลังแสดง' : 'ซ่อนอยู่'}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={salaryVisible}
              aria-label="เปิดหรือปิดบล็อกคะแนนปรับเงินเดือน"
              disabled={isSavingQuickToggle || isSaving}
              onClick={() => handleQuickDashboardToggle([DASHBOARD_SCORE_SALARY_PERM_ID], !salaryVisible)}
              className="relative inline-flex items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer disabled:opacity-50"
              style={{
                width: '44px',
                height: '24px',
                backgroundColor: salaryVisible ? '#4f46e5' : '#cbd5e1',
                flexShrink: 0
              }}
            >
              <span
                className="inline-block rounded-full bg-white shadow-sm transition-transform duration-200 ease-in-out"
                style={{
                  width: '20px',
                  height: '20px',
                  transform: salaryVisible ? 'translateX(22px)' : 'translateX(2px)'
                }}
              />
            </button>
          </div>

          <div className="rounded-2xl p-3.5 border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-amber-800 dark:text-amber-200">สำหรับประเมินโบนัส</div>
              <div className="text-xs text-[var(--text-muted)] tabular-nums">รอบ 21/11 – 20/11 • {bonusVisible ? 'กำลังแสดง' : 'ซ่อนอยู่'}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={bonusVisible}
              aria-label="เปิดหรือปิดบล็อกคะแนนโบนัส"
              disabled={isSavingQuickToggle || isSaving}
              onClick={() => handleQuickDashboardToggle([DASHBOARD_SCORE_BONUS_PERM_ID], !bonusVisible)}
              className="relative inline-flex items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer disabled:opacity-50"
              style={{
                width: '44px',
                height: '24px',
                backgroundColor: bonusVisible ? '#d97706' : '#cbd5e1',
                flexShrink: 0
              }}
            >
              <span
                className="inline-block rounded-full bg-white shadow-sm transition-transform duration-200 ease-in-out"
                style={{
                  width: '20px',
                  height: '20px',
                  transform: bonusVisible ? 'translateX(22px)' : 'translateX(2px)'
                }}
              />
            </button>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 dark:text-blue-300 dark:border dark:border-blue-500/40 text-white font-bold rounded-2xl transition-all shadow-sm active:scale-95 disabled:opacity-50"
        >
          {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          {isSaving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าสิทธิ์'}
        </button>
      </div>

      <div className="bg-[var(--card-bg)] rounded-3xl border border-slate-200 dark:border-[var(--card-border)] shadow-sm overflow-hidden">
        {/* Table Wrapper */}
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-[var(--card-border)]">
                <th className="p-4 md:p-5 font-bold text-sm text-[var(--text-muted)] w-[30%]">
                  เมนู / หน้า
                </th>
                {roles.map(role => (
                  <th key={role} className="p-4 md:p-5 font-bold text-sm text-[var(--text-muted)] text-center">
                    <span className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border inline-block ${
                      role === 'SuperAdmin' ? 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300' :
                      role === 'Admin' ? 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300' :
                      role === 'SuperUser' ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300' :
                      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700 dark:text-slate-300'
                    }`}>
                      {role}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--card-border)]">
              {permissions.map((perm, index) => (
                <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-800/20 transition-colors">
                  <td className="p-4 md:p-5">
                    <div className="flex items-center gap-8 md:gap-12 pl-2 md:pl-4">
                      <span className="text-sm text-slate-600 dark:text-slate-400 font-medium">{index + 1}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-[16px]">🖥️</span>
                        <span className="font-medium text-sm text-[var(--text-main)]">
                          {perm['เมนู']}
                        </span>
                      </div>
                    </div>
                  </td>
                  {roles.map(role => (
                    <td key={role} className="p-4 md:p-5 text-center align-middle">
                      {/* Modern Toggle Switch */}
                      <button
                        type="button"
                        onClick={() => handleToggle(perm.MenuItems, role)}
                        aria-label={`Toggle ${role} access to ${perm['เมนู']}`}
                        className="relative inline-flex items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
                        style={{
                          width: '44px',
                          height: '24px',
                          backgroundColor: perm[role] ? '#3b82f6' : '#cbd5e1',
                          flexShrink: 0
                        }}
                      >
                        <span
                          className="inline-block rounded-full bg-white shadow-sm transition-transform duration-200 ease-in-out"
                          style={{
                            width: '20px',
                            height: '20px',
                            transform: perm[role] ? 'translateX(22px)' : 'translateX(2px)'
                          }}
                        />
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {/* Info Footer */}
        <div className="p-4 md:p-5 border-t border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-slate-800/20 flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            <strong>หมายเหตุ:</strong> การปรับเปลี่ยนสิทธิ์นี้จะส่งผลกับการแสดงผลเมนูด้านซ้ายทันที 
            หากปิดสิทธิ์เมนูที่ใช้งานอยู่ พนักงานในระดับนั้นจะไม่สามารถมองเห็นและเข้าใช้งานหน้านั้นได้
            (อย่าลืมกดปุ่ม "บันทึกการตั้งค่าสิทธิ์" ด้านบนเพื่อบันทึกลงฐานข้อมูล)
          </p>
        </div>
      </div>
    </div>
  );
}
