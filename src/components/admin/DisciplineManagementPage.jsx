import React, { useState, useMemo, useRef, useLayoutEffect } from 'react';
import {
  Search,
  Users,
  Clock,
  UserX,
  FileWarning,
  Ban,
  ShieldAlert,
  ClipboardEdit,
  RotateCcw
} from 'lucide-react';
import DisciplineRecordModal from './DisciplineRecordModal';
import {
  calculateAttendanceScore,
  getEmployeeAllDisciplineHistory,
  getCurrentScoreCycle,
  getCurrentSalaryScoreCycle,
  formatScoreNumber
} from '../../lib/attendanceScoreUtils';

export default function DisciplineManagementPage({
  users = [],
  currentUser,
  agencies = [],
  departments = [],
  requests = [],
  holidays = [],
  disciplineRecords = [],
  setDisciplineRecords
}) {
  const salaryCycle = useMemo(() => getCurrentSalaryScoreCycle(), []);
  const bonusCycle = useMemo(() => getCurrentScoreCycle(), []);

  const [searchTerm, setSearchTerm] = useState('');
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [recordFilter, setRecordFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const itemsPerPage = 24;
  const desktopPaginationRef = useRef(null);
  const mobilePaginationRef = useRef(null);
  const activePaginationRef = useRef(null);
  const clickYRef = useRef(null);

  const sortedUsers = useMemo(() => {
    return [...users].sort((a, b) => {
      if (!a.id) return 1;
      if (!b.id) return -1;
      const numA = parseInt(a.id.replace('USER-', ''), 10) || 0;
      const numB = parseInt(b.id.replace('USER-', ''), 10) || 0;
      if (numA !== numB) return numA - numB;
      return a.id.localeCompare(b.id);
    });
  }, [users]);

  const userScoreRows = useMemo(() => {
    return sortedUsers.map((user) => ({
      user,
      history: getEmployeeAllDisciplineHistory({
        userId: user.id,
        requests,
        disciplineRecords,
        holidays
      }),
      salaryScore: calculateAttendanceScore({
        userId: user.id,
        requests,
        disciplineRecords,
        holidays,
        cycle: salaryCycle
      }),
      bonusScore: calculateAttendanceScore({
        userId: user.id,
        requests,
        disciplineRecords,
        holidays,
        cycle: bonusCycle
      })
    }));
  }, [sortedUsers, requests, disciplineRecords, holidays, salaryCycle, bonusCycle]);

  const summary = useMemo(() => {
    return userScoreRows.reduce(
      (acc, row) => {
        acc.totalEmployees += 1;
        acc.totalLate += row.history.counts.lateCount;
        acc.totalAbsentDays += row.history.counts.absentDays;
        acc.totalWarnings += row.history.counts.totalWarningCount;
        acc.totalSuspensions += row.history.counts.suspensionCount;
        return acc;
      },
      { totalEmployees: 0, totalLate: 0, totalAbsentDays: 0, totalWarnings: 0, totalSuspensions: 0 }
    );
  }, [userScoreRows]);

  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return userScoreRows.filter(({ user, history, salaryScore, bonusScore }) => {
      const agencyMatch = agencyFilter === 'all' || user.agency_id === agencyFilter;
      const deptMatch = departmentFilter === 'all' || user.department_id === departmentFilter;
      const recordMatch = (() => {
        if (recordFilter === 'late') return history.counts.lateCount > 0;
        if (recordFilter === 'absent') return history.counts.absentDays > 0;
        if (recordFilter === 'warning') return history.counts.totalWarningCount > 0;
        if (recordFilter === 'suspension') return history.counts.suspensionCount > 0;
        if (recordFilter === 'deducted') return salaryScore.totalDeduction > 0 || bonusScore.totalDeduction > 0;
        return true;
      })();
      const searchMatch =
        !term ||
        (user.fullname || '').toLowerCase().includes(term) ||
        (user.email || '').toLowerCase().includes(term) ||
        (user.id || '').toLowerCase().includes(term) ||
        (user.employee_id || '').toLowerCase().includes(term);

      return agencyMatch && deptMatch && recordMatch && searchMatch;
    });
  }, [userScoreRows, searchTerm, agencyFilter, departmentFilter, recordFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const currentRows = filteredRows.slice(startIndex, startIndex + itemsPerPage);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    agencyFilter !== 'all' ||
    departmentFilter !== 'all' ||
    recordFilter !== 'all';

  const handleResetFilters = () => {
    setSearchTerm('');
    setAgencyFilter('all');
    setDepartmentFilter('all');
    setRecordFilter('all');
    setCurrentPage(1);
  };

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
      window.scrollBy(0, newTop - clickYRef.current);
      clickYRef.current = null;
    }
  }, [safeCurrentPage, currentRows.length]);

  const getAgencyName = (id) => agencies?.find((a) => a.id === id)?.name || id || '-';
  const getDeptName = (id) => departments?.find((d) => d.id === id)?.name || id || '-';

  if (currentUser?.role !== 'SuperAdmin') {
    return (
      <div className="rounded-2xl p-8 bg-white dark:bg-[var(--card-bg)] border border-rose-200 dark:border-rose-900/50 text-center space-y-2">
        <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" aria-hidden="true" />
        <h2 className="text-base font-extrabold text-[var(--text-main)]">จำกัดสิทธิ์เฉพาะ SuperAdmin</h2>
        <p className="text-xs text-[var(--text-muted)]">เมนูบันทึกมาสาย &amp; ใบเตือน เปิดให้ใช้งานเฉพาะผู้ดูแลระบบระดับ SuperAdmin เท่านั้นค่ะ</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Info Banner */}
      <div className="rounded-2xl p-4 border border-amber-500/30 bg-amber-500/5 text-xs text-[var(--text-muted)] flex items-start gap-3">
        <FileWarning className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <span className="font-bold text-amber-700 dark:text-amber-400">ระบบบันทึกมาสาย &amp; ใบเตือน (SuperAdmin):</span>
          <p className="mt-0.5 leading-relaxed">
            คลิกที่พนักงานเพื่อบันทึก/แก้ไข/ลบ วัน-เวลามาสาย, ขาดงาน, ใบเตือนด้วยวาจา, ใบเตือนด้วยลายลักษณ์อักษร หรือพักงานได้ทุกวันที่ ระบบจะนำไปคำนวณหักคะแนนรอบ{' '}
            <strong className="text-[var(--text-main)]">ปรับเงินเดือน</strong> และ <strong className="text-[var(--text-main)]">โบนัส</strong> ตามวันที่ของรายการโดยอัตโนมัติค่ะ
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-blue-600 dark:bg-slate-800/80 dark:border dark:border-blue-500/30 rounded-2xl p-3.5 sm:p-4 text-white dark:text-blue-400 shadow-sm flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-blue-100 dark:text-blue-300">พนักงานทั้งหมด</div>
            <div className="text-2xl sm:text-3xl font-extrabold mt-0.5 tabular-nums">{summary.totalEmployees}</div>
          </div>
          <div className="p-2.5 bg-white/20 dark:bg-blue-500/20 rounded-xl shrink-0">
            <Users className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
          </div>
        </div>
        <div className="bg-amber-500 dark:bg-slate-800/80 dark:border dark:border-amber-500/30 rounded-2xl p-3.5 sm:p-4 text-white dark:text-amber-400 shadow-sm flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-amber-50 dark:text-amber-300">มาสายรวม (วัน)</div>
            <div className="text-2xl sm:text-3xl font-extrabold mt-0.5 tabular-nums">{summary.totalLate}</div>
          </div>
          <div className="p-2.5 bg-white/20 dark:bg-amber-500/20 rounded-xl shrink-0">
            <Clock className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
          </div>
        </div>
        <div className="bg-rose-700 dark:bg-slate-800/80 dark:border dark:border-rose-500/30 rounded-2xl p-3.5 sm:p-4 text-white dark:text-rose-400 shadow-sm flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-rose-100 dark:text-rose-300">ขาดงานรวม (วัน)</div>
            <div className="text-2xl sm:text-3xl font-extrabold mt-0.5 tabular-nums">{formatScoreNumber(summary.totalAbsentDays)}</div>
          </div>
          <div className="p-2.5 bg-white/20 dark:bg-rose-500/20 rounded-xl shrink-0">
            <UserX className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
          </div>
        </div>
        <div className="bg-orange-500 dark:bg-slate-800/80 dark:border dark:border-orange-500/30 rounded-2xl p-3.5 sm:p-4 text-white dark:text-orange-400 shadow-sm flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-orange-50 dark:text-orange-300">ใบเตือนรวม (ใบ)</div>
            <div className="text-2xl sm:text-3xl font-extrabold mt-0.5 tabular-nums">{summary.totalWarnings}</div>
          </div>
          <div className="p-2.5 bg-white/20 dark:bg-orange-500/20 rounded-xl shrink-0">
            <FileWarning className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
          </div>
        </div>
        <div className="bg-red-600 dark:bg-slate-800/80 dark:border dark:border-red-500/30 rounded-2xl p-3.5 sm:p-4 text-white dark:text-red-400 shadow-sm flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-red-100 dark:text-red-300">พักงานรวม (ครั้ง)</div>
            <div className="text-2xl sm:text-3xl font-extrabold mt-0.5 tabular-nums">{summary.totalSuspensions}</div>
          </div>
          <div className="p-2.5 bg-white/20 dark:bg-red-500/20 rounded-xl shrink-0">
            <Ban className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Section Title */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[var(--text-main)] flex items-center gap-2">
            <FileWarning className="w-6 h-6 text-amber-500 shrink-0" aria-hidden="true" />
            <span>บันทึกมาสาย &amp; ใบเตือน</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            แสดงรายการทั้งหมดของพนักงานทุกคน (ไม่จำกัดรอบวันที่) พร้อมคะแนนปัจจุบันทั้งรอบปรับเงินเดือนและรอบโบนัส
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="relative lg:col-span-2">
          <label htmlFor="discipline-search" className="sr-only">ค้นหาพนักงาน</label>
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <input
            id="discipline-search"
            type="search"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="ค้นหาชื่อ, รหัสพนักงาน, UID, อีเมล..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-xl bg-white dark:bg-[var(--card-bg)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label htmlFor="discipline-agency-filter" className="sr-only">กรองตามหน่วยงาน</label>
          <select
            id="discipline-agency-filter"
            value={agencyFilter}
            onChange={(e) => {
              setAgencyFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-xl bg-white dark:bg-[var(--card-bg)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">หน่วยงานทั้งหมด</option>
            {agencies.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="discipline-dept-filter" className="sr-only">กรองตามฝ่ายหรือแผนก</label>
          <select
            id="discipline-dept-filter"
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-xl bg-white dark:bg-[var(--card-bg)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">ฝ่าย/แผนกทั้งหมด</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <label htmlFor="discipline-status-filter" className="sr-only">กรองตามประวัติ</label>
            <select
              id="discipline-status-filter"
              value={recordFilter}
              onChange={(e) => {
                setRecordFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full min-h-[42px] px-3 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-xl bg-white dark:bg-[var(--card-bg)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">แสดงพนักงานทุกคน</option>
              <option value="late">มีประวัติมาสาย</option>
              <option value="absent">มีประวัติขาดงาน</option>
              <option value="warning">มีใบเตือน</option>
              <option value="suspension">มีพักงาน</option>
              <option value="deducted">คะแนนต่ำกว่า 100</option>
            </select>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              aria-label="ล้างตัวกรอง"
              title="ล้างตัวกรองทั้งหมด"
              className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white dark:bg-[var(--card-bg)] rounded-2xl shadow-sm border border-slate-200 dark:border-[var(--card-border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase tracking-wider text-[var(--text-muted)] border-b border-slate-200 dark:border-[var(--card-border)]">
                <th className="p-4 font-bold">UID</th>
                <th className="py-4 pr-4 pl-[84px] font-bold">พนักงาน</th>
                <th className="p-4 font-bold text-center">รหัสพนักงาน</th>
                <th className="p-4 font-bold">หน่วยงาน / ฝ่าย</th>
                <th className="p-4 font-bold text-center">มาสาย / ขาดงาน / ใบเตือน / พักงาน</th>
                <th className="p-4 font-bold text-center">คะแนนคงเหลือ</th>
                <th className="p-4 font-bold text-center">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--card-border)] text-sm">
              {currentRows.map(({ user, history, salaryScore, bonusScore }) => (
                <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20 transition-colors">
                  <td className="p-4 text-[var(--text-muted)] font-medium text-xs whitespace-nowrap">{user.id}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullname)}&background=random`}
                        alt={user.fullname}
                        width="56"
                        height="56"
                        className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100 dark:border-slate-800"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullname)}&background=random`;
                        }}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--text-main)] text-sm truncate">{user.fullname}</div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate max-w-[200px]">{user.email || '-'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-center tabular-nums">
                    {user.employee_id ? (
                      <span className="text-[var(--text-main)] font-bold text-sm">{user.employee_id}</span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="p-4 text-xs text-[var(--text-muted)]">
                    {getAgencyName(user.agency_id)} / {getDeptName(user.department_id)}
                  </td>
                  <td className="p-4">
                    <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold tabular-nums">
                      <span className={`px-2 py-0.5 rounded-md border ${history.counts.lateCount > 0 ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                        สาย {history.counts.lateCount}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md border ${history.counts.absentDays > 0 ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                        ขาด {formatScoreNumber(history.counts.absentDays)}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md border ${history.counts.totalWarningCount > 0 ? 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                        เตือน {history.counts.totalWarningCount}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md border ${history.counts.suspensionCount > 0 ? 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                        พักงาน {history.counts.suspensionCount}
                      </span>
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex flex-col items-center gap-1 tabular-nums">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold border bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30 whitespace-nowrap">
                        ปรับเงินเดือน {formatScoreNumber(salaryScore.finalScore)}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30 whitespace-nowrap">
                        โบนัส {formatScoreNumber(bonusScore.finalScore)}
                      </span>
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    <button
                      type="button"
                      onClick={() => setSelectedEmployee(user)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardEdit className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>บันทึก / ดูประวัติ</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {currentRows.length === 0 && (
            <div className="p-10 text-center text-sm text-[var(--text-muted)]">
              ไม่พบข้อมูลพนักงานตามเงื่อนไขที่กรอง
            </div>
          )}
        </div>

        {filteredRows.length > 0 && (
          <div
            ref={desktopPaginationRef}
            className="hidden md:flex p-4 border-t border-slate-200 dark:border-[var(--card-border)] bg-slate-50/50 dark:bg-[var(--card-bg)] flex-col items-center justify-center gap-3"
          >
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              แสดง {startIndex + 1} ถึง {Math.min(startIndex + itemsPerPage, filteredRows.length)} จากทั้งหมด {filteredRows.length} รายการ
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePageChange(Math.max(1, safeCurrentPage - 1), 'desktop')}
                disabled={safeCurrentPage === 1}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-lg text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-[var(--text-main)] cursor-pointer disabled:cursor-not-allowed"
              >
                ย้อนกลับ
              </button>
              <span className="text-sm font-bold px-3 text-[var(--text-main)] tabular-nums">
                หน้า {safeCurrentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => handlePageChange(Math.min(totalPages, safeCurrentPage + 1), 'desktop')}
                disabled={safeCurrentPage === totalPages}
                className="px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] rounded-lg text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-[var(--text-main)] cursor-pointer disabled:cursor-not-allowed"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {currentRows.map(({ user, history, salaryScore, bonusScore }) => (
          <div
            key={user.id}
            className="bg-white dark:bg-[var(--card-bg)] rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-[var(--card-border)] space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullname)}&background=random`}
                  alt={user.fullname}
                  width="56"
                  height="56"
                  className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100 dark:border-slate-800"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullname)}&background=random`;
                  }}
                />
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[var(--text-main)] truncate">{user.fullname}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {user.id}{user.employee_id ? ` • รหัส ${user.employee_id}` : ''}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {getAgencyName(user.agency_id)} / {getDeptName(user.department_id)}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 tabular-nums shrink-0">
                <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold border bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30 whitespace-nowrap">
                  เงินเดือน {formatScoreNumber(salaryScore.finalScore)}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30 whitespace-nowrap">
                  โบนัส {formatScoreNumber(bonusScore.finalScore)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums">
              <span className={`px-2 py-0.5 rounded-md border ${history.counts.lateCount > 0 ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                สาย {history.counts.lateCount} วัน
              </span>
              <span className={`px-2 py-0.5 rounded-md border ${history.counts.absentDays > 0 ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                ขาด {formatScoreNumber(history.counts.absentDays)} วัน
              </span>
              <span className={`px-2 py-0.5 rounded-md border ${history.counts.totalWarningCount > 0 ? 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                เตือน {history.counts.totalWarningCount} ใบ
              </span>
              <span className={`px-2 py-0.5 rounded-md border ${history.counts.suspensionCount > 0 ? 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/30' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'}`}>
                พักงาน {history.counts.suspensionCount} ครั้ง
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedEmployee(user)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
            >
              <ClipboardEdit className="w-4 h-4" aria-hidden="true" />
              <span>บันทึกมาสาย / ขาดงาน / ใบเตือน / ดูประวัติ</span>
            </button>
          </div>
        ))}

        {currentRows.length === 0 && (
          <div className="p-8 text-center text-sm text-[var(--text-muted)] bg-white dark:bg-[var(--card-bg)] rounded-2xl border border-slate-200 dark:border-[var(--card-border)]">
            ไม่พบข้อมูลพนักงานตามเงื่อนไขที่กรอง
          </div>
        )}

        {filteredRows.length > 0 && (
          <div ref={mobilePaginationRef} className="pt-2 flex flex-col items-center gap-2.5">
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              แสดง {startIndex + 1}-{Math.min(startIndex + itemsPerPage, filteredRows.length)} จาก {filteredRows.length}
            </span>
            <div className="flex items-center justify-between w-full gap-2">
              <button
                type="button"
                onClick={() => handlePageChange(Math.max(1, safeCurrentPage - 1), 'mobile')}
                disabled={safeCurrentPage === 1}
                className="min-h-[42px] px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] rounded-xl text-sm font-medium disabled:opacity-50 text-[var(--text-main)] shadow-sm cursor-pointer disabled:cursor-not-allowed"
              >
                ย้อนกลับ
              </button>
              <span className="text-sm font-bold text-[var(--text-main)] tabular-nums">{safeCurrentPage} / {totalPages}</span>
              <button
                type="button"
                onClick={() => handlePageChange(Math.min(totalPages, safeCurrentPage + 1), 'mobile')}
                disabled={safeCurrentPage === totalPages}
                className="min-h-[42px] px-4 py-2 border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] rounded-xl text-sm font-medium disabled:opacity-50 text-[var(--text-main)] shadow-sm cursor-pointer disabled:cursor-not-allowed"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Discipline Record Pop-up Modal */}
      <DisciplineRecordModal
        isOpen={Boolean(selectedEmployee)}
        onClose={() => setSelectedEmployee(null)}
        employee={selectedEmployee}
        requests={requests}
        holidays={holidays}
        disciplineRecords={disciplineRecords}
        setDisciplineRecords={setDisciplineRecords}
        agencies={agencies}
        departments={departments}
        currentUser={currentUser}
      />
    </div>
  );
}
