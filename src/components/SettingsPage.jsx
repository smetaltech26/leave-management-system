import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Database,
  RefreshCw,
  AlertTriangle,
  Trash2,
  HardDrive,
  Download,
  ShieldAlert,
  X,
  CheckCircle2,
  Loader2
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { useModal } from '../contexts/ModalContext';
import * as api from '../services/supabaseApi';
import { normalizeIsoDate, formatCycleDateDMY } from '../lib/attendanceScoreUtils';
import { formatBytesReadable, buildSupabaseUsageViewModel } from '../lib/supabaseUsageUtils';
import { downloadAllAttachmentsAsZip } from '../lib/attachmentBackup';
import HolidayManagement from './admin/HolidayManagement';
import AgencyManagement from './admin/AgencyManagement';
import DepartmentManagement from './admin/DepartmentManagement';
import LeaveTypeManagement from './admin/LeaveTypeManagement';

export default function SettingsPage({
  currentUser,
  requests = [],
  onResetLeaveRequests,
  userPolicies,
  setUserPolicies,
  holidays,
  setHolidays,
  users,
  agencies,
  setAgencies,
  departments,
  setDepartments,
  leaveTypes,
  setLeaveTypes
}) {
  const [activeSubTab, setActiveSubTab] = useState('leavetypes'); // leavetypes | holidays | agencies | departments | database
  const isConfigured = isSupabaseConfigured();
  const isSuperAdmin = currentUser?.role === 'SuperAdmin';
  const canViewUsage = currentUser?.role === 'SuperAdmin' || currentUser?.role === 'Admin';
  const { showAlert } = useModal();

  // Supabase Free Plan Usage state (Admin / SuperAdmin)
  const [supabaseUsage, setSupabaseUsage] = useState(null);
  const [isLoadingSupabaseUsage, setIsLoadingSupabaseUsage] = useState(false);
  const [supabaseUsageError, setSupabaseUsageError] = useState('');

  // Danger Zone: DB Annual Reset Modal state
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetInput, setResetInput] = useState('');
  const [isResettingDb, setIsResettingDb] = useState(false);

  // Danger Zone: Storage Bucket Cleanup state
  const [storageSummary, setStorageSummary] = useState(null);
  const [isLoadingStorageCount, setIsLoadingStorageCount] = useState(false);
  const [storageCountError, setStorageCountError] = useState('');
  const [isStorageModalOpen, setIsStorageModalOpen] = useState(false);
  const [storageInput, setStorageInput] = useState('');
  const [isPurgingStorage, setIsPurgingStorage] = useState(false);

  // Danger Zone: Full Attachments ZIP Backup state
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(null);
  const zipAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      zipAbortRef.current?.abort();
    };
  }, []);

  const requestStats = useMemo(() => {
    const safeRequests = Array.isArray(requests) ? requests : [];
    const now = new Date();
    const targetResetYear = now.getMonth() + 1 >= 11 ? now.getFullYear() + 1 : now.getFullYear();
    const retainStartIso = `${targetResetYear - 1}-03-21`;
    const cutoffEndIso = `${targetResetYear - 1}-03-20`;
    const retainStartDisplay = formatCycleDateDMY(retainStartIso);
    const cutoffEndDisplay = formatCycleDateDMY(cutoffEndIso);

    const retainedList = [];
    const deletableList = [];
    for (const req of safeRequests) {
      const dateIso = normalizeIsoDate(req?.date_start);
      if (dateIso && dateIso < retainStartIso) {
        deletableList.push(req);
      } else {
        retainedList.push(req);
      }
    }

    const deletableStepsCount = deletableList.reduce(
      (sum, req) => sum + (Array.isArray(req.approvers) ? req.approvers.length : 0),
      0
    );
    const deletableAttachmentsCount = deletableList.reduce(
      (sum, req) => sum + (Array.isArray(req.attachments) ? req.attachments.length : 0),
      0
    );
    return {
      targetResetYear,
      retainStartIso,
      retainStartDisplay,
      cutoffEndDisplay,
      totalRequestsCount: safeRequests.length,
      deletableRequestsCount: deletableList.length,
      retainedRequestsCount: retainedList.length,
      deletableStepsCount,
      deletableAttachmentsCount
    };
  }, [requests]);

  const loadStorageFileCount = useCallback(async () => {
    if (!isSuperAdmin || !isConfigured) return;
    setIsLoadingStorageCount(true);
    setStorageCountError('');
    try {
      const summary = await api.getAttachmentStorageSummary();
      setStorageSummary(summary);
    } catch (err) {
      console.error('Failed to count storage attachment files:', err);
      setStorageCountError(err?.message || 'ไม่สามารถตรวจสอบจำนวนไฟล์ใน Storage ได้');
    } finally {
      setIsLoadingStorageCount(false);
    }
  }, [isSuperAdmin, isConfigured]);

  const loadSupabaseUsage = useCallback(async () => {
    if (!canViewUsage || !isConfigured) return;
    setIsLoadingSupabaseUsage(true);
    setSupabaseUsageError('');
    try {
      const raw = await api.fetchSupabaseUsage();
      setSupabaseUsage(buildSupabaseUsageViewModel(raw));
    } catch (err) {
      console.error('Failed to load Supabase usage:', err);
      setSupabaseUsageError(err?.message || 'ไม่สามารถดึงข้อมูลโควต้าพื้นที่ Supabase ได้');
    } finally {
      setIsLoadingSupabaseUsage(false);
    }
  }, [canViewUsage, isConfigured]);

  useEffect(() => {
    if (activeSubTab === 'database' && isConfigured) {
      if (canViewUsage) loadSupabaseUsage();
      if (isSuperAdmin) loadStorageFileCount();
    }
  }, [activeSubTab, isConfigured, canViewUsage, isSuperAdmin, loadSupabaseUsage, loadStorageFileCount]);

  // Escape key closes open Danger Zone modal when idle
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (isResetModalOpen && !isResettingDb) {
        setIsResetModalOpen(false);
        setResetInput('');
      } else if (isStorageModalOpen && !isPurgingStorage) {
        setIsStorageModalOpen(false);
        setStorageInput('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isResetModalOpen, isResettingDb, isStorageModalOpen, isPurgingStorage]);

  const handleConfirmAnnualReset = async () => {
    if (!isSuperAdmin || isResettingDb) return;
    if (resetInput !== api.ANNUAL_RESET_CONFIRMATION_TEXT) return;

    setIsResettingDb(true);
    try {
      const result = await onResetLeaveRequests(resetInput);
      setIsResetModalOpen(false);
      setResetInput('');
      loadStorageFileCount();
      loadSupabaseUsage();
      await showAlert(
        `รีเซ็ตข้อมูลคำขอลาขึ้นปีใหม่เรียบร้อยแล้ว\n\n` +
        `• ลบคำขอลาตั้งแต่วันที่ ${requestStats.cutoffEndDisplay} ลงไป: ${result.deleted_requests.toLocaleString()} รายการ\n` +
        `• ลบประวัติขั้นตอนอนุมัติ: ${result.deleted_approval_steps.toLocaleString()} รายการ\n` +
        `• ลบข้อมูลเอกสารแนบใน DB: ${result.deleted_attachments.toLocaleString()} รายการ\n` +
        `• เก็บรักษาคำขอลาตั้งแต่ ${requestStats.retainStartDisplay} เป็นต้นไป: ${(result.retained_requests ?? 0).toLocaleString()} รายการ (ไม่นำมาคิดโควต้าปีใหม่)\n` +
        `• รีเซ็ตโควต้าวันลาปี ${result.reset_quota_year || requestStats.targetResetYear} เริ่มนับใหม่ (ใช้ไป = 0): ${(result.reset_policies_count ?? 0).toLocaleString()} รายการ\n` +
        `• เลขที่คำขอถัดไปพร้อมเริ่มที่: ${result.next_request_id}\n\n` +
        `ข้อมูลพนักงาน, แผนก, ประเภทการลา, สิทธิ์สูงสุดของโควต้า และวันหยุดประจำปียังคงอยู่ครบถ้วน`,
        { type: 'success', title: 'รีเซ็ตข้อมูลขึ้นปีใหม่สำเร็จ' }
      );
    } catch (err) {
      console.error('Annual reset error:', err);
      await showAlert(err?.message || 'ไม่สามารถรีเซ็ตข้อมูลคำขอลาได้ กรุณาลองใหม่อีกครั้ง', {
        type: 'error',
        title: 'รีเซ็ตข้อมูลไม่สำเร็จ'
      });
    } finally {
      setIsResettingDb(false);
    }
  };

  const handleDownloadAllAttachmentsZip = async () => {
    if (!isSuperAdmin || !isConfigured || isDownloadingZip || isPurgingStorage) return;

    const controller = new AbortController();
    zipAbortRef.current = controller;
    setIsDownloadingZip(true);
    setZipProgress({
      stage: 'preparing',
      completed: 0,
      total: storageSummary?.total_files || 0,
      failed: 0,
      downloadedBytes: 0,
      currentPath: ''
    });

    try {
      const result = await downloadAllAttachmentsAsZip({
        requests,
        users,
        onProgress: setZipProgress,
        signal: controller.signal
      });

      const objectUrl = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);

      const failedNote =
        result.failedFiles > 0
          ? `\n• ดาวน์โหลดไม่สำเร็จ: ${result.failedFiles.toLocaleString()} ไฟล์ (ดูรายชื่อได้ในไฟล์ 00_สารบัญเอกสารแนบ.csv ภายใน ZIP)`
          : '';

      await showAlert(
        `ดาวน์โหลดไฟล์สำรองเอกสารแนบเรียบร้อยแล้ว\n\n` +
          `• ชื่อไฟล์: ${result.fileName}\n` +
          `• สำเร็จ: ${result.succeededFiles.toLocaleString()} / ${result.totalFiles.toLocaleString()} ไฟล์\n` +
          `• ขนาดรวม: ${formatBytesReadable(result.totalBytes)}${failedNote}\n\n` +
          `ภายใน ZIP แยกโฟลเดอร์เป็น 01_เอกสารที่ผูกกับใบลา-ใบเตือน และ 02_ไฟล์เก่าพร้อมลบ พร้อมสารบัญ CSV`,
        {
          type: result.failedFiles > 0 ? 'warning' : 'success',
          title: 'สำรองเอกสารทั้งหมดสำเร็จ'
        }
      );
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.error('Download attachments ZIP error:', err);
      await showAlert(err?.message || 'ไม่สามารถดาวน์โหลดไฟล์เอกสารแนบทั้งหมดได้', {
        type: 'error',
        title: 'ดาวน์โหลดไม่สำเร็จ'
      });
    } finally {
      zipAbortRef.current = null;
      setIsDownloadingZip(false);
      setZipProgress(null);
    }
  };

  const handleConfirmStoragePurge = async () => {
    if (!isSuperAdmin || isPurgingStorage) return;
    if (storageInput !== api.STORAGE_PURGE_CONFIRMATION_TEXT) return;

    setIsPurgingStorage(true);
    try {
      const result = await api.purgeAttachmentStorageBucket(storageInput);
      await loadStorageFileCount();
      await loadSupabaseUsage();
      setIsStorageModalOpen(false);
      setStorageInput('');
      const retainedNote = result.retained_files > 0
        ? `\n• เก็บรักษาไฟล์แนบตั้งแต่ ${requestStats.retainStartDisplay} เป็นต้นไป (ใบลา & ใบเตือน/พักงาน): ${result.retained_files.toLocaleString()} ไฟล์`
        : '';
      await showAlert(
        `ดำเนินการลบไฟล์เก่าใน Storage Bucket (attachments) เสร็จสิ้น\n\n` +
        `• ลบไฟล์เก่า (ก่อน ${requestStats.retainStartDisplay} / ไม่มีใบลาอ้างอิง) แล้ว: ${result.deleted_files.toLocaleString()} ไฟล์${retainedNote}\n` +
        `• ไฟล์คงเหลือใน Bucket: ${result.remaining_files.toLocaleString()} ไฟล์\n\n` +
        `รูปโปรไฟล์พนักงานใน Bucket (avatars) และเอกสารแนบตั้งแต่ ${requestStats.retainStartDisplay} เป็นต้นไปไม่ได้รับผลกระทบ`,
        {
          type: 'success',
          title: 'จัดการไฟล์ Storage Bucket เสร็จสิ้น'
        }
      );
    } catch (err) {
      console.error('Storage purge error:', err);
      await showAlert(err?.message || 'ไม่สามารถลบไฟล์ใน Storage Bucket ได้', {
        type: 'error',
        title: 'ลบไฟล์ Storage ไม่สำเร็จ'
      });
    } finally {
      setIsPurgingStorage(false);
    }
  };

  const isResetPhraseMatched = resetInput === api.ANNUAL_RESET_CONFIRMATION_TEXT;
  const isStoragePhraseMatched = storageInput === api.STORAGE_PURGE_CONFIRMATION_TEXT;

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center space-x-2">
            <span>ตั้งค่าระบบ</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">จัดการประเภทการลา, วันหยุดประจำปี, หน่วยงาน, ฝ่าย/แผนก และการเชื่อมต่อ Supabase Database</p>
        </div>

        {/* Sub Tabs */}
        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 self-start sm:self-auto shadow-inner">
          <button
            onClick={() => setActiveSubTab('leavetypes')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all ${
              activeSubTab === 'leavetypes'
                ? 'bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-400 dark:border dark:border-blue-500/40 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            ประเภทการลา
          </button>
          <button
            onClick={() => setActiveSubTab('holidays')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all ${
              activeSubTab === 'holidays'
                ? 'bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-400 dark:border dark:border-blue-500/40 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            วันหยุดประจำปี
          </button>
          <button
            onClick={() => setActiveSubTab('agencies')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all ${
              activeSubTab === 'agencies'
                ? 'bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-400 dark:border dark:border-blue-500/40 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            หน่วยงาน
          </button>
          <button
            onClick={() => setActiveSubTab('departments')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all ${
              activeSubTab === 'departments'
                ? 'bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-400 dark:border dark:border-blue-500/40 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            ฝ่าย/แผนก
          </button>
          <button
            onClick={() => setActiveSubTab('database')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all ${
              activeSubTab === 'database'
                ? 'bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-400 dark:border dark:border-blue-500/40 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            ฐานข้อมูล
          </button>
        </div>
      </div>

      {activeSubTab === 'leavetypes' && (
        <div className="glass-card-clean rounded-3xl p-6 border border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm">
          <LeaveTypeManagement leaveTypes={leaveTypes} setLeaveTypes={setLeaveTypes} />
        </div>
      )}

      {activeSubTab === 'holidays' && (
        <div className="glass-card-clean rounded-3xl p-6 border border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm">
          <HolidayManagement holidays={holidays} setHolidays={setHolidays} />
        </div>
      )}

      {activeSubTab === 'agencies' && (
        <div className="glass-card-clean rounded-3xl p-6 border border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm">
          <AgencyManagement agencies={agencies} setAgencies={setAgencies} />
        </div>
      )}

      {activeSubTab === 'departments' && (
        <div className="glass-card-clean rounded-3xl p-6 border border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm">
          <DepartmentManagement departments={departments} setDepartments={setDepartments} />
        </div>
      )}

      {activeSubTab === 'database' && (
        <div className="space-y-6">
          {/* Database Connection Status Card */}
          <div className="glass-card-clean rounded-3xl p-6 border border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm space-y-5">
            <div className="flex items-center space-x-3">
              <Database className="w-6 h-6 text-blue-500 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-[var(--text-main)]">สถานะการเชื่อมต่อ Supabase Database</h3>
                <p className="text-xs text-[var(--text-muted)]">โครงการ: leave-management-system (smetaltech26@gmail.com)</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-[var(--card-border)] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">สถานะคอนฟิกปัจจุบัน:</span>
                {isConfigured ? (
                  <span className="px-2.5 py-1 bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30 rounded-full font-semibold">
                    เชื่อมต่อ Supabase Live Project เรียบร้อย
                  </span>
                ) : (
                  <span className="px-2.5 py-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 rounded-full font-semibold">
                    ใช้งานในโหมด Local Mock Engine
                  </span>
                )}
              </div>

              <p className="text-[var(--text-muted)] leading-relaxed">
                ไฟล์ DDL Schema สำหรับสร้างตาราง PostgreSQL ทั้งหมดบน Supabase ถูกจัดเตรียมไว้เรียบร้อยแล้วที่ไฟล์ <code className="text-blue-600 dark:text-blue-300 font-mono">supabase_schema.sql</code>
              </p>
            </div>

            {canViewUsage && isConfigured && (
              <div className="pt-1 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-[var(--text-main)]">
                      โควต้าพื้นที่ Supabase (Free Plan)
                    </h4>
                    {supabaseUsage?.measuredAt && (
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        อัปเดต{' '}
                        {new Date(supabaseUsage.measuredAt).toLocaleTimeString('th-TH', {
                          timeZone: 'Asia/Bangkok',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}{' '}
                        น.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isLoadingSupabaseUsage}
                    onClick={loadSupabaseUsage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 shrink-0 ${isLoadingSupabaseUsage ? 'animate-spin motion-reduce:animate-none' : ''}`}
                      aria-hidden="true"
                    />
                    <span>รีเฟรชโควต้า</span>
                  </button>
                </div>

                {supabaseUsageError && (
                  <div
                    role="alert"
                    className="rounded-2xl p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>{supabaseUsageError}</span>
                    <button
                      type="button"
                      onClick={loadSupabaseUsage}
                      className="px-3 py-1.5 min-h-[32px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer"
                    >
                      ลองใหม่
                    </button>
                  </div>
                )}

                {isLoadingSupabaseUsage && !supabaseUsage && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5" aria-busy="true" aria-label="กำลังโหลดโควต้าพื้นที่ Supabase">
                    <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800/60 animate-pulse motion-reduce:animate-none" />
                    <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800/60 animate-pulse motion-reduce:animate-none" />
                  </div>
                )}

                {supabaseUsage && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {[
                      {
                        key: 'database',
                        title: 'ฐานข้อมูล (PostgreSQL Database)',
                        icon: Database,
                        iconClass: 'text-blue-600 dark:text-blue-400',
                        quotaBadge: `โควต้า ${formatBytesReadable(supabaseUsage.database.quotaBytes)}`,
                        usage: supabaseUsage.database,
                        footnote: null
                      },
                      {
                        key: 'storage',
                        title: 'พื้นที่เก็บไฟล์ (File Storage)',
                        icon: HardDrive,
                        iconClass: 'text-indigo-600 dark:text-indigo-400',
                        quotaBadge: `โควต้า ${formatBytesReadable(supabaseUsage.storage.quotaBytes)}`,
                        usage: supabaseUsage.storage,
                        footnote: `attachments: ${formatBytesReadable(supabaseUsage.attachments.bytes)} (${supabaseUsage.attachments.files.toLocaleString()} ไฟล์) · avatars: ${formatBytesReadable(supabaseUsage.avatars.bytes)} (${supabaseUsage.avatars.files.toLocaleString()} ไฟล์)`
                      }
                    ].map(({ key, title, icon: ItemIcon, iconClass, quotaBadge, usage, footnote }) => {
                      const barClass =
                        usage.tone === 'critical'
                          ? 'bg-rose-500 dark:bg-rose-400'
                          : usage.tone === 'warning'
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : 'bg-emerald-500 dark:bg-emerald-400';
                      const badgeClass =
                        usage.tone === 'critical'
                          ? 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
                          : usage.tone === 'warning'
                            ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30'
                            : 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30';

                      return (
                        <div
                          key={key}
                          className="rounded-2xl p-4 bg-slate-50/80 dark:bg-slate-900/60 border border-[var(--card-border)] flex flex-col gap-3 min-w-0"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <ItemIcon className={`w-4 h-4 shrink-0 ${iconClass}`} aria-hidden="true" />
                              <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] truncate">
                                {title}
                              </span>
                            </div>
                            <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[var(--text-muted)] tabular-nums">
                              {quotaBadge}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="text-lg sm:text-xl font-extrabold text-[var(--text-main)] tabular-nums">
                              {formatBytesReadable(usage.usedBytes)}
                              <span className="text-xs font-semibold text-[var(--text-muted)] ml-1.5">
                                / {formatBytesReadable(usage.quotaBytes)}
                              </span>
                            </div>
                            <span className={`shrink-0 text-xs font-bold px-2 py-0.5 rounded-full border tabular-nums ${badgeClass}`}>
                              {usage.percentLabel}
                            </span>
                          </div>

                          <div
                            role="progressbar"
                            aria-valuenow={Math.round(usage.percentRaw * 10) / 10}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${title} ใช้ไป ${usage.percentLabel}`}
                            className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                          >
                            <div
                              className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${barClass}`}
                              style={{ width: `${usage.percent}%` }}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums">
                            <span className="text-[var(--text-muted)]">
                              ใช้ไปแล้ว <strong className="text-[var(--text-main)]">{formatBytesReadable(usage.usedBytes)}</strong>
                            </span>
                            {usage.overageBytes > 0 ? (
                              <span className="font-bold text-rose-600 dark:text-rose-400">
                                เกินโควต้า {formatBytesReadable(usage.overageBytes)}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">
                                คงเหลือ <strong className="text-emerald-700 dark:text-emerald-400">{formatBytesReadable(usage.remainingBytes)}</strong>
                              </span>
                            )}
                          </div>

                          {footnote && (
                            <p className="text-[11px] text-[var(--text-muted)] border-t border-slate-200/70 dark:border-slate-800 pt-2 leading-relaxed tabular-nums">
                              {footnote}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SuperAdmin-only Danger Zone */}
          {isSuperAdmin && (
            <div className="rounded-3xl p-6 border-2 border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start space-x-3">
                  <div className="w-10 h-10 rounded-2xl bg-red-100 dark:bg-red-500/20 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-red-700 dark:text-red-300">
                        Danger Zone — รีเซ็ตระบบขึ้นปีใหม่
                      </h3>
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-red-600 text-white">
                        SuperAdmin Only
                      </span>
                    </div>
                    <p className="text-xs text-red-700/80 dark:text-red-300/80 mt-1 leading-relaxed">
                      การดำเนินการในส่วนนี้ไม่สามารถย้อนกลับได้ กรุณาตรวจสอบให้แน่ใจว่าได้ Backup รายงานประจำเดือน/ประจำปีเรียบร้อยแล้วก่อนดำเนินการ
                    </p>
                  </div>
                </div>
              </div>

              {/* Action 1: Reset Leave Requests & Restart Numbering at LEV-0001 */}
              <div className="rounded-2xl p-5 bg-white dark:bg-slate-900/90 border border-red-200/80 dark:border-red-900/50 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                      <span>1. รีเซ็ตข้อมูลคำขอลาและเริ่มเลขที่คำขอใหม่ที่ LEV-0001</span>
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      ลบเฉพาะคำขอลาที่เก่ากว่า <strong>{requestStats.retainStartDisplay}</strong> (ตั้งแต่วันที่ <strong>{requestStats.cutoffEndDisplay}</strong> ลงไป พร้อมประวัติอนุมัติและรายการไฟล์แนบที่เกี่ยวข้อง) แต่ <strong>คงเหลือประวัติตั้งแต่ {requestStats.retainStartDisplay} เป็นต้นไป</strong> (เติมปีนำหน้าเลขที่ เช่น <code className="font-mono">{requestStats.targetResetYear - 1}-LEV-0250</code> และไม่นำมาคิดโควต้าปีใหม่) พร้อมรีเซ็ตโควต้าวันลาเริ่มนับใหม่วันที่ 1 มกราคม ปี {requestStats.targetResetYear} และเริ่มเลขที่คำขอใหม่ที่ <strong className="font-mono text-red-600 dark:text-red-400">LEV-0001</strong>
                    </p>

                    {/* Live Counts */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                      <div className="rounded-xl p-3 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50">
                        <div className="text-[11px] text-rose-600 dark:text-rose-400">จะถูกลบ (&lt;= {requestStats.cutoffEndDisplay})</div>
                        <div className="text-lg font-extrabold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                          {requestStats.deletableRequestsCount.toLocaleString()} <span className="text-xs font-medium">รายการ</span>
                        </div>
                      </div>
                      <div className="rounded-xl p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">คงเหลือ (&gt;= {requestStats.retainStartDisplay})</div>
                        <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                          {requestStats.retainedRequestsCount.toLocaleString()} <span className="text-xs font-medium">รายการ</span>
                        </div>
                      </div>
                      <div className="rounded-xl p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">ประวัติอนุมัติที่จะลบ</div>
                        <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          {requestStats.deletableStepsCount.toLocaleString()} <span className="text-xs font-medium text-slate-500">รายการ</span>
                        </div>
                      </div>
                      <div className="rounded-xl p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">รายการไฟล์แนบที่จะลบ</div>
                        <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          {requestStats.deletableAttachmentsCount.toLocaleString()} <span className="text-xs font-medium text-slate-500">รายการ</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 pt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>เก็บรักษาไว้:</strong> ใบลาตั้งแต่ <strong>{requestStats.retainStartDisplay}</strong> เป็นต้นไป (ไม่นับในโควต้าปีใหม่ แต่ยังดู/Export ในหน้ารายงานและแสดงในปฏิทินได้), บันทึกมาสาย/ใบเตือน/พักงานทั้งหมด, พนักงาน, หน่วยงาน, แผนก, ประเภทการลา, สิทธิ์โควต้าสูงสุด (เริ่มใช้ไป = 0 วันที่ 1 ม.ค.), วันหยุดประจำปี และสิทธิ์การใช้งานระบบทั้งหมด
                      </span>
                    </div>

                    <div className="rounded-xl p-3 bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/90 dark:border-amber-800/50 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>
                        <strong>หมายเหตุสำคัญ (ระบบคะแนนขาด ลา มาสาย และใบเตือน):</strong> ระบบยังคงนับใบลาตั้งแต่ <strong>{requestStats.retainStartDisplay}</strong> เป็นต้นไปแม้จะผ่านการกดรีเซ็ตขึ้นปีใหม่แล้วก็ตาม เพื่อให้การคำนวณคะแนนประเมินครบทั้ง <strong>2 รอบ</strong> คือ รอบปรับเงินเดือน (<strong>21 มี.ค. – 20 มี.ค.</strong>) และรอบโบนัส (<strong>21 พ.ย. – 20 พ.ย.</strong>) ไม่ตกหล่น และข้อมูลบันทึกมาสาย/ใบเตือน/พักงานทั้งหมดจะยังคงถูกเก็บรักษาไว้ครบถ้วน
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center lg:pt-1">
                    <button
                      type="button"
                      disabled={!isConfigured || isResettingDb}
                      onClick={() => {
                        setResetInput('');
                        setIsResetModalOpen(true);
                      }}
                      className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>รีเซ็ตคำขอลาขึ้นปีใหม่ (LEV-0001)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Action 2: Purge Storage Bucket ('attachments') */}
              <div className="rounded-2xl p-5 bg-white dark:bg-slate-900/90 border border-red-200/80 dark:border-red-900/50 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-orange-500 shrink-0" />
                      <span>2. ลบไฟล์เอกสารแนบเก่าใน Storage Bucket (attachments)</span>
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      ล้างเฉพาะไฟล์รูปภาพ/ใบรับรองแพทย์ของใบลาที่ถูกลบไปแล้ว และ <strong>เอกสารแนบใบเตือน/พักงานที่เก่ากว่า {requestStats.retainStartDisplay}</strong> (ตั้งแต่วันที่ <strong>{requestStats.cutoffEndDisplay}</strong> ลงไป) ออกจาก Supabase Storage Bucket <code className="font-mono text-orange-600 dark:text-orange-400">attachments</code> โดย <strong>จะเก็บรักษาไฟล์แนบใบลา และเอกสารแนบใบเตือน/พักงานตั้งแต่ {requestStats.retainStartDisplay} เป็นต้นไปไว้ครบถ้วน</strong> (ประวัติและคะแนนยังคงอยู่ครบ แนะนำให้กดหลังจากรีเซ็ตคำขอลาเรียบร้อยแล้ว)
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">ไฟล์ทั้งหมด:</span>
                        {isLoadingStorageCount ? (
                          <span className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            กำลังนับ...
                          </span>
                        ) : storageSummary !== null ? (
                          <span className="font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                            {storageSummary.total_files.toLocaleString()} ไฟล์
                          </span>
                        ) : (
                          <span className="font-medium text-slate-500">-</span>
                        )}
                      </div>

                      {storageSummary !== null && !isLoadingStorageCount && (
                        <>
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-700 dark:text-emerald-300">
                            <span>ผูกกับใบลาที่เก็บไว้:</span>
                            <strong className="tabular-nums">{storageSummary.retained_files.toLocaleString()} ไฟล์</strong>
                          </div>
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/50 text-xs text-orange-700 dark:text-orange-300">
                            <span>ไฟล์เก่าพร้อมลบ:</span>
                            <strong className="tabular-nums">{storageSummary.orphan_files.toLocaleString()} ไฟล์</strong>
                          </div>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={!isConfigured || isLoadingStorageCount}
                        onClick={loadStorageFileCount}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStorageCount ? 'animate-spin' : ''}`} />
                        <span>รีเฟรชจำนวนไฟล์</span>
                      </button>
                    </div>

                    {storageCountError && (
                      <p className="text-[11px] text-red-600 dark:text-red-400">{storageCountError}</p>
                    )}

                    {isDownloadingZip && zipProgress && (
                      <div className="rounded-xl p-3 bg-blue-50/90 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/50 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 font-bold text-blue-800 dark:text-blue-200">
                            <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />
                            <span className="tabular-nums">
                              {zipProgress.stage === 'zipping'
                                ? `กำลังรวมไฟล์เป็น .zip... (${zipProgress.completed.toLocaleString()} ไฟล์)`
                                : zipProgress.stage === 'preparing'
                                  ? 'กำลังเตรียมรายชื่อไฟล์เอกสารแนบ...'
                                  : `กำลังดาวน์โหลดเอกสารแนบ ${zipProgress.completed.toLocaleString()} / ${zipProgress.total.toLocaleString()} ไฟล์ (${formatBytesReadable(zipProgress.downloadedBytes)})`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => zipAbortRef.current?.abort()}
                            className="px-2.5 py-1 min-h-[30px] rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 text-[11px] font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>

                        <div
                          role="progressbar"
                          aria-valuenow={
                            zipProgress.total > 0
                              ? Math.round((zipProgress.completed / zipProgress.total) * 100)
                              : 0
                          }
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label="ความคืบหน้าการดาวน์โหลดเอกสารแนบทั้งหมด"
                          className="w-full h-2 rounded-full bg-blue-200/70 dark:bg-blue-900/60 overflow-hidden"
                        >
                          <div
                            className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-[width] duration-200 motion-reduce:transition-none"
                            style={{
                              width: `${
                                zipProgress.total > 0
                                  ? Math.min(100, (zipProgress.completed / zipProgress.total) * 100)
                                  : 0
                              }%`
                            }}
                          />
                        </div>

                        {zipProgress.failed > 0 && (
                          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                            ไม่สำเร็จชั่วคราว {zipProgress.failed.toLocaleString()} ไฟล์ (ระบบจะบันทึกรายชื่อไว้ในสารบัญ CSV)
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex items-start gap-2 pt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>ปลอดภัยต่อรูปพนักงานและเอกสารแนบตั้งแต่ {requestStats.retainStartDisplay}:</strong> ลบเฉพาะไฟล์เก่าที่ไม่มีใบลาอ้างอิงและเอกสารแนบใบเตือน/พักงานที่เก่ากว่า {requestStats.retainStartDisplay} (&lt;= {requestStats.cutoffEndDisplay}) เท่านั้น ไม่แตะไฟล์แนบตั้งแต่ {requestStats.retainStartDisplay} เป็นต้นไป และไม่แตะ Bucket <code className="font-mono">avatars</code>
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex flex-col sm:flex-row lg:flex-col gap-2.5 lg:pt-1">
                    <button
                      type="button"
                      disabled={
                        !isConfigured ||
                        isDownloadingZip ||
                        isPurgingStorage ||
                        (storageSummary !== null && storageSummary.total_files === 0)
                      }
                      onClick={handleDownloadAllAttachmentsZip}
                      className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                    >
                      {isDownloadingZip ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                          <span>กำลังสร้างไฟล์ ZIP...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4" aria-hidden="true" />
                          <span>ดาวน์โหลดเอกสารทั้งหมด (.zip)</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={
                        !isConfigured ||
                        isPurgingStorage ||
                        isDownloadingZip ||
                        (storageSummary !== null && storageSummary.orphan_files === 0)
                      }
                      onClick={() => {
                        setStorageInput('');
                        setIsStorageModalOpen(true);
                      }}
                      className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
                    >
                      <HardDrive className="w-4 h-4" aria-hidden="true" />
                      <span>ลบไฟล์เก่าใน Storage Bucket</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal 1: 2-Step Confirmation for Annual DB Reset (iOS Safari Compliant + Portal) */}
      {isResetModalOpen && isSuperAdmin && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-start md:items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm"
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1rem, env(safe-area-inset-bottom))'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="annual-reset-modal-title"
          onClick={() => {
            if (!isResettingDb) {
              setIsResetModalOpen(false);
              setResetInput('');
            }
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl flex flex-col overflow-hidden max-h-[calc(100svh-2rem)] md:max-h-[85dvh] min-h-0 shadow-2xl border border-red-200 dark:border-red-900/60"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-red-100 dark:border-red-900/40 bg-red-50/70 dark:bg-red-950/30 shrink-0 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-500/20 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
                </div>
                <div className="min-w-0">
                  <h3 id="annual-reset-modal-title" className="text-base font-bold text-red-700 dark:text-red-300">
                    ยืนยันการรีเซ็ตข้อมูลคำขอลาขึ้นปีใหม่
                  </h3>
                  <p className="text-xs text-red-600/80 dark:text-red-300/80">
                    การลบข้อมูลนี้ถาวรและไม่สามารถย้อนกลับได้
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่างยืนยัน"
                disabled={isResettingDb}
                onClick={() => {
                  setIsResetModalOpen(false);
                  setResetInput('');
                }}
                className="p-2 rounded-xl text-slate-500 hover:bg-red-100/70 dark:hover:bg-red-900/40 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar space-y-4 text-sm">
              <div className="rounded-xl p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 space-y-1.5 text-xs text-red-800 dark:text-red-200">
                <p className="font-bold">รายการที่จะถูกลบออกจากฐานข้อมูลทันที (ตั้งแต่วันที่ {requestStats.cutoffEndDisplay} ลงไป):</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>คำขอลาเก่า (&lt;= {requestStats.cutoffEndDisplay}): <strong>{requestStats.deletableRequestsCount.toLocaleString()} รายการ</strong></li>
                  <li>ประวัติขั้นตอนการอนุมัติที่เกี่ยวข้อง: <strong>{requestStats.deletableStepsCount.toLocaleString()} รายการ</strong></li>
                  <li>รายการเอกสารแนบใน DB ที่เกี่ยวข้อง: <strong>{requestStats.deletableAttachmentsCount.toLocaleString()} รายการ</strong></li>
                </ul>
                <p className="pt-1 font-semibold">
                  หลังรีเซ็ต เลขที่คำขอลาใหม่จะเริ่มที่ <code className="font-mono px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/60">LEV-0001</code> และโควต้าปี {requestStats.targetResetYear} จะเริ่มนับใหม่ (ใช้ไป = 0) ตั้งแต่วันที่ 1 มกราคม
                </p>
              </div>

              <div className="rounded-xl p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-200 space-y-1.5">
                <p><strong>เก็บรักษาไว้ (ไม่ลบ):</strong> ใบลาตั้งแต่ <strong>{requestStats.retainStartDisplay}</strong> เป็นต้นไป จำนวน <strong>{requestStats.retainedRequestsCount.toLocaleString()} รายการ</strong> (เติมปีนำหน้าเลขที่คำขอและไม่นำมาคิดโควต้าปีใหม่ แต่ยังดู/Export ในหน้ารายงานและปฏิทินได้)</p>
                <p><strong>คะแนนประเมินครบทั้ง 2 รอบ:</strong> ยังคงนับใบลาตั้งแต่ <strong>{requestStats.retainStartDisplay}</strong> ต่อเนื่องแม้หลังรีเซ็ตขึ้นปีใหม่ เพื่อให้รอบปรับเงินเดือน (<strong>21 มี.ค. – 20 มี.ค.</strong>) และรอบโบนัส (<strong>21 พ.ย. – 20 พ.ย.</strong>) ครบถ้วนไม่ตกหล่น และไม่ลบข้อมูลบันทึกมาสาย/ใบเตือน/พักงาน</p>
                <p><strong>ไม่แตะต้อง:</strong> ข้อมูลพนักงาน, หน่วยงาน, แผนก, ประเภทการลา, สิทธิ์โควต้าสูงสุด, วันหยุดประจำปี และสิทธิ์การใช้งานระบบ</p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="annual-reset-confirm-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  กรุณาพิมพ์ข้อความด้านล่างให้ตรงทุกตัวอักษรเพื่อยืนยัน:
                </label>
                <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-red-600 dark:text-red-400 select-all">
                  {api.ANNUAL_RESET_CONFIRMATION_TEXT}
                </div>
                <input
                  id="annual-reset-confirm-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isResettingDb}
                  value={resetInput}
                  onChange={(e) => setResetInput(e.target.value)}
                  placeholder="พิมพ์คำยืนยันที่นี่..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 shrink-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={isResettingDb}
                onClick={() => {
                  setIsResetModalOpen(false);
                  setResetInput('');
                }}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!isResetPhraseMatched || isResettingDb}
                onClick={handleConfirmAnnualReset}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                {isResettingDb ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังรีเซ็ตข้อมูล...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>ยืนยันลบและรีเซ็ตเป็น LEV-0001</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal 2: 2-Step Confirmation for Storage Bucket Purge (iOS Safari Compliant + Portal) */}
      {isStorageModalOpen && isSuperAdmin && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-start md:items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm"
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1rem, env(safe-area-inset-bottom))'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="storage-purge-modal-title"
          onClick={() => {
            if (!isPurgingStorage) {
              setIsStorageModalOpen(false);
              setStorageInput('');
            }
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl flex flex-col overflow-hidden max-h-[calc(100svh-2rem)] md:max-h-[85dvh] min-h-0 shadow-2xl border border-orange-200 dark:border-orange-900/60"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-orange-100 dark:border-orange-900/40 bg-orange-50/70 dark:bg-orange-950/30 shrink-0 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-500/20 flex items-center justify-center shrink-0">
                  <HardDrive className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                </div>
                <div className="min-w-0">
                  <h3 id="storage-purge-modal-title" className="text-base font-bold text-orange-700 dark:text-orange-300">
                    ยืนยันการลบไฟล์ใน Storage Bucket
                  </h3>
                  <p className="text-xs text-orange-600/80 dark:text-orange-300/80">
                    ไฟล์เอกสารแนบทั้งหมดใน Bucket attachments จะถูกลบถาวร
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่างยืนยัน"
                disabled={isPurgingStorage}
                onClick={() => {
                  setIsStorageModalOpen(false);
                  setStorageInput('');
                }}
                className="p-2 rounded-xl text-slate-500 hover:bg-orange-100/70 dark:hover:bg-orange-900/40 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar space-y-4 text-sm">
              <div className="rounded-xl p-3.5 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/50 space-y-1.5 text-xs text-orange-800 dark:text-orange-200">
                <p className="font-bold">
                  ไฟล์เก่าที่ไม่มีใบลาอ้างอิงใน Bucket <code className="font-mono">attachments</code> ที่จะถูกลบถาวร:{' '}
                  <strong>{storageSummary !== null ? `${storageSummary.orphan_files.toLocaleString()} ไฟล์` : 'ทั้งหมดที่ไม่มีใบลาอ้างอิง'}</strong>
                </p>
                <p>
                  ไฟล์แนบตั้งแต่ <strong>{requestStats.retainStartDisplay}</strong> เป็นต้นไป (ทั้งใบลาและเอกสารแนบเตือนด้วยวาจา / ลายลักษณ์อักษร / พักงาน){' '}
                  {storageSummary !== null ? `จำนวนรวม ${storageSummary.retained_files.toLocaleString()} ไฟล์ ` : ''}จะถูก <strong>เก็บรักษาไว้โดยไม่ถูกลบ</strong> (ส่วนเอกสารแนบใบเตือน/พักงานที่เก่ากว่า {requestStats.retainStartDisplay} จะถูกลบเฉพาะไฟล์แนบ โดยประวัติและคะแนนยังอยู่ครบ)
                </p>
              </div>

              <div className="rounded-xl p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-200">
                <strong>ปลอดภัย:</strong> รูปโปรไฟล์พนักงานใน Bucket <code className="font-mono">avatars</code>, ไฟล์แนบใบลา และเอกสารแนบใบเตือน/พักงานตั้งแต่ {requestStats.retainStartDisplay} เป็นต้นไปจะไม่ถูกลบ
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="storage-purge-confirm-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  กรุณาพิมพ์ข้อความด้านล่างให้ตรงทุกตัวอักษรเพื่อยืนยัน:
                </label>
                <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-orange-600 dark:text-orange-400 select-all">
                  {api.STORAGE_PURGE_CONFIRMATION_TEXT}
                </div>
                <input
                  id="storage-purge-confirm-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isPurgingStorage}
                  value={storageInput}
                  onChange={(e) => setStorageInput(e.target.value)}
                  placeholder="พิมพ์คำยืนยันที่นี่..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 shrink-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={isPurgingStorage}
                onClick={() => {
                  setIsStorageModalOpen(false);
                  setStorageInput('');
                }}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!isStoragePhraseMatched || isPurgingStorage}
                onClick={handleConfirmStoragePurge}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                {isPurgingStorage ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังลบไฟล์ใน Storage...</span>
                  </>
                ) : (
                  <>
                    <HardDrive className="w-4 h-4" />
                    <span>ยืนยันลบไฟล์แนบทั้งหมด</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
