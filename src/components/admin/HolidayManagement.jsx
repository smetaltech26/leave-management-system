import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, Plus, Trash2, Edit2, X, Save, Lock, Unlock, Copy } from 'lucide-react';
import { useModal } from '../../contexts/ModalContext';
import { createHoliday, updateHoliday, deleteHoliday } from '../../services/supabaseApi';

const sortHolidays = (items) => [...items].sort((a, b) => a.date.localeCompare(b.date));

const getHolidayYear = (holiday, fallbackYear) => {
  const fromYear = Number(holiday?.year);
  if (Number.isFinite(fromYear) && fromYear >= 1900) return fromYear;
  const fromDate = Number(String(holiday?.date || '').slice(0, 4));
  if (Number.isFinite(fromDate) && fromDate >= 1900) return fromDate;
  return fallbackYear;
};

const shiftDateToYear = (dateStr, targetYear) => {
  const match = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const month = Number(match[2]);
  const day = Number(match[3]);
  const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const safeDay = month === 2 && day === 29 && !isLeap ? 28 : day;
  return `${String(targetYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
};

const holidayErrorMessage = (error) => {
  if (error.code === '23505') return 'มีวันหยุดวันที่นี้อยู่แล้ว กรุณาแก้ไขรายการเดิมหรือเลือกวันที่อื่น';
  if (error.code === '42501') return 'บัญชีนี้ไม่มีสิทธิ์บันทึกวันหยุด กรุณาติดต่อผู้ดูแลระบบ';
  if (error.code === 'PGRST116') return 'ไม่พบรายการที่เปลี่ยนแปลงได้ รายการอาจถูกลบหรือบัญชีนี้ไม่มีสิทธิ์ กรุณาโหลดข้อมูลใหม่';
  return error.message || 'ไม่สามารถเชื่อมต่อเพื่อบันทึกวันหยุดได้ กรุณาลองใหม่';
};

export default function HolidayManagement({ holidays = [], setHolidays }) {
  const currentCalendarYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentCalendarYear);
  const [unlockedYears, setUnlockedYears] = useState({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const mutationInFlight = useRef(false);
  const isBusy = isSaving || isDeleting || isCopying;
  const { showConfirm } = useModal();

  const [formData, setFormData] = useState({
    id: '',
    date: '',
    title: ''
  });

  const yearCountMap = {};
  const yearSet = new Set([currentCalendarYear, currentCalendarYear + 1, selectedYear]);
  for (const h of holidays) {
    const yr = getHolidayYear(h, currentCalendarYear);
    yearSet.add(yr);
    yearCountMap[yr] = (yearCountMap[yr] || 0) + 1;
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const isPastYear = selectedYear < currentCalendarYear;
  const isYearLocked = isPastYear && !unlockedYears[selectedYear];
  const visibleHolidays = sortHolidays(
    holidays.filter((h) => getHolidayYear(h, currentCalendarYear) === selectedYear)
  );
  const prevYear = selectedYear - 1;
  const prevYearHolidays = sortHolidays(
    holidays.filter((h) => getHolidayYear(h, currentCalendarYear) === prevYear)
  );
  const canCopyFromPrevYear = !isYearLocked && visibleHolidays.length === 0 && prevYearHolidays.length > 0;

  const formatDate = (dateString) => {
    if (!dateString) return '';
    const parts = dateString.split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return dateString;
  };

  const handleToggleYearLock = async () => {
    if (!isPastYear || isBusy) return;
    if (isYearLocked) {
      const ok = await showConfirm(
        `ต้องการปลดล็อกวันหยุดปี ${selectedYear} ชั่วคราวใช่หรือไม่?\n\nโปรดระวังอย่าแก้ไขทับเป็นวันที่ของปี ${currentCalendarYear} เพื่อให้ปฏิทินปีเก่ายังคงแสดงวันหยุดครบถ้วน`
      );
      if (!ok) return;
      setUnlockedYears((prev) => ({ ...prev, [selectedYear]: true }));
      setErrorMessage('');
    } else {
      setUnlockedYears((prev) => {
        const next = { ...prev };
        delete next[selectedYear];
        return next;
      });
    }
  };

  const handleOpenModal = (holiday = null) => {
    if (mutationInFlight.current) return;
    if (holiday) {
      const targetYear = getHolidayYear(holiday, currentCalendarYear);
      if (targetYear < currentCalendarYear && !unlockedYears[targetYear]) {
        setErrorMessage(`วันหยุดปี ${targetYear} ถูกล็อกไว้ กรุณากดปลดล็อกชั่วคราวก่อนแก้ไข`);
        return;
      }
      setEditingHoliday(holiday);
      setFormData(holiday);
    } else {
      if (isYearLocked) {
        setErrorMessage(`วันหยุดปี ${selectedYear} ถูกล็อกไว้ กรุณากดปลดล็อกชั่วคราวก่อนเพิ่มรายการ`);
        return;
      }
      setEditingHoliday(null);
      setFormData({
        id: '',
        date: '',
        title: ''
      });
    }
    setErrorMessage('');
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (mutationInFlight.current) return;
    setIsModalOpen(false);
    setEditingHoliday(null);
    setErrorMessage('');
  };

  const handleSaveHoliday = async (e) => {
    e.preventDefault();
    if (mutationInFlight.current) return;
    const savedYear = Number(String(formData.date || '').slice(0, 4));
    if (Number.isFinite(savedYear) && savedYear < currentCalendarYear && !unlockedYears[savedYear]) {
      setErrorMessage(`วันหยุดปี ${savedYear} ถูกล็อกไว้ กรุณากดปลดล็อกชั่วคราวก่อนแก้ไข`);
      return;
    }

    mutationInFlight.current = true;
    setIsSaving(true);
    setErrorMessage('');
    try {
      const saved = editingHoliday
        ? await updateHoliday(editingHoliday.id, formData)
        : await createHoliday(formData);
      setHolidays((prev) =>
        sortHolidays(
          editingHoliday
            ? prev.map((h) => (h.id === editingHoliday.id ? saved : h))
            : [...prev, saved]
        )
      );
      const nextYear = getHolidayYear(saved, selectedYear);
      if (nextYear !== selectedYear) {
        setSelectedYear(nextYear);
      }
      setIsModalOpen(false);
      setEditingHoliday(null);
    } catch (error) {
      setErrorMessage(holidayErrorMessage(error));
    } finally {
      mutationInFlight.current = false;
      setIsSaving(false);
    }
  };

  const handleDeleteHoliday = async (id) => {
    if (mutationInFlight.current) return;
    const target = holidays.find((h) => h.id === id);
    if (target) {
      const targetYear = getHolidayYear(target, currentCalendarYear);
      if (targetYear < currentCalendarYear && !unlockedYears[targetYear]) {
        setErrorMessage(`วันหยุดปี ${targetYear} ถูกล็อกไว้ กรุณากดปลดล็อกชั่วคราวก่อนลบ`);
        return;
      }
    }
    mutationInFlight.current = true;
    setIsDeleting(true);
    setErrorMessage('');
    try {
      if (!(await showConfirm('ต้องการลบวันหยุดนี้ใช่หรือไม่?'))) return;
      await deleteHoliday(id);
      setHolidays((prev) => prev.filter((h) => h.id !== id));
    } catch (error) {
      setErrorMessage(holidayErrorMessage(error));
    } finally {
      mutationInFlight.current = false;
      setIsDeleting(false);
    }
  };

  const handleCopyFromPrevYear = async () => {
    if (mutationInFlight.current || !canCopyFromPrevYear) return;
    const ok = await showConfirm(
      `ต้องการคัดลอกวันหยุดจากปี ${prevYear} (${prevYearHolidays.length} วัน) มาสร้างเป็นรายการใหม่ของปี ${selectedYear} ใช่หรือไม่?\n\nวันหยุดของปี ${prevYear} จะยังคงอยู่ครบไม่ถูกแก้ไข`
    );
    if (!ok) return;

    mutationInFlight.current = true;
    setIsCopying(true);
    setErrorMessage('');
    const created = [];
    try {
      for (const h of prevYearHolidays) {
        const shiftedDate = shiftDateToYear(h.date, selectedYear);
        if (!shiftedDate) continue;
        const saved = await createHoliday({ date: shiftedDate, title: h.title });
        created.push(saved);
      }
      if (created.length > 0) {
        setHolidays((prev) => sortHolidays([...prev, ...created]));
      }
    } catch (error) {
      if (created.length > 0) {
        setHolidays((prev) => sortHolidays([...prev, ...created]));
      }
      setErrorMessage(holidayErrorMessage(error));
    } finally {
      mutationInFlight.current = false;
      setIsCopying(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-main)] flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-rose-500" aria-hidden="true" />
            <span>ตั้งค่าวันหยุดบริษัท</span>
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            แยกจัดการตามปี — วันหยุดปีที่ผ่านมาจะถูกล็อกไว้อัตโนมัติเพื่อรักษาประวัติปฏิทิน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <select
            aria-label="เลือกปีวันหยุด"
            value={selectedYear}
            disabled={isBusy}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setErrorMessage('');
            }}
            className="px-3.5 py-2.5 min-h-[42px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-bold text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                ปี {yr} ({yearCountMap[yr] || 0} วัน){yr < currentCalendarYear ? ' 🔒' : ''}
              </option>
            ))}
          </select>

          {canCopyFromPrevYear && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleCopyFromPrevYear}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 min-h-[42px] rounded-2xl flex items-center gap-2 text-sm font-bold shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              <span>{isCopying ? 'กำลังคัดลอก...' : `คัดลอกวันหยุดจากปี ${prevYear} (${prevYearHolidays.length} วัน)`}</span>
            </button>
          )}

          <button
            type="button"
            disabled={isBusy || isYearLocked}
            onClick={() => handleOpenModal()}
            className="bg-rose-500 hover:bg-rose-600 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 dark:text-rose-300 dark:border dark:border-rose-500/40 text-white px-4 py-2.5 min-h-[42px] rounded-2xl flex items-center gap-2 text-sm font-bold shadow-sm active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>เพิ่มวันหยุดใหม่</span>
          </button>
        </div>
      </div>

      {isPastYear && (
        <div
          className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isYearLocked
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
              : 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/60 text-blue-900 dark:text-blue-200'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold">
            {isYearLocked ? (
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            ) : (
              <Unlock className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            )}
            <span>
              {isYearLocked
                ? `วันหยุดปี ${selectedYear} ถูกล็อกไว้สำหรับประวัติปฏิทินและวันทำงานย้อนหลัง`
                : `ปลดล็อกปี ${selectedYear} ชั่วคราวแล้ว — โปรดระวังอย่าแก้ทับวันที่ของปีใหม่`}
            </span>
          </div>
          <button
            type="button"
            disabled={isBusy}
            aria-label={isYearLocked ? `ปลดล็อกวันหยุดปี ${selectedYear}` : `ล็อกวันหยุดปี ${selectedYear} กลับ`}
            onClick={handleToggleYearLock}
            className={`self-start sm:self-auto shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
              isYearLocked
                ? 'bg-white dark:bg-slate-900 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                : 'bg-white dark:bg-slate-900 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40'
            }`}
          >
            {isYearLocked ? (
              <>
                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ปลดล็อกชั่วคราว</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ล็อกปี {selectedYear} กลับ</span>
              </>
            )}
          </button>
        </div>
      )}

      {errorMessage && !isModalOpen && <p role="alert" className="text-sm text-rose-600">{errorMessage}</p>}
      {isDeleting && <p role="status" className="text-sm text-[var(--text-muted)]">กำลังดำเนินการลบวันหยุด...</p>}

      <div className="bg-white dark:bg-[var(--card-bg)] rounded-2xl shadow-sm border border-slate-200 dark:border-[var(--card-border)] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-[var(--card-border)] bg-slate-50/60 dark:bg-slate-800/30 flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
          <span>
            แสดง {visibleHolidays.length.toLocaleString()} วันหยุด ประจำปี {selectedYear}
          </span>
          {isYearLocked && (
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              โหมดอ่านอย่างเดียว
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase tracking-wider text-[var(--text-muted)] border-b border-slate-200 dark:border-[var(--card-border)]">
                <th className="p-4 font-bold whitespace-nowrap">วันที่</th>
                <th className="p-4 font-bold">ชื่อวันหยุด / เทศกาล</th>
                <th className="p-4 font-bold text-center w-32 whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--card-border)] text-sm">
              {visibleHolidays.length === 0 ? (
                <tr>
                  <td colSpan="3" className="p-8 text-center text-[var(--text-muted)]">
                    ไม่มีวันหยุดในปี {selectedYear}
                  </td>
                </tr>
              ) : (
                visibleHolidays.map((holiday) => (
                  <tr key={holiday.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20 transition-colors">
                    <td className="p-4 font-medium text-rose-500 whitespace-nowrap tabular-nums">{formatDate(holiday.date)}</td>
                    <td className="p-4 text-[var(--text-main)]">{holiday.title}</td>
                    <td className="p-4 whitespace-nowrap">
                      {isYearLocked ? (
                        <div className="flex justify-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            ล็อกไว้
                          </span>
                        </div>
                      ) : (
                        <div className="flex justify-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`แก้ไขวันหยุด ${holiday.title}`}
                            onClick={() => handleOpenModal(holiday)}
                            className="p-2 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-lg transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`ลบวันหยุด ${holiday.title}`}
                            onClick={() => handleDeleteHoliday(holiday.id)}
                            className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-start md:items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div role="dialog" aria-modal="true" aria-labelledby="holiday-modal-title" className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl flex flex-col min-h-0 max-h-[calc(100svh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:max-h-[85dvh] overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="p-5 shrink-0 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
              <h3 id="holiday-modal-title" className="font-bold text-lg text-[var(--text-main)]">
                {editingHoliday ? 'แก้ไขวันหยุด' : 'เพิ่มวันหยุดใหม่'}
              </h3>
              <button type="button" disabled={isBusy} aria-label="ปิดหน้าต่างวันหยุด" onClick={handleCloseModal} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form id="holiday-form" onSubmit={handleSaveHoliday} className="p-6 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {errorMessage && <p role="alert" className="text-sm text-rose-600">{errorMessage}</p>}
              <div>
                <label className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">วันที่ <span className="text-rose-500">*</span></label>
                <input
                  type="date"
                  required
                  disabled={isBusy}
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--text-muted)] mb-1.5 uppercase">ชื่อวันหยุด / เทศกาล <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  disabled={isBusy}
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 text-[var(--text-main)] border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-transparent outline-none"
                  placeholder="เช่น วันขึ้นปีใหม่, วันสงกรานต์"
                />
              </div>
            </form>
            <div className="p-6 pt-4 flex gap-3 shrink-0">
              <button type="button" disabled={isBusy} onClick={handleCloseModal} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                ยกเลิก
              </button>
              <button type="submit" form="holiday-form" disabled={isBusy} className="flex-1 py-3 bg-rose-500 hover:bg-rose-600 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 dark:text-rose-300 dark:border dark:border-rose-500/40 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all disabled:opacity-60 disabled:cursor-not-allowed">
                <Save className="w-4 h-4" />
                {isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
