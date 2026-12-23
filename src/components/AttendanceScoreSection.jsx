import React, { useMemo, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FileCheck2,
  HeartPulse,
  Briefcase,
  UserX,
  Clock,
  MessageSquareWarning,
  FileWarning,
  Ban,
  History,
  X,
  CalendarRange,
  Info,
  ShieldCheck,
  Paperclip
} from 'lucide-react';
import {
  calculateAttendanceScore,
  getCurrentScoreCycle,
  formatScoreNumber,
  formatCycleDateDMY,
  formatLateTime,
  getDisciplineTypeMeta,
  calculateWorkingDaysInRange,
  getDisciplineAbsentDays,
  formatDayPeriodSuffix
} from '../lib/attendanceScoreUtils';

const SCORE_RING_RADIUS = 56;
const SCORE_RING_CIRCUMFERENCE = 2 * Math.PI * SCORE_RING_RADIUS;

export default function AttendanceScoreSection({
  currentUser,
  requests = [],
  holidays = [],
  disciplineRecords = []
}) {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const backdropMouseDownRef = useRef(false);

  const cycle = useMemo(() => getCurrentScoreCycle(), []);

  const scoreData = useMemo(
    () =>
      calculateAttendanceScore({
        userId: currentUser?.id,
        requests,
        disciplineRecords,
        holidays,
        cycle
      }),
    [currentUser?.id, requests, disciplineRecords, holidays, cycle]
  );

  useEffect(() => {
    if (!isHistoryOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsHistoryOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHistoryOpen]);

  const progressFraction = Math.max(0, Math.min(1, scoreData.finalScore / scoreData.maxScore));
  const strokeDashoffset = SCORE_RING_CIRCUMFERENCE * (1 - progressFraction);
  const { breakdown, exemptLeaves, totals, tone } = scoreData;

  const breakdownItems = [
    {
      key: 'sickWithCert',
      label: 'ลาป่วยมีใบรับรองฯ',
      icon: FileCheck2,
      iconColor: 'text-rose-600 dark:text-rose-400',
      iconBg: 'bg-rose-50 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/20',
      valueText: `${formatScoreNumber(breakdown.sickWithCert.days)} วัน`,
      subText: `ได้ ${breakdown.sickWithCert.freeDays} วัน (เกิน -0.25/วัน)`,
      deduction: breakdown.sickWithCert.deduction
    },
    {
      key: 'sickWithoutCert',
      label: 'ลาป่วยไม่มีใบรับรองฯ',
      icon: HeartPulse,
      iconColor: 'text-orange-600 dark:text-orange-400',
      iconBg: 'bg-orange-50 dark:bg-orange-500/10 border-orange-200/70 dark:border-orange-500/20',
      valueText: `${formatScoreNumber(breakdown.sickWithoutCert.days)} วัน`,
      subText: 'หัก 0.50 คะแนน/วัน',
      deduction: breakdown.sickWithoutCert.deduction
    },
    {
      key: 'personalAndOther',
      label: 'ลากิจ & ลาอื่นๆ',
      icon: Briefcase,
      iconColor: 'text-blue-600 dark:text-blue-400',
      iconBg: 'bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20',
      valueText: `${formatScoreNumber(breakdown.personalAndOther.days)} วัน`,
      subText: 'ยกเว้นคลอด/บวช (-0.75/วัน)',
      deduction: breakdown.personalAndOther.deduction
    },
    {
      key: 'absent',
      label: 'ขาดงาน',
      icon: UserX,
      iconColor: 'text-red-600 dark:text-red-400',
      iconBg: 'bg-red-50 dark:bg-red-500/10 border-red-200/70 dark:border-red-500/20',
      valueText: `${formatScoreNumber(breakdown.absent.days)} วัน`,
      subText: 'หัก 1 คะแนน/วัน',
      deduction: breakdown.absent.deduction
    },
    {
      key: 'late',
      label: 'มาสาย',
      icon: Clock,
      iconColor: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20',
      valueText: `${breakdown.late.count} วัน`,
      subText: 'หัก 0.25 คะแนน/วัน',
      deduction: breakdown.late.deduction
    },
    {
      key: 'verbalWarning',
      label: 'ใบเตือนด้วยวาจา',
      icon: MessageSquareWarning,
      iconColor: 'text-orange-600 dark:text-orange-400',
      iconBg: 'bg-orange-50 dark:bg-orange-500/10 border-orange-200/70 dark:border-orange-500/20',
      valueText: `${breakdown.verbalWarning.count} ใบ`,
      subText: 'หัก 2 คะแนน/ใบ',
      deduction: breakdown.verbalWarning.deduction
    },
    {
      key: 'writtenWarning',
      label: 'ใบเตือนลายลักษณ์อักษร',
      icon: FileWarning,
      iconColor: 'text-rose-600 dark:text-rose-400',
      iconBg: 'bg-rose-50 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/20',
      valueText: `${breakdown.writtenWarning.count} ใบ`,
      subText: 'หัก 3 คะแนน/ใบ',
      deduction: breakdown.writtenWarning.deduction
    },
    {
      key: 'suspension',
      label: 'พักงาน',
      icon: Ban,
      iconColor: 'text-red-700 dark:text-red-400',
      iconBg: 'bg-red-50 dark:bg-red-500/10 border-red-200/70 dark:border-red-500/20',
      valueText: `${breakdown.suspension.count} ครั้ง`,
      subText: 'หัก 5 คะแนน/ครั้ง',
      deduction: breakdown.suspension.deduction
    }
  ];

  const historyBadgeCount = totals.disciplineRecordCount + totals.leaveSuspensionCount + totals.leaveAbsenceCount;

  return (
    <section aria-labelledby="attendance-score-heading" className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3
            id="attendance-score-heading"
            className="text-base md:text-lg font-extrabold text-[var(--text-main)] tracking-tight flex items-center gap-2"
          >
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>คะแนนขาด ลา มาสาย และใบเตือน</span>
          </h3>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 tabular-nums">
            <CalendarRange className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            รอบ {cycle.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsHistoryOpen(true)}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-[var(--card-border)] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
        >
          <History className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>ดูประวัติ &amp; เกณฑ์คะแนน</span>
          {historyBadgeCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 tabular-nums">
              {historyBadgeCount}
            </span>
          )}
        </button>
      </div>

      {/* Main Layout: Score Ring Hero (Left) + Breakdown Grid (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Score Ring Hero */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[var(--card-bg)] border border-slate-200 dark:border-[var(--card-border)] shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--text-muted)]">คะแนนประเมินคงเหลือ</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">นับเฉพาะใบลาที่อนุมัติแล้ว</p>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${tone.badgeClass}`}>
              {tone.label}
            </span>
          </div>

          {/* SVG Progress Ring */}
          <div className="flex items-center justify-center py-1">
            <div className="relative w-36 h-36 sm:w-40 sm:h-40 flex items-center justify-center">
              <svg
                viewBox="0 0 140 140"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label={`คะแนนคงเหลือ ${formatScoreNumber(scoreData.finalScore)} จาก 100 คะแนน`}
              >
                <circle
                  cx="70"
                  cy="70"
                  r={SCORE_RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-slate-200 dark:text-slate-800"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={SCORE_RING_RADIUS}
                  fill="none"
                  stroke={tone.stroke}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={SCORE_RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500 motion-safe:ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className={`text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none ${tone.textClass}`}>
                  {formatScoreNumber(scoreData.finalScore)}
                </span>
                <span className="text-[11px] font-bold text-[var(--text-muted)] mt-1 tabular-nums">
                  / {scoreData.maxScore} คะแนน
                </span>
              </div>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 px-3 py-2">
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">คะแนนเต็ม</div>
              <div className="text-base font-extrabold text-[var(--text-main)] tabular-nums mt-0.5">
                {scoreData.maxScore}
              </div>
            </div>
            <div className={`rounded-xl border px-3 py-2 ${scoreData.totalDeduction > 0 ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/40' : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/60'}`}>
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">หักคะแนนสะสม</div>
              <div className={`text-base font-extrabold tabular-nums mt-0.5 ${scoreData.totalDeduction > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--text-main)]'}`}>
                {scoreData.totalDeduction > 0 ? `-${formatScoreNumber(scoreData.totalDeduction)}` : '0'}
              </div>
            </div>
          </div>

          {scoreData.isFloored && (
            <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 rounded-xl px-3 py-2">
              คะแนนคงเหลือปรับต่ำสุดที่ 0 คะแนน (ยอดหักจริงสะสม -{formatScoreNumber(scoreData.totalDeduction)} คะแนน)
            </p>
          )}
        </div>

        {/* Right: 8-Category Breakdown Grid */}
        <div className="lg:col-span-8 flex flex-col justify-between gap-3">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 flex-1">
            {breakdownItems.map((item) => {
              const Icon = item.icon;
              const hasDeduction = item.deduction > 0;
              return (
                <div
                  key={item.key}
                  className={`rounded-2xl p-3.5 bg-white dark:bg-[var(--card-bg)] border transition-colors flex flex-col justify-between gap-2.5 shadow-sm ${
                    hasDeduction
                      ? 'border-rose-200/90 dark:border-rose-800/50'
                      : 'border-slate-200 dark:border-[var(--card-border)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${item.iconBg}`}>
                      <Icon className={`w-4 h-4 ${item.iconColor}`} aria-hidden="true" />
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
                        hasDeduction
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {hasDeduction ? `-${formatScoreNumber(item.deduction)}` : '0'}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-main)] leading-snug truncate" title={item.label}>
                      {item.label}
                    </div>
                    <div className="text-lg font-black text-[var(--text-main)] tabular-nums mt-0.5">
                      {item.valueText}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                      {item.subText}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Non-deducted Leaves Summary Bar */}
          <div className="rounded-2xl px-4 py-2.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-[var(--card-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ไม่หักคะแนน:
              </span>
              <span className="tabular-nums">
                ลาพักร้อน <strong className="text-[var(--text-main)]">{formatScoreNumber(exemptLeaves.annualDays)}</strong> วัน
              </span>
              <span aria-hidden="true">•</span>
              <span className="tabular-nums">
                ลาคลอด <strong className="text-[var(--text-main)]">{formatScoreNumber(exemptLeaves.maternityDays)}</strong> วัน
              </span>
              <span aria-hidden="true">•</span>
              <span className="tabular-nums">
                ลาบวช <strong className="text-[var(--text-main)]">{formatScoreNumber(exemptLeaves.ordainDays)}</strong> วัน
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* History & Rules Modal (iOS Safari Compliant + Portal) */}
      {isHistoryOpen && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start md:items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-history-modal-title"
          onMouseDown={(e) => {
            backdropMouseDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const startedOnBackdrop = backdropMouseDownRef.current;
            backdropMouseDownRef.current = false;
            if (startedOnBackdrop && e.target === e.currentTarget) {
              setIsHistoryOpen(false);
            }
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl flex flex-col overflow-hidden max-h-[calc(100svh-1.5rem)] md:max-h-[85dvh] min-h-0 shadow-2xl border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Fixed Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/50 shrink-0 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 id="attendance-history-modal-title" className="text-base font-extrabold text-[var(--text-main)] truncate">
                  ประวัติมาสาย ใบเตือน &amp; เกณฑ์การหักคะแนน
                </h4>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                  รอบประเมิน {cycle.label} • คะแนนคงเหลือ {formatScoreNumber(scoreData.finalScore)} / 100
                </p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setIsHistoryOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar space-y-5">
              {/* Recorded Late / Warnings / Suspensions */}
              <div className="space-y-2.5">
                <h5 className="text-sm font-bold text-[var(--text-main)]">
                  ประวัติมาสาย ใบเตือน และพักงานของคุณ ({historyBadgeCount} รายการ)
                </h5>

                {historyBadgeCount === 0 ? (
                  <div className="rounded-xl p-6 text-center bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    เยี่ยมมากค่ะ ไม่มีประวัติมาสาย ใบเตือน หรือพักงานในรอบ {cycle.label}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {scoreData.cycleDisciplineRecords.map((rec) => {
                      const meta = getDisciplineTypeMeta(rec.record_type);
                      const isAbsent = rec.record_type === 'absent';
                      const rangeInfo = isAbsent || rec.record_type === 'suspension'
                        ? calculateWorkingDaysInRange(rec.record_date, rec.end_date || rec.record_date, holidays)
                        : null;
                      const absentDays = isAbsent ? getDisciplineAbsentDays(rec, holidays) : 0;
                      const periodLabel = isAbsent ? formatDayPeriodSuffix(rec.day_period) : '';
                      const penaltyValue = isAbsent ? absentDays * meta.penalty : meta.penalty;
                      return (
                        <div
                          key={rec.id}
                          className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 text-[11px] font-bold rounded-md border ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                              <span className="text-xs font-bold text-[var(--text-main)] tabular-nums">
                                {formatCycleDateDMY(rec.record_date)}
                                {rec.end_date && rec.end_date !== rec.record_date ? ` - ${formatCycleDateDMY(rec.end_date)}` : ''}
                              </span>
                              {rangeInfo && (
                                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                  ({isAbsent ? formatScoreNumber(absentDays) : rangeInfo.workingDays} วันทำงาน{periodLabel ? ` - ${periodLabel}` : ''})
                                </span>
                              )}
                              {rec.record_type === 'late' && rec.late_time && (
                                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                                  เวลา {formatLateTime(rec.late_time)} น.
                                </span>
                              )}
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
                              </a>
                            )}
                          </div>
                          <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                            -{formatScoreNumber(penaltyValue)}
                          </span>
                        </div>
                      );
                    })}

                    {scoreData.dedupedLeaveAbsences.map((req) => (
                      <div
                        key={`leave-abs-${req.id}`}
                        className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-3"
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
                          </div>
                          {req.description && (
                            <p className="text-xs text-[var(--text-muted)] break-words">{req.description}</p>
                          )}
                        </div>
                        <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                          -{formatScoreNumber(req.leave_duration)}
                        </span>
                      </div>
                    ))}

                    {scoreData.dedupedLeaveSuspensions.map((req) => (
                      <div
                        key={`leave-${req.id}`}
                        className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-3"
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
                          </div>
                          {req.description && (
                            <p className="text-xs text-[var(--text-muted)] break-words">{req.description}</p>
                          )}
                        </div>
                        <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                          -5
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Scoring Rules Reference */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h5 className="text-sm font-bold text-[var(--text-main)]">เกณฑ์การคำนวณคะแนน (เต็ม 100 / ต่ำสุด 0)</h5>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 px-3 font-bold">รายการ</th>
                        <th className="py-2 px-3 font-bold text-right">อัตราหักคะแนน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[var(--text-main)]">
                      <tr><td className="py-2 px-3">ลาป่วยมีใบรับรองแพทย์</td><td className="py-2 px-3 text-right font-semibold tabular-nums">ได้ 12 วัน / เกิน -0.25/วัน</td></tr>
                      <tr><td className="py-2 px-3">ลาป่วยไม่มีใบรับรองแพทย์</td><td className="py-2 px-3 text-right font-semibold tabular-nums">-0.50 คะแนน/วัน</td></tr>
                      <tr><td className="py-2 px-3">ลากิจทุกประเภท &amp; ลาอื่นๆ (ยกเว้นลาคลอด, ลาบวช)</td><td className="py-2 px-3 text-right font-semibold tabular-nums">-0.75 คะแนน/วัน</td></tr>
                      <tr><td className="py-2 px-3">ขาดงาน (ไม่หักซ้ำหากวันที่ตรงกับใบลาขาดงาน)</td><td className="py-2 px-3 text-right font-semibold tabular-nums">-1 คะแนน/วัน</td></tr>
                      <tr><td className="py-2 px-3">มาสาย</td><td className="py-2 px-3 text-right font-semibold tabular-nums">-0.25 คะแนน/วัน</td></tr>
                      <tr><td className="py-2 px-3">ใบเตือนด้วยวาจา</td><td className="py-2 px-3 text-right font-semibold tabular-nums">-2 คะแนน/ใบ</td></tr>
                      <tr><td className="py-2 px-3">ใบเตือนด้วยลายลักษณ์อักษร</td><td className="py-2 px-3 text-right font-semibold tabular-nums">-3 คะแนน/ใบ</td></tr>
                      <tr><td className="py-2 px-3">พักงาน (ไม่หักซ้ำหากวันที่ตรงกับใบลาพักงาน)</td><td className="py-2 px-3 text-right font-semibold tabular-nums">-5 คะแนน/ครั้ง</td></tr>
                      <tr><td className="py-2 px-3">ลาพักร้อน / ลาคลอด / ลาบวช</td><td className="py-2 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">ไม่หักคะแนน (0)</td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  * นับเฉพาะใบลาที่มีสถานะ <strong>อนุมัติแล้ว (Approved)</strong> ในรอบวันที่ <strong>21 พ.ย. – 20 พ.ย.</strong>
                </p>
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 shrink-0 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                className="px-5 py-2.5 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}
