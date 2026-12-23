import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Clock,
  UserX,
  MessageSquareWarning,
  FileWarning,
  Ban,
  Save,
  Edit2,
  Trash2,
  Loader2,
  AlertCircle,
  CalendarRange,
  RotateCcw,
  Paperclip,
  Upload,
  FileText,
  ExternalLink
} from 'lucide-react';
import { useModal } from '../../contexts/ModalContext';
import * as api from '../../services/supabaseApi';
import {
  DISCIPLINE_RECORD_TYPES,
  getDisciplineTypeMeta,
  getBangkokTodayIso,
  calculateAttendanceScore,
  formatScoreNumber,
  formatCycleDateDMY,
  formatLateTime,
  areDateRangesOverlapping,
  calculateWorkingDaysInRange,
  getDisciplineAbsentDays,
  formatDayPeriodSuffix,
  isDateInScoreCycle,
  getScoreCycleForDate
} from '../../lib/attendanceScoreUtils';

const TYPE_ICONS = {
  late: Clock,
  absent: UserX,
  verbal_warning: MessageSquareWarning,
  written_warning: FileWarning,
  suspension: Ban
};

export default function DisciplineRecordModal({
  isOpen,
  onClose,
  employee,
  cycle,
  requests = [],
  holidays = [],
  disciplineRecords = [],
  setDisciplineRecords,
  agencies = [],
  departments = [],
  currentUser
}) {
  const { showConfirm, showAlert } = useModal();
  const [selectedType, setSelectedType] = useState('late');
  const [recordDate, setRecordDate] = useState(() => getBangkokTodayIso());
  const [lateTime, setLateTime] = useState('08:15');
  const [endDate, setEndDate] = useState('');
  const [dayPeriod, setDayPeriod] = useState('Full');
  const [note, setNote] = useState('');
  const [editingRecord, setEditingRecord] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState('');
  const [existingAttachment, setExistingAttachment] = useState(null);
  const [removeExistingAttachment, setRemoveExistingAttachment] = useState(false);
  const [isCompressingAttachment, setIsCompressingAttachment] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const backdropMouseDownRef = useRef(false);
  const fileInputRef = useRef(null);

  const clearSelectedFile = () => {
    if (attachmentPreviewUrl) {
      URL.revokeObjectURL(attachmentPreviewUrl);
    }
    setAttachmentFile(null);
    setAttachmentPreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    return () => {
      if (attachmentPreviewUrl) {
        URL.revokeObjectURL(attachmentPreviewUrl);
      }
    };
  }, [attachmentPreviewUrl]);

  const resetForm = (nextType = 'late') => {
    setEditingRecord(null);
    setSelectedType(nextType);
    const today = getBangkokTodayIso();
    const defaultDate = isDateInScoreCycle(today, cycle) ? today : cycle?.startDate || today;
    setRecordDate(defaultDate);
    setLateTime('08:15');
    setEndDate('');
    setDayPeriod('Full');
    setNote('');
    clearSelectedFile();
    setExistingAttachment(null);
    setRemoveExistingAttachment(false);
    setFormError('');
  };

  const compressImageIfNeeded = (file) =>
    new Promise((resolve) => {
      const fileType = (file.type || '').toLowerCase();
      const lowerName = (file.name || '').toLowerCase();
      const isImg = fileType.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp|gif|heic)$/i.test(lowerName);
      if (!isImg || file.size < 300 * 1024) {
        resolve(file);
        return;
      }
      try {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          try {
            const MAX_DIMENSION = 1800;
            let width = img.naturalWidth || img.width;
            let height = img.naturalHeight || img.height;
            if (width > height && width > MAX_DIMENSION) {
              height = Math.round((height * MAX_DIMENSION) / width);
              width = MAX_DIMENSION;
            } else if (height >= width && height > MAX_DIMENSION) {
              width = Math.round((width * MAX_DIMENSION) / height);
              height = MAX_DIMENSION;
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(objectUrl);
            canvas.toBlob(
              (blob) => {
                if (!blob) {
                  resolve(file);
                  return;
                }
                const baseName = file.name ? file.name.replace(/\.[^/.]+$/, '') : 'attachment';
                resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
              },
              'image/jpeg',
              0.85
            );
          } catch {
            URL.revokeObjectURL(objectUrl);
            resolve(file);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
        };
        img.src = objectUrl;
      } catch {
        resolve(file);
      }
    });

  const handleAttachmentChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');

    const fileType = (file.type || '').toLowerCase();
    const lowerName = (file.name || '').toLowerCase();
    const isImg = fileType.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp|gif|heic)$/i.test(lowerName);
    const isPdf = fileType.includes('pdf') || lowerName.endsWith('.pdf');
    if (!isImg && !isPdf) {
      setFormError('รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WebP) หรือไฟล์ PDF เท่านั้น');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFormError('ขนาดไฟล์ต้องไม่เกิน 10 MB');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsCompressingAttachment(true);
    try {
      const processed = await compressImageIfNeeded(file);
      if (attachmentPreviewUrl) URL.revokeObjectURL(attachmentPreviewUrl);
      setAttachmentFile(processed);
      setAttachmentPreviewUrl(isImg ? URL.createObjectURL(processed) : '');
      setRemoveExistingAttachment(true);
    } finally {
      setIsCompressingAttachment(false);
    }
  };

  useEffect(() => {
    if (isOpen && employee) {
      resetForm('late');
    }
  }, [isOpen, employee?.id, cycle?.key]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const scoreData = useMemo(() => {
    if (!employee) return null;
    return calculateAttendanceScore({
      userId: employee.id,
      requests,
      disciplineRecords,
      holidays,
      cycle
    });
  }, [employee, requests, disciplineRecords, holidays, cycle]);

  const approvedAbsentLeaves = useMemo(() => {
    if (!employee) return [];
    return (requests || []).filter((r) => {
      if (!r || r.user_id !== employee.id) return false;
      if (String(r.status || '').toLowerCase() !== 'approved') return false;
      const t = String(r.leave_type || '').toLowerCase();
      return t.includes('ขาดงาน') || t.includes('absent');
    });
  }, [employee, requests]);

  const approvedSuspensionLeaves = useMemo(() => {
    if (!employee) return [];
    return (requests || []).filter((r) => {
      if (!r || r.user_id !== employee.id) return false;
      if (String(r.status || '').toLowerCase() !== 'approved') return false;
      const t = String(r.leave_type || '').toLowerCase();
      return t.includes('พักงาน') || t.includes('suspend');
    });
  }, [employee, requests]);

  const isDateRangeType = selectedType === 'suspension' || selectedType === 'absent';
  const isSingleDayAbsent = selectedType === 'absent' && Boolean(recordDate) && (!endDate || endDate === recordDate);
  const effectiveDayPeriod = isSingleDayAbsent ? dayPeriod : 'Full';
  const supportsAttachment =
    selectedType === 'verbal_warning' ||
    selectedType === 'written_warning' ||
    selectedType === 'suspension';
  const typeRangeLabel = selectedType === 'absent' ? 'ขาดงาน' : 'พักงาน';

  const overlappingLeaveNotice = useMemo(() => {
    if (!isDateRangeType || !recordDate) return null;
    const targetList = selectedType === 'absent' ? approvedAbsentLeaves : approvedSuspensionLeaves;
    return targetList.find((req) =>
      areDateRangesOverlapping(recordDate, endDate || recordDate, req.date_start, req.date_end || req.date_start)
    ) || null;
  }, [isDateRangeType, selectedType, recordDate, endDate, approvedAbsentLeaves, approvedSuspensionLeaves]);

  const rangeCalendarInfo = useMemo(() => {
    if (!isDateRangeType || !recordDate) return null;
    return calculateWorkingDaysInRange(recordDate, endDate || recordDate, holidays);
  }, [isDateRangeType, recordDate, endDate, holidays]);

  const rangeValidationError = useMemo(() => {
    if (!isDateRangeType || !recordDate || !rangeCalendarInfo) return '';
    if (endDate && endDate < recordDate) {
      return `วันที่สิ้นสุด${typeRangeLabel}ต้องไม่น้อยกว่าวันที่เริ่มต้น`;
    }
    if (rangeCalendarInfo.startNonWorking) {
      return `วันที่เริ่ม${typeRangeLabel} (${formatCycleDateDMY(recordDate)}) เป็น${rangeCalendarInfo.startNonWorking.reason} ไม่สามารถบันทึก${typeRangeLabel}ในวันหยุดได้`;
    }
    if (endDate && rangeCalendarInfo.endNonWorking) {
      return `วันที่สิ้นสุด${typeRangeLabel} (${formatCycleDateDMY(endDate)}) เป็น${rangeCalendarInfo.endNonWorking.reason} ไม่สามารถเลือกเป็นวันสิ้นสุด${typeRangeLabel}ได้`;
    }
    if (rangeCalendarInfo.workingDays === 0) {
      return `ช่วงวันที่เลือกไม่มีวันทำงานตามปฏิทินบริษัท ไม่สามารถบันทึก${typeRangeLabel}ได้`;
    }
    return '';
  }, [isDateRangeType, typeRangeLabel, recordDate, endDate, rangeCalendarInfo]);

  if (!isOpen || !employee || !scoreData) return null;

  const activeMeta = getDisciplineTypeMeta(selectedType);
  const agencyName = agencies?.find((a) => a.id === employee.agency_id)?.name || employee.agency_id || '-';
  const deptName = departments?.find((d) => d.id === employee.department_id)?.name || employee.department_id || '-';

  const isTargetInSelectedCycle = isDateInScoreCycle(recordDate, cycle);
  const targetCycleIfOutside = !isTargetInSelectedCycle && recordDate ? getScoreCycleForDate(recordDate) : null;

  // คำนวณตัวอย่างคะแนนก่อน-หลังหัก
  const effectiveAbsentDays = (() => {
    if (selectedType !== 'absent' || !rangeCalendarInfo) return 0;
    if (isSingleDayAbsent && rangeCalendarInfo.workingDays === 1 && (dayPeriod === 'Morning' || dayPeriod === 'Afternoon')) {
      return 0.5;
    }
    return rangeCalendarInfo.workingDays;
  })();

  const newPenaltyAmount = (() => {
    if (selectedType === 'absent') {
      return rangeCalendarInfo ? effectiveAbsentDays * activeMeta.penalty : activeMeta.penalty;
    }
    return activeMeta.penalty;
  })();

  const previewAfterScore = (() => {
    if (!isTargetInSelectedCycle) return scoreData.finalScore;
    if (editingRecord) {
      const oldMeta = getDisciplineTypeMeta(editingRecord.record_type);
      const oldWasInCycle = isDateInScoreCycle(editingRecord.record_date, cycle);
      const oldPenalty = editingRecord.record_type === 'absent'
        ? getDisciplineAbsentDays(editingRecord, holidays) * oldMeta.penalty
        : oldMeta.penalty;
      const delta = newPenaltyAmount - (oldWasInCycle ? oldPenalty : 0);
      return Math.max(0, Math.round((scoreData.maxScore - (scoreData.totalDeduction + delta) + Number.EPSILON) * 100) / 100);
    }
    if (selectedType === 'suspension' && overlappingLeaveNotice) {
      // วันที่ทับซ้อนกับใบลาพักงานเดิม จะไม่หักคะแนนซ้ำ (Option A)
      return scoreData.finalScore;
    }
    if (selectedType === 'absent' && overlappingLeaveNotice) {
      const leaveDays = Math.max(0, Number(overlappingLeaveNotice.leave_duration) || 0);
      const delta = newPenaltyAmount - leaveDays * activeMeta.penalty;
      return Math.max(0, Math.round((scoreData.maxScore - (scoreData.totalDeduction + delta) + Number.EPSILON) * 100) / 100);
    }
    return Math.max(0, Math.round((scoreData.maxScore - (scoreData.totalDeduction + newPenaltyAmount) + Number.EPSILON) * 100) / 100);
  })();

  const handleStartEdit = (rec) => {
    setEditingRecord(rec);
    setSelectedType(rec.record_type);
    setRecordDate(rec.record_date ? String(rec.record_date).slice(0, 10) : getBangkokTodayIso());
    setLateTime(rec.late_time ? formatLateTime(rec.late_time) : '08:15');
    setEndDate(rec.end_date ? String(rec.end_date).slice(0, 10) : '');
    setDayPeriod(rec.day_period || 'Full');
    setNote(rec.note || '');
    clearSelectedFile();
    setExistingAttachment(rec.attachment_url ? { url: rec.attachment_url, name: rec.attachment_name || 'เอกสารแนบ' } : null);
    setRemoveExistingAttachment(false);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    if (!recordDate) {
      setFormError('กรุณาเลือกวันที่');
      return;
    }
    if (selectedType === 'late' && !lateTime) {
      setFormError('กรุณาระบุเวลาที่มาสาย');
      return;
    }
    if (isDateRangeType && endDate && endDate < recordDate) {
      setFormError(`วันที่สิ้นสุด${typeRangeLabel}ต้องไม่น้อยกว่าวันที่เริ่มต้น`);
      return;
    }
    if (isDateRangeType && rangeValidationError) {
      setFormError(rangeValidationError);
      return;
    }
    if (!note.trim()) {
      setFormError('กรุณาระบุรายละเอียด / เหตุผล หรือสาเหตุ');
      return;
    }

    setIsSubmitting(true);
    try {
      let attachment_url = null;
      let attachment_name = null;
      if (supportsAttachment) {
        if (attachmentFile) {
          const uploaded = await api.uploadDisciplineAttachment(employee.id, recordDate, attachmentFile);
          attachment_url = uploaded.attachment_url;
          attachment_name = uploaded.attachment_name;
        } else if (editingRecord && !removeExistingAttachment && existingAttachment?.url) {
          attachment_url = existingAttachment.url;
          attachment_name = existingAttachment.name;
        }
      }

      if (editingRecord) {
        const updated = await api.updateDisciplineRecord(editingRecord.id, {
          record_type: selectedType,
          record_date: recordDate,
          late_time: selectedType === 'late' ? lateTime : null,
          end_date: isDateRangeType && endDate ? endDate : null,
          day_period: effectiveDayPeriod,
          note,
          attachment_url,
          attachment_name
        });
        setDisciplineRecords((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        resetForm(selectedType);
        setIsSubmitting(false);
        await showAlert('แก้ไขข้อมูลเรียบร้อยแล้ว คะแนนได้รับการอัปเดตทันทีค่ะ', {
          type: 'success',
          title: 'แก้ไขสำเร็จ'
        });
        onClose();
      } else {
        const created = await api.createDisciplineRecord({
          user_id: employee.id,
          record_type: selectedType,
          record_date: recordDate,
          late_time: selectedType === 'late' ? lateTime : null,
          end_date: isDateRangeType && endDate ? endDate : null,
          day_period: effectiveDayPeriod,
          note,
          attachment_url,
          attachment_name,
          created_by: currentUser?.id || null
        });
        setDisciplineRecords((prev) => [created, ...prev]);
        resetForm(selectedType);
        setIsSubmitting(false);
        await showAlert(`บันทึก${activeMeta.label}เรียบร้อยแล้ว คะแนนได้รับการคำนวณใหม่ทันทีค่ะ`, {
          type: 'success',
          title: 'บันทึกสำเร็จ'
        });
        onClose();
      }
    } catch (err) {
      console.error('Save discipline record error:', err);
      setFormError(err?.message || 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (rec) => {
    if (isSubmitting) return;
    const meta = getDisciplineTypeMeta(rec.record_type);
    const refundPoints = rec.record_type === 'absent'
      ? getDisciplineAbsentDays(rec, holidays) * meta.penalty
      : meta.penalty;
    const confirmed = await showConfirm(
      `ต้องการลบรายการ "${meta.label}" วันที่ ${formatCycleDateDMY(rec.record_date)} ใช่หรือไม่?\nระบบจะคืนคะแนน ${formatScoreNumber(refundPoints)} คะแนนให้อัตโนมัติ`,
      { title: 'ยืนยันการลบรายการ', confirmText: 'ลบรายการ' }
    );
    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      await api.deleteDisciplineRecord(rec.id);
      setDisciplineRecords((prev) => prev.filter((item) => item.id !== rec.id));
      if (editingRecord?.id === rec.id) {
        resetForm(selectedType);
      }
      setIsSubmitting(false);
      await showAlert('ลบรายการเรียบร้อยแล้ว คะแนนได้รับการอัปเดตทันทีค่ะ', {
        type: 'success',
        title: 'ลบสำเร็จ'
      });
    } catch (err) {
      console.error('Delete discipline record error:', err);
      await showAlert(err?.message || 'ไม่สามารถลบรายการได้', {
        type: 'error',
        title: 'ลบไม่สำเร็จ'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalHistoryCount = scoreData.cycleDisciplineRecords.length + scoreData.dedupedLeaveAbsences.length + scoreData.dedupedLeaveSuspensions.length;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start md:items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))'
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="discipline-modal-title"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropMouseDownRef.current;
        backdropMouseDownRef.current = false;
        if (startedOnBackdrop && e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl flex flex-col overflow-hidden max-h-[calc(100svh-1.5rem)] md:max-h-[85dvh] min-h-0 shadow-2xl border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/50 shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={employee.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(employee.fullname)}&background=random`}
              alt={employee.fullname}
              width="48"
              height="48"
              className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(employee.fullname)}&background=random`;
              }}
            />
            <div className="min-w-0">
              <h3 id="discipline-modal-title" className="text-base font-extrabold text-[var(--text-main)] truncate">
                {employee.fullname}
              </h3>
              <p className="text-xs text-[var(--text-muted)] truncate">
                {employee.employee_id ? `รหัส ${employee.employee_id} • ` : ''}{agencyName} / {deptName}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border tabular-nums ${scoreData.tone.badgeClass}`}>
                  คะแนน {formatScoreNumber(scoreData.finalScore)} / 100
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                  <CalendarRange className="w-3 h-3" aria-hidden="true" />
                  {cycle.label}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าต่าง"
            disabled={isSubmitting}
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar space-y-5">
          {/* Type Selector Tabs */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-[var(--text-muted)]">เลือกประเภทการบันทึก</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" role="tablist" aria-label="ประเภทการบันทึกมาสาย ขาดงาน และใบเตือน">
              {DISCIPLINE_RECORD_TYPES.map((type) => {
                const Icon = TYPE_ICONS[type.key] || Clock;
                const isActive = selectedType === type.key;
                return (
                  <button
                    key={type.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    disabled={isSubmitting}
                    onClick={() => {
                      setSelectedType(type.key);
                      setFormError('');
                    }}
                    className={`min-h-[44px] px-2.5 py-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? type.activeTabClass
                        : 'bg-slate-50 dark:bg-slate-800/60 text-[var(--text-main)] border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="leading-tight text-center">{type.shortLabel}</span>
                    <span className={`text-[10px] font-semibold tabular-nums ${isActive ? 'text-white/90' : 'text-[var(--text-muted)]'}`}>
                      -{formatScoreNumber(type.penalty)}/{type.unit}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Record Form */}
          <form
            id="discipline-record-form"
            onSubmit={handleSubmit}
            className="rounded-2xl p-4 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[var(--text-main)]">
                {editingRecord ? `แก้ไขรายการ: ${activeMeta.label}` : `เพิ่มรายการ: ${activeMeta.label}`}
              </h4>
              {editingRecord && (
                <button
                  type="button"
                  onClick={() => resetForm(selectedType)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ยกเลิกการแก้ไข</span>
                </button>
              )}
            </div>

            <div className={`grid grid-cols-1 ${selectedType === 'late' || isDateRangeType ? 'sm:grid-cols-2' : ''} gap-3.5`}>
              <div>
                <label htmlFor="discipline-record-date" className="block text-xs font-bold text-[var(--text-main)] mb-1.5">
                  {isDateRangeType ? `วันที่เริ่ม${typeRangeLabel}` : 'วันที่'} <span className="text-rose-500">*</span>
                </label>
                <input
                  id="discipline-record-date"
                  type="date"
                  required
                  disabled={isSubmitting}
                  value={recordDate}
                  onChange={(e) => setRecordDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
                />
              </div>

              {selectedType === 'late' && (
                <div>
                  <label htmlFor="discipline-late-time" className="block text-xs font-bold text-[var(--text-main)] mb-1.5">
                    เวลาที่มาสาย <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="discipline-late-time"
                    type="time"
                    required
                    disabled={isSubmitting}
                    value={lateTime}
                    onChange={(e) => setLateTime(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
                  />
                </div>
              )}

              {isDateRangeType && (
                <div>
                  <label htmlFor="discipline-end-date" className="block text-xs font-bold text-[var(--text-main)] mb-1.5">
                    วันที่สิ้นสุด{typeRangeLabel} (ไม่บังคับ)
                  </label>
                  <input
                    id="discipline-end-date"
                    type="date"
                    min={recordDate || undefined}
                    disabled={isSubmitting}
                    value={endDate}
                    onChange={(e) => {
                      const nextEnd = e.target.value;
                      setEndDate(nextEnd);
                      if (nextEnd && recordDate && nextEnd > recordDate) {
                        setDayPeriod('Full');
                      }
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
                  />
                </div>
              )}
            </div>

            {isSingleDayAbsent && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[var(--text-main)]">ช่วงเวลาขาดงาน</p>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="ช่วงเวลาขาดงาน">
                  {[
                    { value: 'Full', label: 'ทั้งวัน (1 วัน)' },
                    { value: 'Morning', label: 'ครึ่งวันเช้า (0.5)' },
                    { value: 'Afternoon', label: 'ครึ่งวันบ่าย (0.5)' }
                  ].map((opt) => {
                    const active = dayPeriod === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={isSubmitting}
                        onClick={() => setDayPeriod(opt.value)}
                        className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                          active
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-[var(--text-main)] border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="discipline-note" className="block text-xs font-bold text-[var(--text-main)] mb-1.5">
                {selectedType === 'late' ? 'สาเหตุ / หมายเหตุ' : 'รายละเอียด / เหตุผล'} <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="discipline-note"
                rows={2}
                required
                disabled={isSubmitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  selectedType === 'late'
                    ? 'ระบุสาเหตุที่มาสาย เช่น รถติด, ฝนตก หรือรายละเอียดเพิ่มเติม'
                    : 'ระบุรายละเอียด เหตุผล หรือเลขที่เอกสารอ้างอิง'
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              />
            </div>

            {/* Optional Document Attachment (Verbal Warning / Written Warning / Suspension) */}
            {supportsAttachment && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="discipline-attachment" className="block text-xs font-bold text-[var(--text-main)]">
                    แนบเอกสารหลักฐาน <span className="font-normal text-[var(--text-muted)]">(ไม่บังคับ)</span>
                  </label>
                  <span className="text-[11px] text-[var(--text-muted)]">รูปภาพ (JPG, PNG, WebP) หรือ PDF ไม่เกิน 10 MB</span>
                </div>

                <input
                  ref={fileInputRef}
                  id="discipline-attachment"
                  type="file"
                  accept="image/*,.pdf"
                  disabled={isSubmitting || isCompressingAttachment}
                  onChange={handleAttachmentChange}
                  className="sr-only"
                />

                {!attachmentFile && (!existingAttachment || removeExistingAttachment) && (
                  <label
                    htmlFor="discipline-attachment"
                    className={`min-h-[44px] w-full px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 text-xs font-bold text-[var(--text-main)] flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isSubmitting || isCompressingAttachment ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    {isCompressingAttachment ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" aria-hidden="true" />
                        <span>กำลังเตรียมไฟล์...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        <span>เลือกไฟล์แนบเอกสาร</span>
                      </>
                    )}
                  </label>
                )}

                {attachmentFile && (
                  <div className="rounded-xl p-2.5 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-700/60 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {attachmentPreviewUrl ? (
                        <img
                          src={attachmentPreviewUrl}
                          alt="ตัวอย่างไฟล์แนบ"
                          width="40"
                          height="40"
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--text-main)] truncate">{attachmentFile.name}</p>
                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {(attachmentFile.size / 1024).toFixed(0)} KB • พร้อมอัปโหลด
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="ลบไฟล์ที่เลือก"
                      disabled={isSubmitting}
                      onClick={() => {
                        clearSelectedFile();
                        if (existingAttachment) setRemoveExistingAttachment(false);
                      }}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {!attachmentFile && existingAttachment && !removeExistingAttachment && (
                  <div className="rounded-xl p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                    <a
                      href={existingAttachment.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline min-w-0"
                    >
                      <Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{existingAttachment.name}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </a>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label
                        htmlFor="discipline-attachment"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-[var(--text-main)] cursor-pointer transition-colors"
                      >
                        เปลี่ยนไฟล์
                      </label>
                      <button
                        type="button"
                        aria-label="ลบเอกสารแนบเดิม"
                        disabled={isSubmitting}
                        onClick={() => setRemoveExistingAttachment(true)}
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Working-Calendar Validation / Summary for Absent & Suspension */}
            {isDateRangeType && recordDate && rangeCalendarInfo && (
              rangeValidationError ? (
                <div
                  role="alert"
                  className="rounded-xl p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <span>{rangeValidationError}</span>
                </div>
              ) : (
                <div className="rounded-xl p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                  <div className="font-bold tabular-nums">
                    จำนวนวันทำงานที่{typeRangeLabel}:{' '}
                    {selectedType === 'absent'
                      ? `${formatScoreNumber(effectiveAbsentDays)} วันทำงาน${formatDayPeriodSuffix(effectiveDayPeriod) ? ` (${formatDayPeriodSuffix(effectiveDayPeriod)})` : ''} (หัก ${formatScoreNumber(effectiveAbsentDays * activeMeta.penalty)} คะแนน)`
                      : `${rangeCalendarInfo.workingDays} วันทำงาน`}
                  </div>
                  {rangeCalendarInfo.excludedNonWorkingDays.length > 0 && (
                    <div className="text-[11px] text-emerald-700/90 dark:text-emerald-300/90">
                      ไม่นับวันหยุดระหว่างช่วง {rangeCalendarInfo.excludedNonWorkingDays.length} วัน:{' '}
                      {rangeCalendarInfo.excludedNonWorkingDays
                        .map((d) => `${formatCycleDateDMY(d.date)} (${d.type === 'sunday' ? 'อาทิตย์' : 'วันหยุด'})`)
                        .join(', ')}
                    </div>
                  )}
                </div>
              )
            )}

            {/* Overlap Notice for Option A (Absent & Suspension) */}
            {overlappingLeaveNotice && (
              <div className="rounded-xl p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-xs text-blue-800 dark:text-blue-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>
                  {selectedType === 'absent' ? (
                    <>พบใบลาขาดงานที่อนุมัติแล้วในช่วงเวลาเดียวกัน (<strong>{overlappingLeaveNotice.id}</strong>) ระบบจะนับจากรายการนี้แทนโดยไม่หักคะแนนซ้ำค่ะ</>
                  ) : (
                    <>พบใบลาพักงานที่อนุมัติแล้วในช่วงเวลาเดียวกัน (<strong>{overlappingLeaveNotice.id}</strong>) ระบบจะนับรวมเป็น <strong>1 ครั้ง (-5 คะแนน)</strong> โดยไม่หักคะแนนซ้ำค่ะ</>
                  )}
                </span>
              </div>
            )}

            {/* Outside Cycle Notice */}
            {targetCycleIfOutside && (
              <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>
                  วันที่ที่เลือกอยู่นอกรอบที่เปิดดูอยู่ — รายการนี้จะไปหักคะแนนในรอบ <strong>{targetCycleIfOutside.label}</strong>
                </span>
              </div>
            )}

            {/* Live Score Impact Preview */}
            <div className="rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">
                ผลต่อคะแนนรอบ {cycle.shortLabel}:
              </span>
              <span className="font-extrabold tabular-nums text-[var(--text-main)]">
                {formatScoreNumber(scoreData.finalScore)} →{' '}
                <span className={previewAfterScore < scoreData.finalScore ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                  {formatScoreNumber(previewAfterScore)} คะแนน
                </span>
                {isTargetInSelectedCycle && !editingRecord && !(selectedType === 'suspension' && overlappingLeaveNotice) && !(selectedType === 'absent' && overlappingLeaveNotice) && (
                  <span className="ml-1.5 text-rose-600 dark:text-rose-400">(-{formatScoreNumber(newPenaltyAmount)})</span>
                )}
              </span>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </p>
            )}
          </form>

          {/* Employee History in Selected Cycle */}
          <div className="space-y-2.5">
            <h4 className="text-sm font-extrabold text-[var(--text-main)]">
              ประวัติในรอบ {cycle.label} ({totalHistoryCount} รายการ)
            </h4>

            {totalHistoryCount === 0 ? (
              <div className="rounded-xl p-5 text-center border border-dashed border-slate-300 dark:border-slate-700 text-xs text-[var(--text-muted)]">
                ยังไม่มีประวัติมาสาย ใบเตือน หรือพักงานในรอบนี้
              </div>
            ) : (
              <div className="space-y-2">
                {scoreData.cycleDisciplineRecords.map((rec) => {
                  const meta = getDisciplineTypeMeta(rec.record_type);
                  const isEditingThis = editingRecord?.id === rec.id;
                  const isRangeRec = rec.record_type === 'suspension' || rec.record_type === 'absent';
                  const recRangeInfo = isRangeRec
                    ? calculateWorkingDaysInRange(rec.record_date, rec.end_date || rec.record_date, holidays)
                    : null;
                  const recAbsentDays = rec.record_type === 'absent' ? getDisciplineAbsentDays(rec, holidays) : 0;
                  const recPeriodLabel = rec.record_type === 'absent' ? formatDayPeriodSuffix(rec.day_period) : '';
                  const recPenalty = rec.record_type === 'absent'
                    ? recAbsentDays * meta.penalty
                    : meta.penalty;
                  return (
                    <div
                      key={rec.id}
                      className={`rounded-xl p-3 border flex items-start justify-between gap-3 transition-colors ${
                        isEditingThis
                          ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600'
                          : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/80'
                      }`}
                    >
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 text-[11px] font-bold rounded-md border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="text-xs font-bold text-[var(--text-main)] tabular-nums">
                            {formatCycleDateDMY(rec.record_date)}
                            {rec.end_date && rec.end_date !== rec.record_date ? ` - ${formatCycleDateDMY(rec.end_date)}` : ''}
                          </span>
                          {recRangeInfo && (
                            recRangeInfo.workingDays > 0 ? (
                              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                ({rec.record_type === 'absent' ? formatScoreNumber(recAbsentDays) : recRangeInfo.workingDays} วันทำงาน{recPeriodLabel ? ` - ${recPeriodLabel}` : ''})
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                (ตรงวันหยุด)
                              </span>
                            )
                          )}
                          {rec.record_type === 'late' && rec.late_time && (
                            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                              เวลา {formatLateTime(rec.late_time)} น.
                            </span>
                          )}
                          <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                            -{formatScoreNumber(recPenalty)}
                          </span>
                        </div>
                        {rec.note && (
                          <p className="text-xs text-[var(--text-muted)] break-words">{rec.note}</p>
                        )}
                        {rec.attachment_url && (
                          <a
                            href={rec.attachment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 text-[11px] font-bold hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors max-w-full"
                          >
                            <Paperclip className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{rec.attachment_name || 'ดูเอกสารแนบ'}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`แก้ไขรายการ ${meta.label} วันที่ ${formatCycleDateDMY(rec.record_date)}`}
                          disabled={isSubmitting}
                          onClick={() => handleStartEdit(rec)}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-amber-600 bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer disabled:opacity-50"
                        >
                          <Edit2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`ลบรายการ ${meta.label} วันที่ ${formatCycleDateDMY(rec.record_date)}`}
                          disabled={isSubmitting}
                          onClick={() => handleDelete(rec)}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-rose-600 bg-rose-100 dark:bg-rose-500/20 hover:bg-rose-200 dark:hover:bg-rose-500/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {scoreData.dedupedLeaveAbsences.map((req) => (
                  <div
                    key={`leave-abs-${req.id}`}
                    className="rounded-xl p-3 border bg-slate-50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-700/70 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 text-[11px] font-bold rounded-md border bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30">
                          ขาดงาน (จากใบลา)
                        </span>
                        <span className="text-xs font-bold text-[var(--text-main)] tabular-nums">
                          {formatCycleDateDMY(req.date_start)}
                          {req.date_end && req.date_end !== req.date_start ? ` - ${formatCycleDateDMY(req.date_end)}` : ''}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          ({formatScoreNumber(req.leave_duration)} วัน{formatDayPeriodSuffix(req.leave_period) ? ` - ${formatDayPeriodSuffix(req.leave_period)}` : ''})
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-muted)]">{req.id}</span>
                        <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                          -{formatScoreNumber(req.leave_duration)}
                        </span>
                      </div>
                      {req.description && (
                        <p className="text-xs text-[var(--text-muted)] break-words">{req.description}</p>
                      )}
                    </div>
                  </div>
                ))}

                {scoreData.dedupedLeaveSuspensions.map((req) => (
                  <div
                    key={`leave-${req.id}`}
                    className="rounded-xl p-3 border bg-slate-50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-700/70 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 text-[11px] font-bold rounded-md border bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/30">
                          พักงาน (จากใบลา)
                        </span>
                        <span className="text-xs font-bold text-[var(--text-main)] tabular-nums">
                          {formatCycleDateDMY(req.date_start)}
                          {req.date_end && req.date_end !== req.date_start ? ` - ${formatCycleDateDMY(req.date_end)}` : ''}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-muted)]">{req.id}</span>
                        <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">-5</span>
                      </div>
                      {req.description && (
                        <p className="text-xs text-[var(--text-muted)] break-words">{req.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Fixed Footer */}
        <div className="px-4 py-3.5 sm:px-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 shrink-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-[var(--text-main)] text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer disabled:opacity-50"
          >
            ปิดหน้าต่าง
          </button>
          <button
            type="submit"
            form="discipline-record-form"
            disabled={isSubmitting || isCompressingAttachment || Boolean(rangeValidationError)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>กำลังบันทึก...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{editingRecord ? 'บันทึกการแก้ไข' : `บันทึก${activeMeta.shortLabel}`}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
