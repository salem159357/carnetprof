import React, { useMemo } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  TrendingUp,
  UserCheck,
  Users,
  AlertTriangle,
} from 'lucide-react';
import type {
  AcademicYear,
  ActiveTab,
  AppLanguage,
  AttendanceRecord,
  EvalConfig,
  GradeRecord,
  Period,
  SchoolClass,
  ScheduleSlot,
  Student,
} from '../types';
import { computeStudentAverage } from '../utils/grades';
import { DAY_NAMES_BY_LANG, t } from '../i18n/translations';

interface DashboardViewProps {
  activeYear: AcademicYear | undefined;
  periods: Period[];
  activePeriodId: string;
  onSelectPeriod: (id: string) => void;
  classes: SchoolClass[];
  students: Student[];
  grades: GradeRecord[];
  evalConfigs: EvalConfig[];
  attendance: AttendanceRecord[];
  schedules: ScheduleSlot[];
  lang?: AppLanguage;
  onNavigate: (tab: ActiveTab, classId?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  activeYear,
  periods,
  activePeriodId,
  onSelectPeriod,
  classes,
  students,
  grades,
  evalConfigs,
  attendance,
  schedules,
  lang = 'fr',
  onNavigate,
}) => {
  const dayNames = DAY_NAMES_BY_LANG[lang].full;
  const yearClasses = useMemo(
    () => classes.filter((c) => c.yearId === activeYear?.id),
    [classes, activeYear]
  );

  const yearClassIds = useMemo(() => new Set(yearClasses.map((c) => c.id)), [yearClasses]);

  const yearStudents = useMemo(
    () => students.filter((s) => yearClassIds.has(s.classId)),
    [students, yearClassIds]
  );

  const studentAverages = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const s of yearStudents) {
      const cfg = evalConfigs.find(
        (ec) => ec.classId === s.classId && ec.periodId === activePeriodId
      ) || {
        id: '',
        classId: s.classId,
        periodId: activePeriodId,
        includeEval1: true,
        includeEval2: true,
        includeEval3: true,
        eval1Label: 'Éval 1',
        eval2Label: 'Éval 2',
        eval3Label: 'Éval 3',
        eval4Label: 'Éval 4 (×2)',
      };
      const g = grades.find((gr) => gr.studentId === s.id && gr.periodId === activePeriodId);
      map.set(s.id, computeStudentAverage(g, cfg).average);
    }
    return map;
  }, [yearStudents, evalConfigs, grades, activePeriodId]);

  const validAvgs = useMemo(
    () => Array.from(studentAverages.values()).filter((v): v is number => v !== null),
    [studentAverages]
  );

  const globalAverage = useMemo(() => {
    if (validAvgs.length === 0) return null;
    return Number((validAvgs.reduce((acc, v) => acc + v, 0) / validAvgs.length).toFixed(2));
  }, [validAvgs]);

  const passRate = useMemo(() => {
    if (validAvgs.length === 0) return null;
    const passed = validAvgs.filter((v) => v >= 10).length;
    return Math.round((passed / validAvgs.length) * 100);
  }, [validAvgs]);

  const periodAttendance = useMemo(
    () =>
      attendance.filter(
        (a) => yearClassIds.has(a.classId) && (!activePeriodId || a.periodId === activePeriodId)
      ),
    [attendance, yearClassIds, activePeriodId]
  );

  const absenceCount = useMemo(
    () => periodAttendance.filter((a) => a.status === 'absent').length,
    [periodAttendance]
  );

  const attendanceRate = useMemo(() => {
    if (periodAttendance.length === 0) return 100;
    const presentOrExcused = periodAttendance.filter(
      (a) => a.status === 'present' || a.status === 'late' || a.status === 'excused'
    ).length;
    return Math.round((presentOrExcused / periodAttendance.length) * 100);
  }, [periodAttendance]);

  // Alerts: students below 10/20 or >= 2 unjustified absences
  const alertStudents = useMemo(() => {
    return yearStudents
      .map((s) => {
        const avg = studentAverages.get(s.id) ?? null;
        const abs = periodAttendance.filter((a) => a.studentId === s.id && a.status === 'absent').length;
        const cls = yearClasses.find((c) => c.id === s.classId);
        return { student: s, avg, abs, cls };
      })
      .filter((item) => (item.avg !== null && item.avg < 10) || item.abs >= 2)
      .slice(0, 6);
  }, [yearStudents, studentAverages, periodAttendance, yearClasses]);

  // Upcoming classes today or next in week
  const nextSlots = useMemo(() => {
    const jsDay = new Date().getDay(); // 0=Sun..6=Sat
    const todayDow = jsDay === 0 ? 1 : jsDay;
    const nowHm = new Date().toTimeString().slice(0, 5);
    const yearSlots = schedules.filter((sc) => sc.yearId === activeYear?.id);
    const sorted = [...yearSlots].sort((a, b) => {
      const aOffset = (a.dayOfWeek - todayDow + 7) % 7;
      const bOffset = (b.dayOfWeek - todayDow + 7) % 7;
      if (aOffset !== bOffset) return aOffset - bOffset;
      return a.startTime.localeCompare(b.startTime);
    });
    // Put today's upcoming slots first
    const upcomingToday = sorted.filter((s) => s.dayOfWeek === todayDow && s.endTime >= nowHm);
    const others = sorted.filter((s) => !(s.dayOfWeek === todayDow && s.endTime >= nowHm));
    return [...upcomingToday, ...others].slice(0, 4);
  }, [schedules, activeYear]);

  return (
    <div className="space-y-6">
      {/* Header & Period Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(lang, 'dashboardTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {activeYear?.label || '—'} · {yearClasses.length} {t(lang, 'classesCountLabel')} ·{' '}
            {yearStudents.length} {t(lang, 'studentsCountLabel')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {periods.map((p) => {
            const active = p.id === activePeriodId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPeriod(p.id)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t(lang, 'activeHeadcount')}</span>
            <Users className="h-4 w-4 text-brand-600 dark:text-brand-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {yearStudents.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {yearClasses.length} {t(lang, 'classesCountLabel')}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t(lang, 'generalAverage')}</span>
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {globalAverage !== null ? `${globalAverage.toFixed(2)}/20` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {passRate !== null ? `${passRate}% (≥ 10)` : '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t(lang, 'attendanceRate')}</span>
            <UserCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {attendanceRate}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {absenceCount} {t(lang, 'pdfAbsences').toLowerCase()}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t(lang, 'nextClass')}</span>
            <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          {nextSlots[0] ? (
            <>
              <div className="mt-2 truncate font-display text-lg font-bold text-slate-900 dark:text-white">
                {classes.find((c) => c.id === nextSlots[0].classId)?.name || '—'}
              </div>
              <div className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {dayNames[nextSlots[0].dayOfWeek]} · {nextSlots[0].startTime}
              </div>
            </>
          ) : (
            <>
              <div className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                —
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'noSchedule')}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main 2-column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Classes Overview */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'classesTracking')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'gradesAndStudents')} · {t(lang, 'rollCall')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-brand-600 hover:bg-brand-50 whitespace-nowrap shrink-0 dark:text-brand-400 dark:hover:bg-brand-950/50"
            >
              {t(lang, 'manageClasses')}
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </button>
          </div>

          {yearClasses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center dark:border-slate-800">
              <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                —
              </p>
              <button
                type="button"
                onClick={() => onNavigate('classes')}
                className="mt-3 min-h-[44px] rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                {t(lang, 'newClass')}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {yearClasses.map((cls) => {
                const clsStudents = yearStudents.filter((s) => s.classId === cls.id);
                const clsAvgs = clsStudents
                  .map((s) => studentAverages.get(s.id) ?? null)
                  .filter((v): v is number => v !== null);
                const clsAvg =
                  clsAvgs.length > 0
                    ? (clsAvgs.reduce((a, b) => a + b, 0) / clsAvgs.length).toFixed(2)
                    : '—';
                const clsAbs = periodAttendance.filter(
                  (a) => a.classId === cls.id && a.status === 'absent'
                ).length;

                return (
                  <div
                    key={cls.id}
                    className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: cls.color }}
                        />
                        <span className="truncate font-semibold text-slate-900 dark:text-white">
                          {cls.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {cls.subject} · {clsStudents.length} {t(lang, 'studentsCountLabel')} ·{' '}
                        {t(lang, 'avgShort')}{' '}
                        <span className="font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                          {clsAvg !== '—' ? `${clsAvg}/20` : '—'}
                        </span>{' '}
                        · {clsAbs} {t(lang, 'absShort')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNavigate('attendance', cls.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        {t(lang, 'rollCall')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('classes', cls.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700 whitespace-nowrap"
                      >
                        {t(lang, 'gradesAndStudents')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right column: Alerts + Upcoming Schedule */}
        <div className="space-y-6 lg:col-span-5">
          {/* Student Alerts */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'alertsTitle')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('stats')}
                className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
              >
                {t(lang, 'seeStats')}
              </button>
            </div>

            {alertStudents.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50/70 p-3.5 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{t(lang, 'noAlerts')}</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {alertStudents.map(({ student, avg, abs, cls }) => (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => onNavigate('classes', student.classId)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-start hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {student.lastName} {student.firstName}
                        </div>
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {cls?.name} · {abs} {t(lang, 'absShort')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        <span className="font-mono text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                          {avg !== null ? `${avg.toFixed(2)}/20` : `${abs} ${t(lang, 'absShort')}`}
                        </span>
                      </div>
                    </button>
                ))}
              </div>
            )}
          </section>

          {/* Next Schedule Slots */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'upcomingTitle')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
              >
                {t(lang, 'navSchedule')}
              </button>
            </div>

            {nextSlots.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'noSchedule')}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {nextSlots.map((slot) => {
                  const cls = classes.find((c) => c.id === slot.classId);
                  return (
                    <div key={slot.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {cls?.name || '—'}
                        </div>
                        <div className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {dayNames[slot.dayOfWeek]} · {slot.startTime} - {slot.endTime} ·{' '}
                          {slot.room || cls?.room || '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-slate-500 shrink-0 dark:text-slate-400">
                        <Bell
                          className={`h-3.5 w-3.5 ${
                            slot.reminderEnabled
                              ? 'text-brand-600 dark:text-brand-400'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                        <span className="tabular-nums">
                          {slot.reminderEnabled ? `-${slot.reminderMinutes}m` : 'Off'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
