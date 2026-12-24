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
  TrendingUp,
  Paperclip,
  CheckCircle2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  calculateAttendanceScore,
  getCurrentScoreCycle,
  getCurrentSalaryScoreCycle,
  formatScoreNumber,
  formatCycleDateDMY,
  formatLateTime,
  getDisciplineTypeMeta,
  calculateWorkingDaysInRange,
  getDisciplineAbsentDays,
  formatDayPeriodSuffix,
  DASHBOARD_SCORE_SALARY_PERM_ID,
  DASHBOARD_SCORE_BONUS_PERM_ID,
  isDashboardScoreCardVisible
} from '../lib/attendanceScoreUtils';

const SCORE_RING_RADIUS = 46;
const SCORE_RING_CIRCUMFERENCE = 2 * Math.PI * SCORE_RING_RADIUS;

const CARD_THEMES = {
  salary: {
    topBorder: 'border-t-4 border-t-indigo-500',
    icon: TrendingUp,
    purposeBadge:
      'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30',
    cycleBadge:
      'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    toggleText: 'text-indigo-700 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200'
  },
  bonus: {
    topBorder: 'border-t-4 border-t-amber-500',
    icon: ShieldCheck,
    purposeBadge:
      'bg-amber-100 text-amber-800 border-amber-300/80 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30',
    cycleBadge:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    toggleText: 'text-amber-800 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-200'
  }
};

const buildBreakdownItems = (scoreData) => {
  const { breakdown } = scoreData;
  return [
    {
      key: 'sickWithCert',
      label: 'ลาป่วยมีใบรับรองฯ',
      icon: FileCheck2,
      iconColor: 'text-rose-600 dark:text-rose-400',
      valueText: `${formatScoreNumber(breakdown.sickWithCert.days)} วัน`,
      subText: `ได้ ${breakdown.sickWithCert.freeDays} วัน (เกิน -0.25/วัน)`,
      deduction: breakdown.sickWithCert.deduction
    },
    {
      key: 'sickWithoutCert',
      label: 'ลาป่วยไม่มีใบรับรองฯ',
      icon: HeartPulse,
      iconColor: 'text-orange-600 dark:text-orange-400',
      valueText: `${formatScoreNumber(breakdown.sickWithoutCert.days)} วัน`,
      subText: 'หัก 0.50 คะแนน/วัน',
      deduction: breakdown.sickWithoutCert.deduction
    },
    {
      key: 'personalAndOther',
      label: 'ลากิจ & ลาอื่นๆ',
      icon: Briefcase,
      iconColor: 'text-blue-600 dark:text-blue-400',
      valueText: `${formatScoreNumber(breakdown.personalAndOther.days)} วัน`,
      subText: 'ยกเว้นคลอด/บวช (-0.75/วัน)',
      deduction: breakdown.personalAndOther.deduction
    },
    {
      key: 'absent',
      label: 'ขาดงาน',
      icon: UserX,
      iconColor: 'text-red-600 dark:text-red-400',
      valueText: `${formatScoreNumber(breakdown.absent.days)} วัน`,
      subText: 'หัก 1 คะแนน/วัน',
      deduction: breakdown.absent.deduction
    },
    {
      key: 'late',
      label: 'มาสาย',
      icon: Clock,
      iconColor: 'text-amber-600 dark:text-amber-400',
      valueText: `${breakdown.late.count} วัน`,
      subText: 'หัก 0.25 คะแนน/วัน',
      deduction: breakdown.late.deduction
    },
    {
      key: 'verbalWarning',
      label: 'ใบเตือนด้วยวาจา',
      icon: MessageSquareWarning,
      iconColor: 'text-orange-600 dark:text-orange-400',
      valueText: `${breakdown.verbalWarning.count} ใบ`,
      subText: 'หัก 2 คะแนน/ใบ',
      deduction: breakdown.verbalWarning.deduction
    },
    {
      key: 'writtenWarning',
      label: 'ใบเตือนลายลักษณ์อักษร',
      icon: FileWarning,
      iconColor: 'text-rose-600 dark:text-rose-400',
      valueText: `${breakdown.writtenWarning.count} ใบ`,
      subText: 'หัก 3 คะแนน/ใบ',
      deduction: breakdown.writtenWarning.deduction
    },
    {
      key: 'suspension',
      label: 'พักงาน',
      icon: Ban,
      iconColor: 'text-red-700 dark:text-red-400',
      valueText: `${breakdown.suspension.count} ครั้ง`,
      subText: 'หัก 5 คะแนน/ครั้ง',
      deduction: breakdown.suspension.deduction
    }
  ];
};

