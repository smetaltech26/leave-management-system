import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Luggage,
  Search,
  Download,
  RotateCcw,
  Users,
  CalendarCheck,
  Clock,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { formatScoreNumber } from '../lib/attendanceScoreUtils';
import { formatDateDMY } from '../lib/leaveTypeUtils';
import {
  getAvailableAnnualLeaveYears,
  buildRemainingAnnualLeaveRows,
  selectExportAnnualLeaveRows,
  buildRemainingAnnualLeaveExportRows,
  buildRemainingAnnualLeaveDeptSummaryRows,
  computeExcelColWidths
} from '../lib/annualLeaveReportExport';
import { downloadCenteredWorkbook } from '../lib/reportExport';

const compareEmployeeId = (a, b) => {
  const idA = String(a || '').trim();
  const idB = String(b || '').trim();
  if (!idA && !idB) return 0;
  if (!idA) return 1;
  if (!idB) return -1;
  const numA = Number(idA.replace(/\D/g, ''));
  const numB = Number(idB.replace(/\D/g, ''));
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
    return numA - numB;
  }
  return idA.localeCompare(idB, 'th');
};

const getAvatarFallback = (name) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=10b981&color=ffffff`;

export default function AnnualLeaveReportPage({
  users = [],
  userPolicies = [],
  requests = [],
  agencies = [],
  departments = []
}) {
  const availableYears = useMemo(
    () => getAvailableAnnualLeaveYears(userPolicies),
    [userPolicies]
  );

  const [selectedYear, setSelectedYear] = useState(() => availableYears[0]);
  const [searchTerm, setSearchTerm] = useState('');
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [sortBy, setSortBy] = useState('remaining_desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedUserIds, setSelectedUserIds] = useState([]);

  const selectAllRef = useRef(null);
  const mobileSelectAllRef = useRef(null);

  useEffect(() => {
    if (!availableYears.includes(Number(selectedYear))) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  const reportData = useMemo(
    () =>
      buildRemainingAnnualLeaveRows({
        users,
        userPolicies,
        requests,
        agencies,
        departments,
        year: selectedYear
      }),
    [users, userPolicies, requests, agencies, departments, selectedYear]
  );

  const agencyOptions = useMemo(() => {
    const names = new Set(reportData.rows.map((r) => r.agencyName).filter(Boolean));
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'th'));
  }, [reportData.rows]);

  const deptOptions = useMemo(() => {
    const names = new Set(
      reportData.rows
        .filter((r) => agencyFilter === 'all' || r.agencyName === agencyFilter)
        .map((r) => r.departmentName)
        .filter(Boolean)
    );
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'th'));
  }, [reportData.rows, agencyFilter]);

  useEffect(() => {
    if (deptFilter !== 'all' && !deptOptions.includes(deptFilter)) {
      setDeptFilter('all');
    }
  }, [deptOptions, deptFilter]);

  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const filtered = reportData.rows.filter((row) => {
      if (agencyFilter !== 'all' && row.agencyName !== agencyFilter) return false;
      if (deptFilter !== 'all' && row.departmentName !== deptFilter) return false;
      if (!term) return true;
      return (
        row.fullname.toLowerCase().includes(term) ||
        row.employeeId.toLowerCase().includes(term) ||
        row.userId.toLowerCase().includes(term) ||
        row.agencyName.toLowerCase().includes(term) ||
        row.departmentName.toLowerCase().includes(term)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'remaining_asc') {
        if (a.remainingDays !== b.remainingDays) return a.remainingDays - b.remainingDays;
        return compareEmployeeId(a.employeeId, b.employeeId);
      }
      if (sortBy === 'employee_id') {
        const cmp = compareEmployeeId(a.employeeId, b.employeeId);
        if (cmp !== 0) return cmp;
        return a.fullname.localeCompare(b.fullname, 'th');
      }
      // Default: remaining_desc
      if (b.remainingDays !== a.remainingDays) return b.remainingDays - a.remainingDays;
      return compareEmployeeId(a.employeeId, b.employeeId);
    });

    return sorted;
  }, [reportData.rows, searchTerm, agencyFilter, deptFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, agencyFilter, deptFilter, sortBy, selectedYear]);

  useEffect(() => {
    setSelectedUserIds([]);
  }, [selectedYear]);

  const visibleSelectedIds = useMemo(() => {
    const allowed = new Set(filteredRows.map((r) => r.userId));
    return selectedUserIds.filter((id) => allowed.has(id));
  }, [selectedUserIds, filteredRows]);

  const selectedSet = useMemo(() => new Set(visibleSelectedIds), [visibleSelectedIds]);
  const allSelected = filteredRows.length > 0 && visibleSelectedIds.length === filteredRows.length;

  useEffect(() => {
    [selectAllRef, mobileSelectAllRef].forEach((ref) => {
      if (ref.current) {
        ref.current.indeterminate = visibleSelectedIds.length > 0 && !allSelected;
      }
    });
  }, [visibleSelectedIds.length, allSelected]);

  const toggleOne = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const toggleAll = () => {
    setSelectedUserIds(allSelected ? [] : filteredRows.map((r) => r.userId));
  };

  const stats = useMemo(() => {
    return filteredRows.reduce(
      (acc, row) => {
        acc.totalMax += row.maxDays;
        acc.totalUsed += row.usedDays;
        acc.totalPending += row.pendingUsedDays;
        acc.totalRemaining += row.remainingDays;
        return acc;
      },
      { totalMax: 0, totalUsed: 0, totalPending: 0, totalRemaining: 0 }
    );
  }, [filteredRows]);

  const itemsPerPage = 20;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const displayedRows = filteredRows.slice(startIndex, startIndex + itemsPerPage);

  const hasActiveFilters = Boolean(searchTerm.trim() || agencyFilter !== 'all' || deptFilter !== 'all' || sortBy !== 'remaining_desc');

  const handleResetFilters = () => {
    setSearchTerm('');
    setAgencyFilter('all');
    setDeptFilter('all');
    setSortBy('remaining_desc');
    setCurrentPage(1);
  };

  const handleExport = () => {
    const targetRows = selectExportAnnualLeaveRows(filteredRows, visibleSelectedIds);
    if (targetRows.length === 0) return;

    const detailRows = buildRemainingAnnualLeaveExportRows(targetRows);
    const summaryRows = buildRemainingAnnualLeaveDeptSummaryRows(targetRows);

    const workbook = XLSX.utils.book_new();
    const detailSheet = XLSX.utils.json_to_sheet(detailRows);
    detailSheet['!cols'] = computeExcelColWidths(detailRows);
    XLSX.utils.book_append_sheet(workbook, detailSheet, 'รายงานพักร้อนคงเหลือ');

    if (summaryRows.length > 0) {
      const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
      summarySheet['!cols'] = computeExcelColWidths(summaryRows);
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'สรุปตามแผนก');
    }

    const fileName =
      visibleSelectedIds.length > 0
        ? `รายงานพักร้อนคงเหลือ_ปี${reportData.year}_เลือก${targetRows.length}คน.xlsx`
        : `รายงานพักร้อนคงเหลือ_ปี${reportData.year}.xlsx`;
    downloadCenteredWorkbook(XLSX, workbook, fileName);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold text-[var(--text-main)] flex items-center gap-2.5 tracking-tight">
            <Luggage className="w-6 h-6 text-amber-500 shrink-0" aria-hidden="true" />
            <span>รายงานพักร้อนคงเหลือ</span>
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            แสดงเฉพาะพนักงานที่ยังใช้วันลาพักร้อนตามโควตาไม่หมด ประจำปี {reportData.year}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={filteredRows.length === 0}
          className="self-start sm:self-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>
            {visibleSelectedIds.length > 0
              ? `Export ที่เลือก (${visibleSelectedIds.length} คน)`
              : `Export Excel (${filteredRows.length} คน)`}
          </span>
        </button>
      </div>

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card-clean rounded-2xl p-5 border border-[var(--card-border)]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <Users className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
            <span>พนักงานที่เหลือวันพักร้อน</span>
          </div>
          <p className="text-3xl font-extrabold text-[var(--text-main)] mt-1.5 tabular-nums">
            {filteredRows.length.toLocaleString()} <span className="text-sm font-semibold text-[var(--text-muted)]">คน</span>
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            จากทั้งหมด {reportData.totalWithQuotaCount.toLocaleString()} คนที่มีสิทธิ์ปี {reportData.year}
          </p>
        </div>

        <div className="glass-card-clean rounded-2xl p-5 border border-emerald-500/30 bg-emerald-500/5">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Luggage className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>วันพักร้อนคงเหลือรวม</span>
          </div>
          <p className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
            {formatScoreNumber(stats.totalRemaining)} <span className="text-sm font-semibold">วัน</span>
          </p>
          <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 mt-1">ตามตัวกรองปัจจุบัน</p>
        </div>

        <div className="glass-card-clean rounded-2xl p-5 border border-amber-500/30 bg-amber-500/5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
            <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>สิทธิ์พักร้อนรวม</span>
          </div>
          <p className="text-3xl font-extrabold text-amber-700 dark:text-amber-400 mt-1.5 tabular-nums">
            {formatScoreNumber(stats.totalMax)} <span className="text-sm font-semibold">วัน</span>
          </p>
          <p className="text-xs text-amber-700/80 dark:text-amber-400/80 mt-1">เฉพาะกลุ่มที่ยังเหลือสิทธิ์</p>
        </div>

        <div className="glass-card-clean rounded-2xl p-5 border border-sky-500/30 bg-sky-500/5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ใช้ไปแล้วรวม</span>
          </div>
          <p className="text-3xl font-extrabold text-sky-700 dark:text-sky-400 mt-1.5 tabular-nums">
            {formatScoreNumber(stats.totalUsed)} <span className="text-sm font-semibold">วัน</span>
          </p>
          <p className="text-xs text-sky-700/80 dark:text-sky-400/80 mt-1 tabular-nums">
            {stats.totalPending > 0
              ? `รวมรออนุมัติ ${formatScoreNumber(stats.totalPending)} วัน`
              : 'ไม่มีรายการรออนุมัติ'}
          </p>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white dark:bg-[var(--card-bg)] rounded-3xl border border-slate-200 dark:border-[var(--card-border)] overflow-hidden shadow-sm">
        {/* Filters Toolbar */}
        <div className="p-4 border-b border-slate-200 dark:border-[var(--card-border)] bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <label htmlFor="annual-report-search" className="sr-only">
                ค้นหาพนักงาน
              </label>
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="annual-report-search"
                type="text"
                placeholder="ค้นหาชื่อ, รหัสพนักงาน, UID, แผนก..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 min-h-[42px] bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div>
                <label htmlFor="annual-report-year" className="sr-only">ปีโควตา</label>
                <select
                  id="annual-report-year"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="px-3 py-2.5 min-h-[42px] bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>ปี {yr}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="annual-report-agency" className="sr-only">หน่วยงาน</label>
                <select
                  id="annual-report-agency"
                  value={agencyFilter}
                  onChange={(e) => setAgencyFilter(e.target.value)}
                  className="px-3 py-2.5 min-h-[42px] bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">ทุกหน่วยงาน</option>
                  {agencyOptions.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="annual-report-dept" className="sr-only">ฝ่าย/แผนก</label>
                <select
                  id="annual-report-dept"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="px-3 py-2.5 min-h-[42px] bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">ทุกฝ่าย/แผนก</option>
                  {deptOptions.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="annual-report-sort" className="sr-only">เรียงลำดับ</label>
                <select
                  id="annual-report-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="px-3 py-2.5 min-h-[42px] bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="remaining_desc">คงเหลือมาก → น้อย</option>
                  <option value="remaining_asc">คงเหลือน้อย → มาก</option>
                  <option value="employee_id">เรียงตามรหัสพนักงาน</option>
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>ล้างตัวกรอง</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Selection Status Strip */}
        <div className="px-4 py-3 text-xs sm:text-sm text-[var(--text-muted)] border-b border-slate-200 dark:border-[var(--card-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="tabular-nums">
              เลือก <strong className="text-[var(--text-main)]">{visibleSelectedIds.length}</strong> จาก{' '}
              <strong className="text-[var(--text-main)]">{filteredRows.length}</strong> คน — หากไม่ได้ติ๊กเลือกจะ Export ทั้งหมดตามตัวกรอง (เลือกทั้งหมดครอบคลุมทุกหน้า)
            </span>
            {visibleSelectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedUserIds([])}
                className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                ล้างที่เลือก
              </button>
            )}
          </div>
          <label className="md:hidden inline-flex items-center gap-2.5 min-h-[40px] font-semibold text-[var(--text-main)] cursor-pointer">
            <input
              ref={mobileSelectAllRef}
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              disabled={filteredRows.length === 0}
              className="w-5 h-5 accent-emerald-600 cursor-pointer"
            />
            <span>เลือกทั้งหมดตามตัวกรอง</span>
          </label>
        </div>

        {/* Desktop Table */}
        <div className="overflow-x-auto hidden md:block">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 text-[var(--text-main)] border-b border-slate-200 dark:border-[var(--card-border)] text-sm">
                <th className="py-4 pl-4 pr-2 w-12 text-center">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={filteredRows.length === 0}
                    aria-label="เลือกพนักงานทั้งหมดตามตัวกรอง"
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                </th>
                <th className="py-4 pr-4 pl-[92px] font-bold">พนักงาน</th>
                <th className="py-4 px-4 font-bold text-center whitespace-nowrap">รหัสพนักงาน</th>
                <th className="py-4 px-4 font-bold text-center whitespace-nowrap">สิทธิ์พักร้อน</th>
                <th className="py-4 px-4 font-bold text-center whitespace-nowrap">ใช้ไปแล้ว</th>
                <th className="py-4 px-4 font-bold text-center whitespace-nowrap">พักร้อนคงเหลือ</th>
                <th className="py-4 px-4 font-bold w-56">สัดส่วนการใช้สิทธิ์</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--card-border)]">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm font-semibold text-[var(--text-muted)]">
                    ไม่พบพนักงานที่เหลือวันพักร้อนตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                displayedRows.map((row) => {
                  const isSelected = selectedSet.has(row.userId);
                  return (
                  <tr
                    key={row.userId}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/20'
                    }`}
                  >
                    <td className="py-3.5 pl-4 pr-2 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleOne(row.userId)}
                        aria-label={`เลือก ${row.fullname}`}
                        className="w-4 h-4 accent-emerald-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3.5">
                        <img
                          src={row.avatarUrl || getAvatarFallback(row.fullname)}
                          alt=""
                          className="w-16 h-16 rounded-full object-cover border-2 border-slate-100 dark:border-slate-800 shadow-sm shrink-0"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = getAvatarFallback(row.fullname);
                          }}
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-[15px] text-[var(--text-main)] truncate">
                            {row.fullname}
                          </div>
                          <div className="text-sm text-[var(--text-muted)] mt-0.5 truncate">
                            {row.agencyName} | {row.departmentName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center text-sm font-bold text-[var(--text-main)] tabular-nums">
                      {row.employeeId || '-'}
                    </td>
                    <td className="py-3.5 px-4 text-center text-sm font-semibold text-[var(--text-main)] tabular-nums">
                      {formatScoreNumber(row.maxDays)} วัน
                    </td>
                    <td className="py-3.5 px-4 text-center text-sm tabular-nums">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {formatScoreNumber(row.usedDays)} วัน
                      </span>
                      {row.pendingUsedDays > 0 && (
                        <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                          (รออนุมัติ {formatScoreNumber(row.pendingUsedDays)})
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-base font-extrabold bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30 tabular-nums">
                        {formatScoreNumber(row.remainingDays)} วัน
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                          <span>ใช้ไป {row.usagePercent}%</span>
                          <span>เหลือ {100 - row.usagePercent}%</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-[width] duration-300"
                            style={{ width: `${row.usagePercent}%` }}
                          />
                        </div>
                        {row.effectiveDate && (
                          <div className={`text-xs font-semibold ${row.isNotYetEffective ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            เริ่มสิทธิ์ {formatDateDMY(row.effectiveDate)}
                          </div>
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

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-[var(--card-border)]">
          {displayedRows.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm font-semibold text-[var(--text-muted)]">
              ไม่พบพนักงานที่เหลือวันพักร้อนตามเงื่อนไขที่เลือก
            </div>
          ) : (
            displayedRows.map((row) => {
              const isSelected = selectedSet.has(row.userId);
              return (
              <div
                key={row.userId}
                className={`p-4 space-y-3.5 transition-colors ${
                  isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleOne(row.userId)}
                    aria-label={`เลือก ${row.fullname}`}
                    className="w-5 h-5 accent-emerald-600 cursor-pointer shrink-0"
                  />
                  <img
                    src={row.avatarUrl || getAvatarFallback(row.fullname)}
                    alt=""
                    className="w-16 h-16 rounded-full object-cover border-2 border-slate-100 dark:border-slate-800 shadow-sm shrink-0"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = getAvatarFallback(row.fullname);
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[15px] text-[var(--text-main)] truncate">{row.fullname}</div>
                    <div className="text-sm text-[var(--text-muted)] truncate">
                      {row.agencyName} | {row.departmentName}
                    </div>
                    <div className="text-xs font-semibold text-[var(--text-muted)] mt-0.5 tabular-nums">
                      รหัสพนักงาน: <span className="text-[var(--text-main)]">{row.employeeId || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 p-2.5">
                    <div className="text-xs text-[var(--text-muted)]">สิทธิ์</div>
                    <div className="text-sm font-extrabold text-[var(--text-main)] tabular-nums mt-0.5">
                      {formatScoreNumber(row.maxDays)} วัน
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 p-2.5">
                    <div className="text-xs text-[var(--text-muted)]">ใช้ไป</div>
                    <div className="text-sm font-extrabold text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">
                      {formatScoreNumber(row.usedDays)} วัน
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 p-2.5">
                    <div className="text-xs text-emerald-700 dark:text-emerald-400">คงเหลือ</div>
                    <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                      {formatScoreNumber(row.remainingDays)} วัน
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                    <span>ใช้ไป {row.usagePercent}%</span>
                    {row.pendingUsedDays > 0 && (
                      <span className="text-amber-600 dark:text-amber-400">
                        รออนุมัติ {formatScoreNumber(row.pendingUsedDays)} วัน
                      </span>
                    )}
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-[width] duration-300"
                      style={{ width: `${row.usagePercent}%` }}
                    />
                  </div>
                  {row.effectiveDate && (
                    <div className={`text-xs font-semibold ${row.isNotYetEffective ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      เริ่มสิทธิ์ {formatDateDMY(row.effectiveDate)}
                    </div>
                  )}
                </div>
              </div>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        {filteredRows.length > 0 && (
          <div className="px-4 py-3.5 border-t border-slate-200 dark:border-[var(--card-border)] bg-slate-50/50 dark:bg-slate-800/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-[var(--text-muted)]">
            <span className="tabular-nums">
              แสดง {startIndex + 1} ถึง {Math.min(startIndex + itemsPerPage, filteredRows.length)} จากทั้งหมด {filteredRows.length} คน
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeCurrentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 font-semibold text-[var(--text-main)] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>ย้อนกลับ</span>
              </button>
              <span className="px-2 font-bold text-[var(--text-main)] tabular-nums">
                หน้า {safeCurrentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 font-semibold text-[var(--text-main)] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>ถัดไป</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
