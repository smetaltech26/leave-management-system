import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Trash2,
  Eye,
  Paperclip,
  ExternalLink,
  RotateCcw,
  X,
  Download,
  Clock,
  FileWarning,
  Info
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useModal } from '../contexts/ModalContext';
import * as api from '../services/supabaseApi';
import {
  DISCIPLINE_RECORD_TYPES,
  formatCycleDateDMY,
  formatScoreNumber,
  getCurrentScoreCycle
} from '../lib/attendanceScoreUtils';
import {
  buildUnifiedDisciplineReportRows,
  buildDisciplineExportDetailRows,
  buildDisciplineExportSummaryRows,
  computeExcelColWidths
} from '../lib/disciplineReportExport';
import { downloadCenteredWorkbook } from '../lib/reportExport';

export default function DisciplineReportPage({
  currentUser,
  users = [],
  agencies = [],
  departments = [],
  requests = [],
  holidays = [],
  disciplineRecords = [],
  setDisciplineRecords
}) {
  const { showConfirm, showAlert } = useModal();
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [viewingRow, setViewingRow] = useState(null);

  const selectAllRef = useRef(null);
  const mobileSelectAllRef = useRef(null);
  const backdropMouseDownRef = useRef(false);

  const canDelete = currentUser?.role === 'SuperAdmin';
  const currentCycle = useMemo(() => getCurrentScoreCycle(), []);

  const allRows = useMemo(
    () => buildUnifiedDisciplineReportRows({ disciplineRecords, requests, holidays }),
    [disciplineRecords, requests, holidays]
  );

  const getUser = (uid) => users.find((u) => u.id === uid);
  const getAgencyName = (user) => agencies?.find((a) => a.id === user?.agency_id)?.name || user?.agency_id || 'SMT';
  const getDeptName = (user) => departments?.find((d) => d.id === user?.department_id)?.name || user?.department_id || 'ทั่วไป';

  const summary = useMemo(() => {
    return allRows.reduce(
      (acc, row) => {
        acc.total += 1;
        if (row.record_type === 'late') acc.late += 1;
        if (row.record_type === 'absent') acc.absentDays += Number(row.quantity) || 0;
        if (row.record_type === 'verbal_warning') {
          acc.warnings += 1;
          acc.verbal += 1;
        }
        if (row.record_type === 'written_warning') {
          acc.warnings += 1;
          acc.written += 1;
        }
        if (row.record_type === 'suspension') acc.suspensions += 1;
        return acc;
      },
      { total: 0, late: 0, absentDays: 0, warnings: 0, verbal: 0, written: 0, suspensions: 0 }
    );
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return allRows.filter((row) => {
      const user = getUser(row.user_id);
      const agencyName = getAgencyName(user);
      const deptName = getDeptName(user);

      const typeMatch = typeFilter === 'all' || row.record_type === typeFilter;
      const startMatch = !startDate || row.date_start >= startDate;
      const endMatch = !endDate || row.date_end <= endDate;
      const searchMatch =
        !term ||
        (user?.fullname || '').toLowerCase().includes(term) ||
        (user?.employee_id || '').toLowerCase().includes(term) ||
        (row.user_id || '').toLowerCase().includes(term) ||
        (row.recordId || '').toLowerCase().includes(term) ||
        (row.typeLabel || '').toLowerCase().includes(term) ||
        (row.note || '').toLowerCase().includes(term) ||
        agencyName.toLowerCase().includes(term) ||
        deptName.toLowerCase().includes(term);

      return typeMatch && startMatch && endMatch && searchMatch;
    });
  }, [allRows, searchTerm, typeFilter, startDate, endDate, users, agencies, departments]);

  const deletableFilteredRows = useMemo(
    () => filteredRows.filter((row) => row.canDelete),
    [filteredRows]
  );

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
    setDeleteError('');
  }, [searchTerm, typeFilter, startDate, endDate, canDelete]);

  const visibleSelectedIds = useMemo(() => {
    if (!canDelete) return [];
    const allowed = new Set(deletableFilteredRows.map((r) => r.id));
    return selectedIds.filter((id) => allowed.has(id));
  }, [canDelete, selectedIds, deletableFilteredRows]);

  const selectedSet = useMemo(() => new Set(visibleSelectedIds), [visibleSelectedIds]);
  const allSelected = deletableFilteredRows.length > 0 && visibleSelectedIds.length === deletableFilteredRows.length;

  useEffect(() => {
    [selectAllRef, mobileSelectAllRef].forEach((ref) => {
      if (ref.current) {
        ref.current.indeterminate = visibleSelectedIds.length > 0 && !allSelected;
      }
    });
  }, [visibleSelectedIds.length, allSelected]);

  useEffect(() => {
    if (!viewingRow) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setViewingRow(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingRow]);

  const itemsPerPage = 20;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const displayedRows = filteredRows.slice(startIndex, startIndex + itemsPerPage);

  const hasActiveFilters = Boolean(searchTerm.trim() || typeFilter !== 'all' || startDate || endDate);

  const handleResetFilters = () => {
    setSearchTerm('');
    setTypeFilter('all');
    setStartDate('');
    setEndDate('');
    setCurrentPage(1);
  };

  const toggleOne = (id) => {
    if (!canDelete || isDeleting) return;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (!canDelete || isDeleting) return;
    setSelectedIds(allSelected ? [] : deletableFilteredRows.map((row) => row.id));
  };

  const handleDeleteRows = async (targetIds, singleRow = null) => {
    if (!canDelete || isDeleting || !targetIds.length) return;
    setDeleteError('');

    const message = singleRow
      ? `ต้องการลบรายการ "${singleRow.typeLabel}" ของ ${getUser(singleRow.user_id)?.fullname || singleRow.user_id} วันที่ ${formatCycleDateDMY(singleRow.date_start)} ใช่หรือไม่?\nระบบจะคืนคะแนน ${formatScoreNumber(singleRow.deduction)} คะแนนให้อัตโนมัติ`
      : `ต้องการลบรายการบันทึกมาสาย/ขาดงาน/ใบเตือนที่เลือกจำนวน ${targetIds.length} รายการถาวรใช่หรือไม่?\nระบบจะคำนวณคะแนนพนักงานใหม่ทันที และไม่สามารถกู้คืนได้`;

    const confirmed = await showConfirm(message, {
      title: singleRow ? 'ยืนยันลบรายการ' : 'ยืนยันลบรายการที่เลือก',
      confirmText: 'ยืนยันลบถาวร'
    });
    if (!confirmed) return;

    setIsDeleting(true);
    const deletedIds = [];
    const failedMessages = [];
    try {
      for (const id of targetIds) {
        try {
          await api.deleteDisciplineRecord(id);
          deletedIds.push(id);
        } catch (err) {
          failedMessages.push(err?.message || `ลบรายการ ${id} ไม่สำเร็จ`);
        }
      }

      if (deletedIds.length > 0 && typeof setDisciplineRecords === 'function') {
        const deletedSet = new Set(deletedIds);
        setDisciplineRecords((prev) => prev.filter((rec) => !deletedSet.has(rec.id)));
        setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
        if (viewingRow && deletedSet.has(viewingRow.id)) setViewingRow(null);
      }

      setIsDeleting(false);

      if (failedMessages.length > 0) {
        setDeleteError(`ลบสำเร็จ ${deletedIds.length} รายการ, ไม่สำเร็จ ${failedMessages.length} รายการ: ${failedMessages[0]}`);
      } else {
        await showAlert(`ลบ ${deletedIds.length} รายการเรียบร้อยแล้ว พร้อมคำนวณคะแนนพนักงานใหม่แล้วค่ะ`, {
          type: 'success',
          title: 'ลบรายการสำเร็จ'
        });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExport = () => {
    const detailData = buildDisciplineExportDetailRows(filteredRows, users, agencies, departments);
    const summaryData = buildDisciplineExportSummaryRows(
      filteredRows,
      users,
      agencies,
      departments,
      requests,
      disciplineRecords,
      holidays,
      currentCycle
    );

    let fileName = 'รายงานขาด_มาสาย_ใบเตือน';
    if (startDate && endDate) {
      fileName += `_${startDate.split('-').reverse().join('-')}_ถึง_${endDate.split('-').reverse().join('-')}`;
    } else if (startDate) {
      fileName += `_ตั้งแต่_${startDate.split('-').reverse().join('-')}`;
    } else if (endDate) {
      fileName += `_ถึง_${endDate.split('-').reverse().join('-')}`;
    } else {
      fileName += '_ทั้งหมด';
    }
    fileName += '.xlsx';

    const workbook = XLSX.utils.book_new();
    const detailSheet = XLSX.utils.json_to_sheet(
      detailData.length > 0
        ? detailData
        : [{ 'หมายเหตุ': 'ไม่มีข้อมูลตามตัวกรองที่เลือก' }]
    );
    detailSheet['!cols'] = computeExcelColWidths(detailData.length > 0 ? detailData : [{ 'หมายเหตุ': 'ไม่มีข้อมูลตามตัวกรองที่เลือก' }]);
    XLSX.utils.book_append_sheet(workbook, detailSheet, 'รายงานขาด มาสาย ใบเตือน');

    if (summaryData.length > 0) {
      const summarySheet = XLSX.utils.json_to_sheet(summaryData);
      summarySheet['!cols'] = computeExcelColWidths(summaryData);
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'สรุปขาด มาสาย ใบเตือน');
    }

    downloadCenteredWorkbook(XLSX, workbook, fileName);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="glass-card-clean rounded-2xl p-4 sm:p-5 border border-[var(--card-border)]">
          <p className="text-xs text-[var(--text-muted)]">รายการทั้งหมด</p>
          <p className="text-3xl font-extrabold text-[var(--text-main)] mt-1 tabular-nums">{summary.total}</p>
        </div>
        <div className="glass-card-clean rounded-2xl p-4 sm:p-5 border border-amber-500/30 bg-amber-500/5">
          <p className="text-xs text-amber-600 dark:text-amber-400">มาสาย (วัน)</p>
          <p className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{summary.late}</p>
        </div>
        <div className="glass-card-clean rounded-2xl p-4 sm:p-5 border border-rose-500/30 bg-rose-500/5">
          <p className="text-xs text-rose-600 dark:text-rose-400">ขาดงาน (วัน)</p>
          <p className="text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{formatScoreNumber(summary.absentDays)}</p>
        </div>
        <div className="glass-card-clean rounded-2xl p-4 sm:p-5 border border-orange-500/30 bg-orange-500/5">
          <p className="text-xs text-orange-600 dark:text-orange-400">ใบเตือน (ใบ)</p>
          <p className="text-3xl font-extrabold text-orange-600 dark:text-orange-400 mt-1 tabular-nums">{summary.warnings}</p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            วาจา {summary.verbal} • ลายลักษณ์ฯ {summary.written}
          </p>
        </div>
        <div className="glass-card-clean rounded-2xl p-4 sm:p-5 border border-red-500/30 bg-red-500/5">
          <p className="text-xs text-red-600 dark:text-red-400">พักงาน (ครั้ง)</p>
          <p className="text-3xl font-extrabold text-red-600 dark:text-red-400 mt-1 tabular-nums">{summary.suspensions}</p>
        </div>
      </div>

      {/* Report Table Card */}
      <div className="bg-white dark:bg-[var(--card-bg)] rounded-3xl border border-slate-200 dark:border-[var(--card-border)] overflow-hidden shadow-sm">
        {/* Filters Header */}
        <div className="p-4 border-b border-slate-200 dark:border-[var(--card-border)] bg-slate-50/50 dark:bg-slate-800/30 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3">
          <div>
            <h3 className="font-bold text-[var(--text-main)] flex items-center gap-2 whitespace-nowrap">
              <FileWarning className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>รายงานข้อมูลขาด มาสาย และใบเตือน</span>
            </h3>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              แสดง {filteredRows.length} รายการ (รวมรายการที่บันทึกโดย SuperAdmin และใบลาขาดงาน/พักงานที่อนุมัติแล้วไม่ซ้ำกัน)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
            <div className="relative flex-1 min-w-[200px] sm:min-w-[220px]">
              <label htmlFor="disc-report-search" className="sr-only">ค้นหาข้อมูล</label>
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden="true" />
              <input
                id="disc-report-search"
                type="search"
                placeholder="ค้นหาชื่อ, รหัส, ประเภท, เหตุผล..."
                value={searchTerm}
                disabled={isDeleting}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-slate-100 dark:bg-slate-800/60 border border-transparent focus:border-emerald-500 rounded-lg text-sm text-[var(--text-main)] focus:ring-2 focus:ring-emerald-500/30 outline-none"
              />
            </div>

            <div>
              <label htmlFor="disc-report-type" className="sr-only">กรองประเภท</label>
              <select
                id="disc-report-type"
                value={typeFilter}
                disabled={isDeleting}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="min-h-[40px] px-3 py-2 bg-slate-100 dark:bg-slate-800/60 border border-transparent focus:border-emerald-500 rounded-lg text-sm text-[var(--text-main)] focus:ring-2 focus:ring-emerald-500/30 outline-none"
              >
                <option value="all">ทุกประเภท</option>
                {DISCIPLINE_RECORD_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="disc-report-start" className="sr-only">ตั้งแต่วันที่</label>
              <input
                id="disc-report-start"
                type="date"
                value={startDate}
                disabled={isDeleting}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[40px] px-3 py-2 bg-slate-100 dark:bg-slate-800/60 border border-transparent focus:border-emerald-500 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/30 outline-none text-[var(--text-main)] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="disc-report-end" className="sr-only">ถึงวันที่</label>
              <input
                id="disc-report-end"
                type="date"
                value={endDate}
                disabled={isDeleting}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-[40px] px-3 py-2 bg-slate-100 dark:bg-slate-800/60 border border-transparent focus:border-emerald-500 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/30 outline-none text-[var(--text-main)] tabular-nums"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                aria-label="ล้างตัวกรอง"
                title="ล้างตัวกรองทั้งหมด"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => handleDeleteRows(visibleSelectedIds)}
                disabled={isDeleting || !visibleSelectedIds.length}
                className="min-h-[40px] px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{isDeleting ? 'กำลังลบ...' : `ลบรายการที่เลือก (${visibleSelectedIds.length})`}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExport}
              className="min-h-[40px] px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {canDelete && (
          <div className="px-4 py-2.5 text-xs sm:text-sm text-[var(--text-muted)] border-b border-slate-200 dark:border-[var(--card-border)] flex flex-wrap items-center justify-between gap-2">
            <span className="tabular-nums">
              เลือก {visibleSelectedIds.length} จาก {deletableFilteredRows.length} รายการที่ลบได้ — รายการที่มาจากใบลาจัดการลบได้ที่เมนูรายงานการลา
            </span>
            <label className="md:hidden flex items-center gap-2 min-h-[40px] cursor-pointer">
              <input
                ref={mobileSelectAllRef}
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                disabled={isDeleting || !deletableFilteredRows.length}
                className="w-5 h-5 accent-blue-600"
              />
              <span>เลือกทั้งหมดตามตัวกรอง</span>
            </label>
          </div>
        )}

        {deleteError && (
          <p role="alert" className="p-4 text-sm font-semibold text-rose-600 dark:text-rose-400 border-b border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20">
            {deleteError}
          </p>
        )}

        {/* Mobile Card View */}
        <div className="md:hidden flex flex-col gap-3 p-4 bg-slate-50/30 dark:bg-slate-900/10">
          {displayedRows.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">ไม่พบข้อมูลตามตัวกรองที่เลือก</div>
          ) : (
            displayedRows.map((row) => {
              const user = getUser(row.user_id);
              return (
                <div
                  key={row.id}
                  className="bg-white dark:bg-[var(--card-bg)] rounded-2xl p-4 border border-[var(--card-border)] shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {canDelete && row.canDelete && (
                        <input
                          type="checkbox"
                          checked={selectedSet.has(row.id)}
                          onChange={() => toggleOne(row.id)}
                          disabled={isDeleting}
                          aria-label={`เลือกรายการ ${row.typeLabel} ของ ${user?.fullname || row.user_id}`}
                          className="w-5 h-5 accent-blue-600 shrink-0"
                        />
                      )}
                      <img
                        src={user?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullname || row.user_id)}&background=random`}
                        alt={user?.fullname || row.user_id}
                        width="64"
                        height="64"
                        className="w-16 h-16 rounded-full object-cover ring-2 ring-blue-500/20 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-[15px] text-[var(--text-main)] truncate">{user?.fullname || row.user_id}</div>
                        <div className="text-xs text-[var(--text-muted)] truncate">
                          {user?.employee_id ? `รหัส ${user.employee_id} • ` : ''}{getAgencyName(user)} | {getDeptName(user)}
                        </div>
                      </div>
                    </div>
                    <span className="text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                      -{formatScoreNumber(row.deduction)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`px-2.5 py-1 text-xs font-bold rounded-md border ${row.badgeClass}`}>
                      {row.typeLabel}
                    </span>
                    {row.source === 'leave_request' && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)] border border-slate-200 dark:border-slate-700">
                        จากใบลา {row.recordId}
                      </span>
                    )}
                    {row.late_time && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {row.late_time} น.
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-slate-100 dark:border-slate-700/50 text-sm tabular-nums">
                    <div>
                      <span className="text-[var(--text-muted)]">วันที่: </span>
                      <strong className="text-[var(--text-main)]">
                        {formatCycleDateDMY(row.date_start)}
                        {row.date_end && row.date_end !== row.date_start ? ` - ${formatCycleDateDMY(row.date_end)}` : ''}
                      </strong>
                    </div>
                    <span className="font-bold text-[var(--text-main)]">
                      {formatScoreNumber(row.quantity)} {row.unit}{row.periodLabel ? ` (${row.periodLabel})` : ''}
                    </span>
                  </div>

                  {row.note && (
                    <p className="text-sm text-[var(--text-muted)] line-clamp-2 break-words">
                      <span className="font-bold text-[var(--text-main)]">เหตุผล: </span>{row.note}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      {row.attachment_url && (
                        <a
                          href={row.attachment_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 text-xs font-bold"
                        >
                          <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>เอกสารแนบ</span>
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewingRow(row)}
                        aria-label="ดูรายละเอียด"
                        className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ดู</span>
                      </button>
                      {canDelete && row.canDelete && (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDeleteRows([row.id], row)}
                          aria-label="ลบรายการ"
                          className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ลบ</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 text-sm font-bold text-[var(--text-main)] border-b border-slate-200 dark:border-[var(--card-border)]">
                {canDelete && (
                  <th className="py-3.5 px-4 w-12 text-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={isDeleting || !deletableFilteredRows.length}
                      aria-label="เลือกทั้งหมดที่ลบได้ตามตัวกรอง"
                      className="w-4 h-4 accent-blue-600 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-3.5 pr-4 pl-[92px]">พนักงาน</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">รหัสพนักงาน</th>
                <th className="py-3.5 px-3 text-center">ประเภท</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">วันที่เริ่ม - สิ้นสุด</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">เวลา / จำนวน</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">หักคะแนน</th>
                <th className="py-3.5 px-4">รายละเอียด / เหตุผล</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">เอกสารแนบ</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--card-border)]">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={canDelete ? 10 : 9} className="py-12 text-center text-[var(--text-muted)]">
                    ไม่พบข้อมูลตามตัวกรองที่เลือก
                  </td>
                </tr>
              ) : (
                displayedRows.map((row) => {
                  const user = getUser(row.user_id);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20 transition-colors">
                      {canDelete && (
                        <td className="py-3 px-4 text-center">
                          {row.canDelete ? (
                            <input
                              type="checkbox"
                              checked={selectedSet.has(row.id)}
                              onChange={() => toggleOne(row.id)}
                              disabled={isDeleting}
                              aria-label={`เลือกรายการ ${row.typeLabel} ของ ${user?.fullname || row.user_id}`}
                              className="w-4 h-4 accent-blue-600 cursor-pointer"
                            />
                          ) : (
                            <span
                              title={`รายการจากใบลา ${row.recordId} จัดการได้ที่เมนูรายงานการลา`}
                              className="inline-flex items-center justify-center text-slate-400"
                            >
                              <Info className="w-4 h-4" aria-hidden="true" />
                            </span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={user?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullname || row.user_id)}&background=random`}
                            alt={user?.fullname || row.user_id}
                            width="64"
                            height="64"
                            className="w-16 h-16 rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--text-main)] text-[15px] whitespace-nowrap">{user?.fullname || row.user_id}</div>
                            <div className="text-xs text-[var(--text-muted)] whitespace-nowrap">
                              {getAgencyName(user)} | {getDeptName(user)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center text-[15px] font-bold tabular-nums text-[var(--text-main)]">
                        {user?.employee_id || '-'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className={`px-3 py-1 text-xs font-bold rounded-md border whitespace-nowrap ${row.badgeClass}`}>
                            {row.typeLabel}
                          </span>
                          {row.source === 'leave_request' && (
                            <span className="text-[11px] font-mono text-[var(--text-muted)]">
                              จากใบลา {row.recordId}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center text-sm tabular-nums whitespace-nowrap">
                        <div className="font-bold text-[var(--text-main)]">{formatCycleDateDMY(row.date_start)}</div>
                        {row.date_end && row.date_end !== row.date_start && (
                          <>
                            <div className="text-xs text-[var(--text-muted)]">ถึง</div>
                            <div className="font-bold text-[var(--text-main)]">{formatCycleDateDMY(row.date_end)}</div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center text-sm tabular-nums whitespace-nowrap">
                        {row.late_time ? (
                          <span className="font-bold text-amber-700 dark:text-amber-300">{row.late_time} น.</span>
                        ) : (
                          <span className="font-bold text-[var(--text-main)]">
                            {formatScoreNumber(row.quantity)} {row.unit}{row.periodLabel ? ` (${row.periodLabel})` : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                        -{formatScoreNumber(row.deduction)}
                      </td>
                      <td className="py-3 px-4 text-sm text-[var(--text-muted)] max-w-[240px] truncate" title={row.note}>
                        {row.note || '-'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {row.attachment_url ? (
                          <a
                            href={row.attachment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={row.attachment_name || 'ดูเอกสารแนบ'}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors whitespace-nowrap"
                          >
                            <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>ดูไฟล์</span>
                          </a>
                        ) : (
                          <span className="text-slate-400 text-sm">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingRow(row)}
                            title="ดูรายละเอียด"
                            aria-label="ดูรายละเอียด"
                            className="p-2 text-blue-600 bg-blue-100 dark:bg-blue-500/20 hover:bg-blue-200 dark:hover:bg-blue-500/40 rounded-lg transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {canDelete && row.canDelete && (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteRows([row.id], row)}
                              title="ลบรายการ"
                              aria-label="ลบรายการ"
                              className="p-2 text-rose-600 bg-rose-100 dark:bg-rose-500/20 hover:bg-rose-200 dark:hover:bg-rose-500/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredRows.length > 0 && (
          <div className="p-4 border-t border-slate-200 dark:border-[var(--card-border)] bg-slate-50/50 dark:bg-[var(--card-bg)] flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              แสดง {startIndex + 1} ถึง {Math.min(startIndex + itemsPerPage, filteredRows.length)} จากทั้งหมด {filteredRows.length} รายการ
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safeCurrentPage === 1}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-lg text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-[var(--text-main)] cursor-pointer disabled:cursor-not-allowed"
              >
                ย้อนกลับ
              </button>
              <span className="text-sm font-bold px-2 text-[var(--text-main)] tabular-nums">
                หน้า {safeCurrentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safeCurrentPage === totalPages}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-lg text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-[var(--text-main)] cursor-pointer disabled:cursor-not-allowed"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal (iOS Safari Ready + Portal) */}
      {viewingRow && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start md:items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="disc-report-detail-title"
          onMouseDown={(e) => {
            backdropMouseDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const startedOnBackdrop = backdropMouseDownRef.current;
            backdropMouseDownRef.current = false;
            if (startedOnBackdrop && e.target === e.currentTarget) {
              setViewingRow(null);
            }
          }}
        >
          <div
            className="bg-slate-50 dark:bg-slate-900 w-full max-w-2xl rounded-[2rem] flex flex-col overflow-hidden max-h-[calc(100svh-1.5rem)] md:max-h-[85dvh] min-h-0 shadow-2xl border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${viewingRow.badgeClass}`}>
                  <FileWarning className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h4 id="disc-report-detail-title" className="text-sm md:text-base lg:text-lg font-bold text-[var(--text-main)] truncate leading-tight">
                    รายละเอียดรายการ: {viewingRow.typeLabel}
                  </h4>
                  <p className="text-[11px] sm:text-xs text-[var(--text-muted)] mt-0.5 truncate">{viewingRow.sourceLabel}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setViewingRow(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 sm:p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar space-y-5 text-sm bg-slate-50 dark:bg-slate-900">
              {/* Top 2-Column Summary Card (matching LeaveDetailsModal) */}
              {(() => {
                const user = getUser(viewingRow.user_id);
                return (
                  <div className="rounded-3xl bg-white dark:bg-[var(--card-bg)] border border-slate-200 dark:border-[var(--card-border)] shadow-sm overflow-hidden">
                    <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-slate-100 dark:border-slate-800">
                      {/* Left col: Large circular avatar + employee info */}
                      <div className="p-5 sm:p-6 flex flex-col items-center sm:items-start text-center sm:text-left">
                        <img
                          src={user?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullname || viewingRow.user_id)}&background=random`}
                          alt={user?.fullname || viewingRow.user_id}
                          width="112"
                          height="112"
                          className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-full border-2 border-slate-100 dark:border-slate-800 shadow-sm mb-3 sm:mb-4 object-cover"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullname || viewingRow.user_id)}&background=random`;
                          }}
                        />
                        <h5 className="text-base sm:text-lg font-extrabold text-[var(--text-main)] truncate max-w-full">
                          {user?.fullname || viewingRow.user_id}
                        </h5>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] truncate max-w-full mt-0.5">
                          {user?.employee_id ? `รหัส ${user.employee_id} • ` : ''}{getAgencyName(user)} | {getDeptName(user)}
                        </p>
                      </div>

                      {/* Right col: Record type + date range + quantity/time */}
                      <div className="p-5 sm:p-6 flex flex-col justify-center border-t sm:border-t-0 sm:border-l border-slate-100 dark:border-slate-800 space-y-4">
                        <div>
                          <div className="text-xs font-bold text-[var(--text-muted)] mb-1.5">ประเภทรายการ</div>
                          <span className={`inline-flex items-center px-3 py-1 text-xs sm:text-sm font-bold rounded-full border ${viewingRow.badgeClass}`}>
                            {viewingRow.typeLabel}
                          </span>
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[var(--text-muted)] mb-1">
                            {viewingRow.late_time ? 'วันที่ & เวลามาสาย' : 'ช่วงวันที่'}
                          </div>
                          <div className="font-bold text-[var(--text-main)] text-sm sm:text-base tabular-nums">
                            {formatCycleDateDMY(viewingRow.date_start)}
                            {viewingRow.date_end && viewingRow.date_end !== viewingRow.date_start
                              ? ` ถึง ${formatCycleDateDMY(viewingRow.date_end)}`
                              : ''}
                          </div>
                          <div className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 font-medium tabular-nums">
                            {viewingRow.late_time
                              ? `เวลามาสาย ${viewingRow.late_time} น.`
                              : `จำนวน ${formatScoreNumber(viewingRow.quantity)} ${viewingRow.unit}${viewingRow.periodLabel ? ` (${viewingRow.periodLabel})` : ''}`}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom deduction bar */}
                    <div className="px-5 py-4 sm:px-6 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/20">
                      <span className="text-sm font-bold text-[var(--text-main)]">คะแนนที่ถูกหัก</span>
                      <span className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 tabular-nums">
                        -{formatScoreNumber(viewingRow.deduction)} <span className="text-sm font-bold text-[var(--text-main)]">คะแนน</span>
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Reason / Details */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-[var(--card-border)] shadow-sm space-y-2">
                <div className="text-xs sm:text-sm font-bold text-[var(--text-muted)]">รายละเอียด / เหตุผล</div>
                <p className="text-sm sm:text-base text-[var(--text-main)] font-medium leading-relaxed whitespace-pre-wrap break-words">
                  {viewingRow.note || '-'}
                </p>
              </div>

              {/* Attachment with Inline Image Preview */}
              {viewingRow.attachment_url && (() => {
                const urlLower = String(viewingRow.attachment_url).toLowerCase();
                const nameLower = String(viewingRow.attachment_name || '').toLowerCase();
                const isImg = /\.(jpg|jpeg|png|webp|gif|bmp)(\?|$)/i.test(urlLower) ||
                  /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(nameLower) ||
                  urlLower.startsWith('data:image/');

                return (
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-[var(--card-border)] shadow-sm space-y-3">
                    <div className="text-xs sm:text-sm font-bold text-[var(--text-muted)] flex items-center gap-1.5">
                      <Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>เอกสารแนบ (1)</span>
                    </div>
                    {isImg && (
                      <a
                        href={viewingRow.attachment_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-blue-400 transition-colors"
                      >
                        <img
                          src={viewingRow.attachment_url}
                          alt={viewingRow.attachment_name || 'เอกสารแนบ'}
                          className="w-full max-h-[420px] object-contain mx-auto"
                        />
                      </a>
                    )}
                    <a
                      href={viewingRow.attachment_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors max-w-full"
                    >
                      <Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{viewingRow.attachment_name || 'เปิดดูเอกสารแนบ'}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingRow(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