export default function AttendanceScoreSection({
  currentUser,
  requests = [],
  holidays = [],
  disciplineRecords = [],
  permissions = []
}) {
  const [expandedCards, setExpandedCards] = useState({ salary: false, bonus: false });
  const [activeModalKey, setActiveModalKey] = useState(null);
  const backdropMouseDownRef = useRef(false);

  const showSalaryCard = isDashboardScoreCardVisible(permissions, DASHBOARD_SCORE_SALARY_PERM_ID, currentUser?.role);
  const showBonusCard = isDashboardScoreCardVisible(permissions, DASHBOARD_SCORE_BONUS_PERM_ID, currentUser?.role);

  const salaryCycle = useMemo(() => getCurrentSalaryScoreCycle(), []);
  const bonusCycle = useMemo(() => getCurrentScoreCycle(), []);

  const salaryScore = useMemo(
    () =>
      calculateAttendanceScore({
        userId: currentUser?.id,
        requests,
        disciplineRecords,
        holidays,
        cycle: salaryCycle
      }),
    [currentUser?.id, requests, disciplineRecords, holidays, salaryCycle]
  );

  const bonusScore = useMemo(
    () =>
      calculateAttendanceScore({
        userId: currentUser?.id,
        requests,
        disciplineRecords,
        holidays,
        cycle: bonusCycle
      }),
    [currentUser?.id, requests, disciplineRecords, holidays, bonusCycle]
  );

  const cards = useMemo(
    () => [
      {
        key: 'salary',
        purposeLabel: 'สำหรับประเมินปรับเงินเดือน',
        cycle: salaryCycle,
        ruleRangeLabel: salaryCycle.ruleRangeLabel || '21 มี.ค. – 20 มี.ค.',
        scoreData: salaryScore,
        breakdownItems: buildBreakdownItems(salaryScore),
        historyBadgeCount:
          salaryScore.totals.disciplineRecordCount +
          salaryScore.totals.leaveSuspensionCount +
          salaryScore.totals.leaveAbsenceCount
      },
      {
        key: 'bonus',
        purposeLabel: 'สำหรับประเมินโบนัส',
        cycle: bonusCycle,
        ruleRangeLabel: bonusCycle.ruleRangeLabel || '21 พ.ย. – 20 พ.ย.',
        scoreData: bonusScore,
        breakdownItems: buildBreakdownItems(bonusScore),
        historyBadgeCount:
          bonusScore.totals.disciplineRecordCount +
          bonusScore.totals.leaveSuspensionCount +
          bonusScore.totals.leaveAbsenceCount
      }
    ],
    [salaryCycle, bonusCycle, salaryScore, bonusScore]
  );

  const activeModalCard = activeModalKey ? cards.find((c) => c.key === activeModalKey) || null : null;

  useEffect(() => {
    if (!activeModalKey) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setActiveModalKey(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModalKey]);

  const toggleExpand = (key) => {
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const visibleCards = cards.filter((c) => (c.key === 'salary' ? showSalaryCard : showBonusCard));

  if (visibleCards.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="attendance-score-heading" className="space-y-4">
      {/* Unified Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id="attendance-score-heading"
          className="text-base md:text-lg font-extrabold text-[var(--text-main)] tracking-tight flex items-center gap-2"
        >
          <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>คะแนนขาด ลา มาสาย และใบเตือน</span>
        </h3>
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          นับเฉพาะใบลาที่อนุมัติแล้ว
        </span>
      </div>

      {/* Dual Compact Hero Cards (Side-by-side when both visible) */}
      <div className={visibleCards.length === 2 ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-start' : 'grid grid-cols-1 gap-4 items-start'}>
        {visibleCards.map((card) => {
          const theme = CARD_THEMES[card.key];
          const HeaderIcon = theme.icon;
          const { scoreData, breakdownItems, historyBadgeCount } = card;
          const { exemptLeaves, tone } = scoreData;
          const progressFraction = Math.max(0, Math.min(1, scoreData.finalScore / scoreData.maxScore));
          const strokeDashoffset = SCORE_RING_CIRCUMFERENCE * (1 - progressFraction);
          const deductedItems = breakdownItems.filter((item) => item.deduction > 0);
          const isExpanded = Boolean(expandedCards[card.key]);
          const detailId = `attendance-detail-${card.key}`;

          return (
            <article
              key={card.key}
              className={`rounded-3xl bg-white dark:bg-[var(--card-bg)] border border-slate-200 dark:border-[var(--card-border)] ${theme.topBorder} shadow-sm p-5 flex flex-col justify-between`}
            >
              <div>
                {/* Card Header: Highlighted Purpose Badge + Cycle Pill */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs sm:text-sm font-extrabold border ${theme.purposeBadge}`}
                  >
                    <HeaderIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{card.purposeLabel}</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border tabular-nums ${theme.cycleBadge}`}
                  >
                    <CalendarRange className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    รอบ {card.cycle.label}
                  </span>
                </div>

                {/* Compact Horizontal Score Hero */}
                <div className="flex items-center gap-4 sm:gap-5">
                  <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
                    <svg
                      viewBox="0 0 112 112"
                      className="w-full h-full -rotate-90"
                      role="img"
                      aria-label={`คะแนนคงเหลือ${card.purposeLabel} ${formatScoreNumber(scoreData.finalScore)} จาก 100 คะแนน`}
                    >
                      <circle
                        cx="56"
                        cy="56"
                        r={SCORE_RING_RADIUS}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="10"
                        className="text-slate-200 dark:text-slate-800"
                      />
                      <circle
                        cx="56"
                        cy="56"
                        r={SCORE_RING_RADIUS}
                        fill="none"
                        stroke={tone.stroke}
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={SCORE_RING_CIRCUMFERENCE}
                        strokeDashoffset={strokeDashoffset}
                        className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500 motion-safe:ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
                      <span className={`text-2xl sm:text-3xl font-black tracking-tight tabular-nums ${tone.textClass}`}>
                        {formatScoreNumber(scoreData.finalScore)}
                      </span>
                      <span className="text-xs font-bold text-[var(--text-muted)] mt-1 tabular-nums">
                        / {scoreData.maxScore}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base sm:text-lg font-extrabold text-[var(--text-main)]">
                        คะแนนคงเหลือ
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${tone.badgeClass}`}>
                        {tone.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm tabular-nums">
                      <span className="text-[var(--text-muted)]">
                        คะแนนเต็ม <strong className="text-[var(--text-main)]">{scoreData.maxScore}</strong>
                      </span>
                      <span className="text-[var(--text-muted)]">
                        หักสะสม{' '}
                        <strong
                          className={
                            scoreData.totalDeduction > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-[var(--text-main)]'
                          }
                        >
                          {scoreData.totalDeduction > 0 ? `-${formatScoreNumber(scoreData.totalDeduction)}` : '0'}
                        </strong>
                      </span>
                    </div>

                    {scoreData.isFloored && (
                      <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 rounded-xl px-2.5 py-1.5">
                        คะแนนปรับต่ำสุดที่ 0 (ยอดหักจริง -{formatScoreNumber(scoreData.totalDeduction)})
                      </p>
                    )}
                  </div>
                </div>

                {/* Smart Summary Pills (only deducted items, or clean emerald badge) */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {deductedItems.length > 0 ? (
                    deductedItems.map((item) => (
                      <span
                        key={item.key}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30 tabular-nums"
                      >
                        <span>
                          {item.label} {item.valueText}
                        </span>
                        <span className="font-black">-{formatScoreNumber(item.deduction)}</span>
                      </span>
                    ))
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>ยังไม่มีรายการที่ถูกหักคะแนนในรอบนี้</span>
                    </span>
                  )}
                </div>

                {/* Expandable 8-Category Breakdown */}
                {isExpanded && (
                  <div
                    id={detailId}
                    className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1">
                      {breakdownItems.map((item) => {
                        const Icon = item.icon;
                        const hasDeduction = item.deduction > 0;
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-2 py-2 px-1.5 border-b border-slate-100 dark:border-slate-800/80 ${
                              hasDeduction ? 'bg-rose-50/50 dark:bg-rose-500/5 rounded-lg' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon className={`w-4 h-4 shrink-0 ${item.iconColor}`} aria-hidden="true" />
                              <div className="min-w-0">
                                <div
                                  className={`text-xs font-bold leading-snug truncate ${
                                    hasDeduction ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                                  }`}
                                  title={item.label}
                                >
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] leading-tight truncate">
                                  {item.subText}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 tabular-nums text-xs">
                              <span
                                className={
                                  hasDeduction ? 'font-bold text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                                }
                              >
                                {item.valueText}
                              </span>
                              <span
                                className={`min-w-[44px] text-center px-1.5 py-0.5 rounded-full font-extrabold ${
                                  hasDeduction
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {hasDeduction ? `-${formatScoreNumber(item.deduction)}` : '0'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Non-deducted Leaves Bar */}
                    <div className="rounded-xl px-3.5 py-2 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-[var(--card-border)] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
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
                )}
              </div>

              {/* Card Footer Actions */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={detailId}
                  onClick={() => toggleExpand(card.key)}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 min-h-[40px] rounded-xl text-xs font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${theme.toggleText}`}
                >
                  <span>{isExpanded ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดทั้ง 8 หมวด'}</span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveModalKey(card.key)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                  <span>ดูประวัติ &amp; เกณฑ์</span>
                  {historyBadgeCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[11px] font-extrabold rounded-full bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 tabular-nums">
                      {historyBadgeCount}
                    </span>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* History & Rules Modal (iOS Safari Compliant + Portal + Enlarged Typography) */}
      {activeModalCard && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start md:items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`attendance-score-${activeModalCard.key}-modal-title`}
          onMouseDown={(e) => {
            backdropMouseDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const startedOnBackdrop = backdropMouseDownRef.current;
            backdropMouseDownRef.current = false;
            if (startedOnBackdrop && e.target === e.currentTarget) {
              setActiveModalKey(null);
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
                <h4
                  id={`attendance-score-${activeModalCard.key}-modal-title`}
                  className="text-lg sm:text-xl font-extrabold text-[var(--text-main)] truncate"
                >
                  ประวัติมาสาย ใบเตือน &amp; เกณฑ์การหักคะแนน
                </h4>
                <p className="text-sm text-[var(--text-muted)] mt-1 tabular-nums flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-extrabold border ${
                      CARD_THEMES[activeModalCard.key].purposeBadge
                    }`}
                  >
                    {activeModalCard.purposeLabel}
                  </span>
                  <span>
                    รอบประเมิน {activeModalCard.cycle.label} • คะแนนคงเหลือ{' '}
                    {formatScoreNumber(activeModalCard.scoreData.finalScore)} / 100
                  </span>
                </p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setActiveModalKey(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar space-y-5">
              {/* Recorded Late / Warnings / Suspensions */}
              <div className="space-y-2.5">
                <h5 className="text-base font-bold text-[var(--text-main)]">
                  ประวัติมาสาย ใบเตือน และพักงานของคุณ ({activeModalCard.historyBadgeCount} รายการ)
                </h5>

                {activeModalCard.historyBadgeCount === 0 ? (
                  <div className="rounded-xl p-6 text-center bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/40 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                    เยี่ยมมากค่ะ ไม่มีประวัติมาสาย ใบเตือน หรือพักงานในรอบ {activeModalCard.cycle.label}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeModalCard.scoreData.cycleDisciplineRecords.map((rec) => {
                      const meta = getDisciplineTypeMeta(rec.record_type);
                      const isAbsent = rec.record_type === 'absent';
                      const rangeInfo =
                        isAbsent || rec.record_type === 'suspension'
                          ? calculateWorkingDaysInRange(rec.record_date, rec.end_date || rec.record_date, holidays)
                          : null;
                      const absentDays = isAbsent ? getDisciplineAbsentDays(rec, holidays) : 0;
                      const periodLabel = isAbsent ? formatDayPeriodSuffix(rec.day_period) : '';
                      const penaltyValue = isAbsent ? absentDays * meta.penalty : meta.penalty;
                      return (
                        <div
                          key={rec.id}
                          className="rounded-xl p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2.5 py-1 text-xs sm:text-sm font-bold rounded-md border ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                              <span className="text-sm sm:text-[15px] font-bold text-[var(--text-main)] tabular-nums">
                                {formatCycleDateDMY(rec.record_date)}
                                {rec.end_date && rec.end_date !== rec.record_date
                                  ? ` - ${formatCycleDateDMY(rec.end_date)}`
                                  : ''}
                              </span>
                              {rangeInfo && (
                                <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                  ({isAbsent ? formatScoreNumber(absentDays) : rangeInfo.workingDays} วันทำงาน
                                  {periodLabel ? ` - ${periodLabel}` : ''})
                                </span>
                              )}
                              {rec.record_type === 'late' && rec.late_time && (
                                <span className="text-sm sm:text-[15px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                                  เวลา {formatLateTime(rec.late_time)} น.
                                </span>
                              )}
                            </div>
                            {rec.note && (
                              <p className="text-sm leading-relaxed text-[var(--text-muted)] break-words">{rec.note}</p>
                            )}
                            {rec.attachment_url && (
                              <a
                                href={rec.attachment_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 text-xs sm:text-sm font-bold hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors max-w-full"
                              >
                                <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{rec.attachment_name || 'ดูเอกสารแนบ'}</span>
                              </a>
                            )}
                          </div>
                          <span className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                            -{formatScoreNumber(penaltyValue)}
                          </span>
                        </div>
                      );
                    })}

                    {activeModalCard.scoreData.dedupedLeaveAbsences.map((req) => (
                      <div
                        key={`leave-abs-${req.id}`}
                        className="rounded-xl p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-1 text-xs sm:text-sm font-bold rounded-md border bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30">
                              ขาดงาน (จากใบลา)
                            </span>
                            <span className="text-sm sm:text-[15px] font-bold text-[var(--text-main)] tabular-nums">
                              {formatCycleDateDMY(req.date_start)}
                              {req.date_end && req.date_end !== req.date_start
                                ? ` - ${formatCycleDateDMY(req.date_end)}`
                                : ''}
                            </span>
                            <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                              ({formatScoreNumber(req.leave_duration)} วัน
                              {formatDayPeriodSuffix(req.leave_period)
                                ? ` - ${formatDayPeriodSuffix(req.leave_period)}`
                                : ''}
                              )
                            </span>
                            <span className="text-xs font-mono text-[var(--text-muted)]">{req.id}</span>
                          </div>
                          {req.description && (
                            <p className="text-sm leading-relaxed text-[var(--text-muted)] break-words">
                              {req.description}
                            </p>
                          )}
                        </div>
                        <span className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                          -{formatScoreNumber(req.leave_duration)}
                        </span>
                      </div>
                    ))}

                    {activeModalCard.scoreData.dedupedLeaveSuspensions.map((req) => (
                      <div
                        key={`leave-${req.id}`}
                        className="rounded-xl p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-1 text-xs sm:text-sm font-bold rounded-md border bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/30">
                              พักงาน (จากใบลา)
                            </span>
                            <span className="text-sm sm:text-[15px] font-bold text-[var(--text-main)] tabular-nums">
                              {formatCycleDateDMY(req.date_start)}
                              {req.date_end && req.date_end !== req.date_start
                                ? ` - ${formatCycleDateDMY(req.date_end)}`
                                : ''}
                            </span>
                            <span className="text-xs font-mono text-[var(--text-muted)]">{req.id}</span>
                          </div>
                          {req.description && (
                            <p className="text-sm leading-relaxed text-[var(--text-muted)] break-words">
                              {req.description}
                            </p>
                          )}
                        </div>
                        <span className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                          -5
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Scoring Rules Reference */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h5 className="text-base font-bold text-[var(--text-main)]">เกณฑ์การคำนวณคะแนน (เต็ม 100 / ต่ำสุด 0)</h5>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-sm">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2.5 px-3.5 font-bold">รายการ</th>
                        <th className="py-2.5 px-3.5 font-bold text-right">อัตราหักคะแนน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[var(--text-main)]">
                      <tr>
                        <td className="py-2.5 px-3.5">ลาป่วยมีใบรับรองแพทย์</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">
                          ได้ 12 วัน / เกิน -0.25/วัน
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">ลาป่วยไม่มีใบรับรองแพทย์</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">-0.50 คะแนน/วัน</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">ลากิจทุกประเภท &amp; ลาอื่นๆ (ยกเว้นลาคลอด, ลาบวช)</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">-0.75 คะแนน/วัน</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">ขาดงาน (ไม่หักซ้ำหากวันที่ตรงกับใบลาขาดงาน)</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">-1 คะแนน/วัน</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">มาสาย</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">-0.25 คะแนน/วัน</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">ใบเตือนด้วยวาจา</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">-2 คะแนน/ใบ</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">ใบเตือนด้วยลายลักษณ์อักษร</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">-3 คะแนน/ใบ</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">พักงาน (ไม่หักซ้ำหากวันที่ตรงกับใบลาพักงาน)</td>
                        <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">-5 คะแนน/ครั้ง</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5">ลาพักร้อน / ลาคลอด / ลาบวช</td>
                        <td className="py-2.5 px-3.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                          ไม่หักคะแนน (0)
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                  * นับเฉพาะใบลาที่มีสถานะ <strong>อนุมัติแล้ว (Approved)</strong> ในรอบวันที่{' '}
                  <strong>{activeModalCard.ruleRangeLabel}</strong>
                </p>
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 shrink-0 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModalKey(null)}
                className="px-5 py-2.5 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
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
