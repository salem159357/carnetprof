import React, { useMemo, useState } from 'react';
import { FileDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type {
  AcademicYear,
  AppLanguage,
  AttendanceRecord,
  EvalConfig,
  GradeRecord,
  Period,
  SchoolClass,
  StatReportField,
  Student,
} from '../types';
import { computeMedian, computeStudentAverage, formatNum } from '../utils/grades';
import { exportStatisticsReportPdf } from '../utils/pdfReports';
import { getLocalizedAppreciation, t, type TranslationKey } from '../i18n/translations';

interface StatisticsViewProps {
  activeYear: AcademicYear | undefined;
  periods: Period[];
  classes: SchoolClass[];
  students: Student[];
  grades: GradeRecord[];
  evalConfigs: EvalConfig[];
  attendance: AttendanceRecord[];
  lang?: AppLanguage;
  onToast: (msg: string) => void;
}

const REPORT_FIELD_OPTIONS: Array<{ key: StatReportField; labelKey: TranslationKey }> = [
  { key: 'matricule', labelKey: 'fieldMatricule' },
  { key: 'className', labelKey: 'fieldClass' },
  { key: 'isRepeater', labelKey: 'fieldRepeater' },
  { key: 'eval1', labelKey: 'fieldEval1' },
  { key: 'eval2', labelKey: 'fieldEval2' },
  { key: 'eval3', labelKey: 'fieldEval3' },
  { key: 'eval4', labelKey: 'fieldEval4' },
  { key: 'bonus', labelKey: 'fieldBonus' },
  { key: 'average', labelKey: 'fieldAverage' },
  { key: 'rank', labelKey: 'fieldRank' },
  { key: 'appreciation', labelKey: 'fieldAppreciation' },
  { key: 'absences', labelKey: 'fieldAbsences' },
  { key: 'lates', labelKey: 'fieldLates' },
];

export const StatisticsView: React.FC<StatisticsViewProps> = ({
  activeYear,
  periods,
  classes,
  students,
  grades,
  evalConfigs,
  attendance,
  lang = 'fr',
  onToast,
}) => {
  const yearClasses = useMemo(
    () => classes.filter((c) => c.yearId === activeYear?.id),
    [classes, activeYear]
  );

  // Explicit "Fixer : Étudiant / Classe / Période"
  const [fixedClassId, setFixedClassId] = useState<string>('all');
  const [fixedPeriodId, setFixedPeriodId] = useState<string>(periods[0]?.id || 'all');
  const [fixedStudentId, setFixedStudentId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'avg_desc' | 'avg_asc' | 'abs_desc' | 'name'>('avg_desc');

  // Customizable report fields
  const [selectedFields, setSelectedFields] = useState<StatReportField[]>([
    'matricule',
    'className',
    'isRepeater',
    'average',
    'rank',
    'bonus',
    'absences',
    'lates',
  ]);
  const [includeKpis, setIncludeKpis] = useState(true);

  const toggleReportField = (field: StatReportField) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const availableStudents = useMemo(() => {
    const classIds = new Set(
      fixedClassId === 'all' ? yearClasses.map((c) => c.id) : [fixedClassId]
    );
    return students
      .filter((s) => classIds.has(s.classId))
      .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`));
  }, [students, yearClasses, fixedClassId]);

  const targetStudents = useMemo(() => {
    if (fixedStudentId !== 'all') {
      return availableStudents.filter((s) => s.id === fixedStudentId);
    }
    return availableStudents;
  }, [availableStudents, fixedStudentId]);

  const targetPeriods = useMemo(() => {
    if (fixedPeriodId === 'all') return periods;
    return periods.filter((p) => p.id === fixedPeriodId);
  }, [periods, fixedPeriodId]);

  const studentStats = useMemo(() => {
    const raw = targetStudents.map((stu) => {
      const cls = classes.find((c) => c.id === stu.classId);
      const periodResults = targetPeriods.map((per) => {
        const cfg = evalConfigs.find(
          (ec) => ec.classId === stu.classId && ec.periodId === per.id
        ) || {
          id: '',
          classId: stu.classId,
          periodId: per.id,
          includeEval1: true,
          includeEval2: true,
          includeEval3: true,
          eval1Label: 'Éval 1',
          eval2Label: 'Éval 2',
          eval3Label: 'Éval 3',
          eval4Label: 'Éval 4 (×2)',
        };
        const gr = grades.find((g) => g.studentId === stu.id && g.periodId === per.id);
        const avgInfo = computeStudentAverage(gr, cfg);
        return { gr, avgInfo };
      });

      const validAvgs = periodResults
        .map((r) => r.avgInfo.average)
        .filter((v): v is number => v !== null);
      const avg =
        validAvgs.length > 0
          ? Number((validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length).toFixed(2))
          : null;

      const e1Vals = periodResults.map((r) => r.gr?.eval1).filter((v): v is number => v != null);
      const e2Vals = periodResults.map((r) => r.gr?.eval2).filter((v): v is number => v != null);
      const e3Vals = periodResults
        .map((r) => r.avgInfo.effectiveEval3)
        .filter((v): v is number => v != null);
      const e4Vals = periodResults.map((r) => r.gr?.eval4).filter((v): v is number => v != null);

      const bonusTotal = periodResults.reduce((s, r) => s + (r.gr?.bonusPoints ?? 0), 0);
      const periodSet = new Set(targetPeriods.map((p) => p.id));
      const stuAtt = attendance.filter(
        (a) => a.studentId === stu.id && periodSet.has(a.periodId)
      );
      const absences = stuAtt.filter((a) => a.status === 'absent').length;
      const lates = stuAtt.filter((a) => a.status === 'late').length;

      return {
        student: stu,
        className: cls?.name || '—',
        avg,
        e1: e1Vals.length ? e1Vals.reduce((a, b) => a + b, 0) / e1Vals.length : null,
        e2: e2Vals.length ? e2Vals.reduce((a, b) => a + b, 0) / e2Vals.length : null,
        e3: e3Vals.length ? e3Vals.reduce((a, b) => a + b, 0) / e3Vals.length : null,
        e4: e4Vals.length ? e4Vals.reduce((a, b) => a + b, 0) / e4Vals.length : null,
        bonusTotal,
        absences,
        lates,
        rank: 0,
        appreciation: getLocalizedAppreciation(lang, avg),
      };
    });

    // Compute rank based on average descending
    const ranked = [...raw].sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
    const rankMap = new Map<string, number>();
    ranked.forEach((item, idx) => {
      rankMap.set(item.student.id, item.avg !== null ? idx + 1 : 0);
    });

    return raw.map((item) => ({
      ...item,
      rank: rankMap.get(item.student.id) || 0,
    }));
  }, [targetStudents, targetPeriods, classes, evalConfigs, grades, attendance, lang]);

  const sortedStats = useMemo(() => {
    const copy = [...studentStats];
    copy.sort((a, b) => {
      if (sortBy === 'avg_desc') return (b.avg ?? -1) - (a.avg ?? -1);
      if (sortBy === 'avg_asc') return (a.avg ?? 99) - (b.avg ?? 99);
      if (sortBy === 'abs_desc') return b.absences - a.absences;
      return `${a.student.lastName} ${a.student.firstName}`.localeCompare(
        `${b.student.lastName} ${b.student.firstName}`
      );
    });
    return copy;
  }, [studentStats, sortBy]);

  const summary = useMemo(() => {
    const valid = studentStats.map((s) => s.avg).filter((v): v is number => v !== null);
    const mean =
      valid.length > 0
        ? Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2))
        : null;
    const median = computeMedian(valid);
    const min = valid.length > 0 ? Math.min(...valid) : null;
    const max = valid.length > 0 ? Math.max(...valid) : null;
    const passRate =
      valid.length > 0
        ? Math.round((valid.filter((v) => v >= 10).length / valid.length) * 100)
        : null;
    const totalAbs = studentStats.reduce((s, r) => s + r.absences, 0);
    const totalLates = studentStats.reduce((s, r) => s + r.lates, 0);

    const avgOf = (vals: Array<number | null>) => {
      const clean = vals.filter((v): v is number => v !== null);
      return clean.length > 0
        ? Number((clean.reduce((a, b) => a + b, 0) / clean.length).toFixed(2))
        : 0;
    };

    const evalMeans = [
      { label: lang === 'ar' ? 'الفرض 1' : lang === 'en' ? 'Eval 1' : 'Éval 1', value: avgOf(studentStats.map((s) => s.e1)) },
      { label: lang === 'ar' ? 'الفرض 2' : lang === 'en' ? 'Eval 2' : 'Éval 2', value: avgOf(studentStats.map((s) => s.e2)) },
      { label: lang === 'ar' ? 'الفرض 3 (+)' : lang === 'en' ? 'Eval 3 (+)' : 'Éval 3 (+)', value: avgOf(studentStats.map((s) => s.e3)) },
      { label: lang === 'ar' ? 'الفرض 4 (×2)' : lang === 'en' ? 'Eval 4 (×2)' : 'Éval 4 (×2)', value: avgOf(studentStats.map((s) => s.e4)) },
    ];

    const buckets = [
      { label: '< 8', count: valid.filter((v) => v < 8).length },
      { label: '8 - 10', count: valid.filter((v) => v >= 8 && v < 10).length },
      { label: '10 - 12', count: valid.filter((v) => v >= 10 && v < 12).length },
      { label: '12 - 14', count: valid.filter((v) => v >= 12 && v < 14).length },
      { label: '14 - 16', count: valid.filter((v) => v >= 14 && v < 16).length },
      { label: '≥ 16', count: valid.filter((v) => v >= 16).length },
    ];

    return { mean, median, min, max, passRate, totalAbs, totalLates, evalMeans, buckets };
  }, [studentStats, lang]);

  const scopeLabel = useMemo(() => {
    const stuLabel =
      fixedStudentId === 'all'
        ? t(lang, 'allStudentsOpt')
        : (() => {
            const st = students.find((s) => s.id === fixedStudentId);
            return st ? `${st.lastName} ${st.firstName}` : '';
          })();
    const clsLabel =
      fixedClassId === 'all'
        ? t(lang, 'allClassesOpt')
        : classes.find((c) => c.id === fixedClassId)?.name || '';
    const perLabel =
      fixedPeriodId === 'all'
        ? t(lang, 'allPeriodsOpt')
        : periods.find((p) => p.id === fixedPeriodId)?.name || '';
    return `${stuLabel} · ${clsLabel} · ${perLabel}`;
  }, [fixedStudentId, fixedClassId, fixedPeriodId, students, classes, periods, lang]);

  const maxBucket = Math.max(1, ...summary.buckets.map((b) => b.count));

  const hasField = (f: StatReportField) => selectedFields.includes(f);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(lang, 'statsTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t(lang, 'statsSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            exportStatisticsReportPdf({
              scopeLabel,
              lang,
              includeKpis,
              selectedFields,
              kpis: [
                {
                  label: t(lang, 'generalAverage'),
                  value: summary.mean !== null ? `${summary.mean}/20` : '-',
                },
                {
                  label: t(lang, 'medianLabel'),
                  value: summary.median !== null ? `${summary.median}/20` : '-',
                },
                {
                  label: t(lang, 'minMaxLabel'),
                  value:
                    summary.min !== null && summary.max !== null
                      ? `${summary.min} / ${summary.max}`
                      : '-',
                },
                {
                  label: `${t(lang, 'passRateLabel')} (>= 10)`,
                  value: summary.passRate !== null ? `${summary.passRate}%` : '-',
                },
                {
                  label: `${t(lang, 'pdfAbsences')} / ${t(lang, 'pdfLates')}`,
                  value: `${summary.totalAbs} / ${summary.totalLates}`,
                },
              ],
              rows: sortedStats.map((r) => ({
                matricule: r.student.matricule,
                name: `${r.student.lastName} ${r.student.firstName}`,
                className: r.className,
                isRepeater: r.student.isRepeater,
                e1: r.e1 !== null ? formatNum(r.e1) : '-',
                e2: r.e2 !== null ? formatNum(r.e2) : '-',
                e3: r.e3 !== null ? formatNum(r.e3) : '-',
                e4: r.e4 !== null ? formatNum(r.e4) : '-',
                average: r.avg !== null ? `${r.avg.toFixed(2)}/20` : '-',
                rank: r.rank > 0 ? String(r.rank) : '-',
                appreciation: r.appreciation,
                bonus: `${r.bonusTotal >= 0 ? '+' : ''}${formatNum(r.bonusTotal)}`,
                absences: String(r.absences),
                lates: String(r.lates),
              })),
            });
            onToast('PDF');
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 whitespace-nowrap"
        >
          <FileDown className="h-4 w-4" />
          {t(lang, 'statsPdfBtn')}
        </button>
      </div>

      {/* Fixer : Étudiant / Classe / Période */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'fixClass')}
            </label>
            <select
              value={fixedClassId}
              onChange={(e) => {
                setFixedClassId(e.target.value);
                setFixedStudentId('all');
              }}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">
                {t(lang, 'allClassesOpt')} ({yearClasses.length})
              </option>
              {yearClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.subject}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'fixStudent')}
            </label>
            <select
              value={fixedStudentId}
              onChange={(e) => setFixedStudentId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">
                {t(lang, 'allStudentsOpt')} ({availableStudents.length})
              </option>
              {availableStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.lastName} {s.firstName} ({s.matricule})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'fixPeriod')}
            </label>
            <select
              value={fixedPeriodId}
              onChange={(e) => setFixedPeriodId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">{t(lang, 'allPeriodsOpt')}</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>{scopeLabel}</span>
          <button
            type="button"
            onClick={() => {
              setFixedClassId('all');
              setFixedStudentId('all');
              setFixedPeriodId(periods[0]?.id || 'all');
            }}
            className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline dark:text-brand-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t(lang, 'resetFilters')}
          </button>
        </div>
      </div>

      {/* Customizable Report Fields Selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <SlidersHorizontal className="h-4 w-4 text-brand-600 dark:text-brand-400" />
          <span>{t(lang, 'reportFieldsTitle')}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {REPORT_FIELD_OPTIONS.map((opt) => {
            const checked = hasField(opt.key);
            return (
              <label
                key={opt.key}
                className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  checked
                    ? 'border-brand-600 bg-brand-50/70 text-brand-800 dark:border-brand-700 dark:bg-brand-950/50 dark:text-brand-200'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleReportField(opt.key)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{t(lang, opt.labelKey)}</span>
              </label>
            );
          })}

          <label
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              includeKpis
                ? 'border-emerald-600 bg-emerald-50/70 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <input
              type="checkbox"
              checked={includeKpis}
              onChange={(e) => setIncludeKpis(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            <span>{t(lang, 'includeKpisLabel')}</span>
          </label>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'fieldAverage')}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.mean !== null ? `${summary.mean.toFixed(2)}/20` : '—'}
          </div>
          <div className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {t(lang, 'medianLabel')} : {summary.median !== null ? `${summary.median.toFixed(2)}` : '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'passRateLabel')}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {summary.passRate !== null ? `${summary.passRate}%` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">≥ 10/20</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'minMaxLabel')}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.min !== null && summary.max !== null
              ? `${formatNum(summary.min)} — ${formatNum(summary.max)}`
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'range20Label')}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'absAndLatesLabel')}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.totalAbs} / {summary.totalLates}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'onSelectionLabel')}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'avgByEvalTitle')}
          </h2>
          <div className="mt-4 space-y-3">
            {summary.evalMeans.map((em) => (
              <div key={em.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{em.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {em.value > 0 ? `${em.value.toFixed(2)} / 20` : '—'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all"
                    style={{ width: `${Math.min(100, (em.value / 20) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'distributionTitle')}
          </h2>
          <div className="mt-5 flex h-40 items-end justify-between gap-2">
            {summary.buckets.map((b) => {
              const heightPct = Math.round((b.count / maxBucket) * 100);
              return (
                <div key={b.label} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                    {b.count}
                  </span>
                  <div className="flex h-28 w-full items-end justify-center rounded-lg bg-slate-50 p-1 dark:bg-slate-800/50">
                    <div
                      className="w-full rounded-md bg-teal-600 transition-all dark:bg-teal-500"
                      style={{ height: `${b.count > 0 ? Math.max(12, heightPct) : 0}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sortable Detailed Table respecting selectedFields */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'detailLabel')} ({sortedStats.length} {t(lang, 'studentsCountLabel')})
          </h2>
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'avg_desc' | 'avg_asc' | 'abs_desc' | 'name')
            }
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="avg_desc">{t(lang, 'sortAvgDesc')}</option>
            <option value="avg_asc">{t(lang, 'sortAvgAsc')}</option>
            <option value="abs_desc">{t(lang, 'fieldAbsences')} ↓</option>
            <option value="name">{t(lang, 'sortNameAsc')}</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-4 py-2.5 text-start">{t(lang, 'pdfStudentCol')}</th>
                {hasField('className') && (
                  <th className="px-3 py-2.5 text-start">{t(lang, 'fieldClass')}</th>
                )}
                {hasField('isRepeater') && (
                  <th className="px-3 py-2.5 text-center">{t(lang, 'repeaterShort')}</th>
                )}
                {hasField('eval1') && (
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">{t(lang, 'fieldEval1')}</th>
                )}
                {hasField('eval2') && (
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">{t(lang, 'fieldEval2')}</th>
                )}
                {hasField('eval3') && (
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">{t(lang, 'fieldEval3')}</th>
                )}
                {hasField('eval4') && (
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">{t(lang, 'fieldEval4')}</th>
                )}
                {hasField('bonus') && (
                  <th className="px-3 py-2.5 text-end">{t(lang, 'fieldBonus')}</th>
                )}
                {hasField('average') && (
                  <th className="px-3 py-2.5 text-end">{t(lang, 'fieldAverage')}</th>
                )}
                {hasField('rank') && (
                  <th className="px-3 py-2.5 text-center">{t(lang, 'fieldRank')}</th>
                )}
                {hasField('appreciation') && (
                  <th className="px-3 py-2.5 text-start">{t(lang, 'fieldAppreciation')}</th>
                )}
                {hasField('absences') && (
                  <th className="px-3 py-2.5 text-end">{t(lang, 'fieldAbsences')}</th>
                )}
                {hasField('lates') && (
                  <th className="px-4 py-2.5 text-end">{t(lang, 'fieldLates')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedStats.map((row) => (
                <tr key={row.student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-900 dark:text-white">
                      {row.student.lastName} {row.student.firstName}
                    </div>
                    {hasField('matricule') && (
                      <div className="font-mono text-xs text-slate-400">{row.student.matricule}</div>
                    )}
                  </td>
                  {hasField('className') && (
                    <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      {row.className}
                    </td>
                  )}
                  {hasField('isRepeater') && (
                    <td className="px-3 py-2.5 text-center text-xs font-medium">
                      {row.student.isRepeater ? (
                        <span className="text-amber-600 dark:text-amber-400">
                          {t(lang, 'pdfYes')}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                  {hasField('eval1') && (
                    <td className="px-2 py-2.5 text-center font-mono text-xs tabular-nums">
                      {row.e1 !== null ? formatNum(row.e1) : '—'}
                    </td>
                  )}
                  {hasField('eval2') && (
                    <td className="px-2 py-2.5 text-center font-mono text-xs tabular-nums">
                      {row.e2 !== null ? formatNum(row.e2) : '—'}
                    </td>
                  )}
                  {hasField('eval3') && (
                    <td className="px-2 py-2.5 text-center font-mono text-xs tabular-nums">
                      {row.e3 !== null ? formatNum(row.e3) : '—'}
                    </td>
                  )}
                  {hasField('eval4') && (
                    <td className="px-2 py-2.5 text-center font-mono text-xs tabular-nums">
                      {row.e4 !== null ? formatNum(row.e4) : '—'}
                    </td>
                  )}
                  {hasField('bonus') && (
                    <td className="px-3 py-2.5 text-end font-mono text-xs tabular-nums">
                      {row.bonusTotal > 0 ? `+${formatNum(row.bonusTotal)}` : formatNum(row.bonusTotal)}
                    </td>
                  )}
                  {hasField('average') && (
                    <td className="px-3 py-2.5 text-end font-mono font-bold tabular-nums">
                      {row.avg !== null ? `${row.avg.toFixed(2)}/20` : '—'}
                    </td>
                  )}
                  {hasField('rank') && (
                    <td className="px-3 py-2.5 text-center font-mono text-xs tabular-nums">
                      {row.rank > 0 ? `#${row.rank}` : '—'}
                    </td>
                  )}
                  {hasField('appreciation') && (
                    <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      {row.appreciation}
                    </td>
                  )}
                  {hasField('absences') && (
                    <td className="px-3 py-2.5 text-end font-mono text-xs tabular-nums">
                      {row.absences}
                    </td>
                  )}
                  {hasField('lates') && (
                    <td className="px-4 py-2.5 text-end font-mono text-xs tabular-nums">
                      {row.lates}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
