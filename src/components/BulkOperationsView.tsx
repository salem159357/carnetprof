import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckSquare,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  AcademicYear,
  AppLanguage,
  AttendanceStatus,
  EvalConfig,
  GradeRecord,
  Period,
  SchoolClass,
  Student,
} from '../types';
import {
  bulkMarkAttendance,
  bulkUpdateGrades,
  deleteAttendanceBulk,
  deleteStudentsBulk,
  moveStudentsToClass,
} from '../db/sqlite';
import { computeStudentAverage } from '../utils/grades';
import { getLocalizedStatus, t } from '../i18n/translations';

interface BulkOperationsViewProps {
  activeYear: AcademicYear | undefined;
  years: AcademicYear[];
  periods: Period[];
  activePeriodId: string;
  onSelectPeriod: (id: string) => void;
  classes: SchoolClass[];
  students: Student[];
  grades: GradeRecord[];
  evalConfigs: EvalConfig[];
  lang?: AppLanguage;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export const BulkOperationsView: React.FC<BulkOperationsViewProps> = ({
  activeYear,
  years,
  periods,
  activePeriodId,
  onSelectPeriod,
  classes,
  students,
  grades,
  evalConfigs,
  lang = 'fr',
  onRefresh,
  onToast,
}) => {
  const yearClasses = useMemo(
    () => classes.filter((c) => c.yearId === activeYear?.id),
    [classes, activeYear]
  );

  const [classFilter, setClassFilter] = useState<string>(yearClasses[0]?.id || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Bulk grade inputs
  const [evalField, setEvalField] = useState<'eval1' | 'eval2' | 'eval3' | 'eval4'>('eval1');
  const [evalValue, setEvalValue] = useState('');
  const [bonusDelta, setBonusDelta] = useState('1');

  // Bulk attendance inputs
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');

  // Bulk move inputs
  const [moveTargetClassId, setMoveTargetClassId] = useState(
    classes.find((c) => c.id !== classFilter)?.id || ''
  );
  const [preserveOnMove, setPreserveOnMove] = useState(true);

  // Confirm delete state
  const [confirmDeleteStudents, setConfirmDeleteStudents] = useState(false);

  const currentPeriod = useMemo(
    () => periods.find((p) => p.id === activePeriodId) || periods[0],
    [periods, activePeriodId]
  );

  const visibleStudents = useMemo(() => {
    const classSet = new Set(
      classFilter === 'all' ? yearClasses.map((c) => c.id) : [classFilter]
    );
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => classSet.has(s.classId))
      .filter((s) => {
        if (!q) return true;
        return `${s.lastName} ${s.firstName} ${s.matricule}`.toLowerCase().includes(q);
      })
      .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`));
  }, [students, yearClasses, classFilter, searchQuery]);

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleStudents.map((s) => s.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const selectedList = useMemo(() => Array.from(selectedIds), [selectedIds]);

  const groupByClassAndApply = async (
    fn: (clsId: string, stuIds: string[]) => Promise<void>
  ) => {
    const byClass = new Map<string, string[]>();
    for (const id of selectedList) {
      const stu = students.find((s) => s.id === id);
      if (!stu) continue;
      const arr = byClass.get(stu.classId) || [];
      arr.push(id);
      byClass.set(stu.classId, arr);
    }
    for (const [clsId, ids] of byClass.entries()) {
      await fn(clsId, ids);
    }
  };

  const handleBulkSetGrade = async () => {
    if (!currentPeriod || selectedList.length === 0) return;
    const trimmed = evalValue.trim().replace(',', '.');
    const parsed = trimmed === '' ? null : Math.max(0, Math.min(20, Number(trimmed)));
    if (trimmed !== '' && Number.isNaN(parsed)) return;

    await groupByClassAndApply((clsId, ids) =>
      bulkUpdateGrades(ids, clsId, currentPeriod.id, {
        type: 'set_eval',
        field: evalField,
        value: parsed,
      })
    );
    onToast(
      parsed === null
        ? `${evalField.toUpperCase()} vidée pour ${selectedList.length} élève(s)`
        : `Note ${parsed}/20 appliquée à ${selectedList.length} élève(s)`
    );
    onRefresh();
  };

  const handleBulkBonus = async () => {
    if (!currentPeriod || selectedList.length === 0) return;
    const delta = Number(bonusDelta.replace(',', '.'));
    if (Number.isNaN(delta)) return;
    await groupByClassAndApply((clsId, ids) =>
      bulkUpdateGrades(ids, clsId, currentPeriod.id, {
        type: 'add_bonus',
        delta,
      })
    );
    onToast(`${delta >= 0 ? '+' : ''}${delta} pt(s) appliqué(s) à ${selectedList.length} élève(s)`);
    onRefresh();
  };

  const handleBulkAttendance = async () => {
    if (!currentPeriod || selectedList.length === 0) return;
    await groupByClassAndApply((clsId, ids) =>
      bulkMarkAttendance(ids, clsId, currentPeriod.id, attDate, attStatus)
    );
    onToast(`Présence/absence mise à jour pour ${selectedList.length} élève(s)`);
    onRefresh();
  };

  const handleBulkMove = async () => {
    if (!moveTargetClassId || selectedList.length === 0) return;
    await moveStudentsToClass(selectedList, moveTargetClassId, preserveOnMove);
    clearSelection();
    onToast(`${selectedList.length} élève(s) déplacé(s)`);
    onRefresh();
  };

  const handleBulkDeleteAttendance = async () => {
    if (selectedList.length === 0) return;
    await deleteAttendanceBulk(selectedList, currentPeriod?.id);
    onToast(`Absences supprimées pour ${selectedList.length} élève(s)`);
    onRefresh();
  };

  const handleBulkDeleteStudents = async () => {
    if (selectedList.length === 0) return;
    await deleteStudentsBulk(selectedList);
    clearSelection();
    setConfirmDeleteStudents(false);
    onToast(`${selectedList.length} élève(s) supprimé(s) définitivement`);
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t(lang, 'bulkTitle')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {t(lang, 'bulkSubtitle')}
        </p>
      </div>

      {/* Filters & Selection Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            clearSelection();
          }}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="all">
            {t(lang, 'allClassesOpt')} ({activeYear?.label})
          </option>
          {yearClasses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.subject}
            </option>
          ))}
        </select>

        <select
          value={currentPeriod?.id || ''}
          onChange={(e) => onSelectPeriod(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium dark:border-slate-700 dark:bg-slate-950"
        >
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(lang, 'filterStudentPlaceholder')}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 ps-9 pe-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={selectAllVisible}
            className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {t(lang, 'checkAllBtn')} ({visibleStudents.length})
          </button>
          <button
            type="button"
            onClick={clearSelection}
            className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {t(lang, 'uncheckBtn')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Student Selection List */}
        <div className="rounded-2xl border border-slate-200 bg-white lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <span>
              {t(lang, 'selectedStudentsLabel')} : {selectedList.length}
            </span>
            <span>
              {t(lang, 'displayedLabel')} : {visibleStudents.length}
            </span>
          </div>
          <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {visibleStudents.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">{t(lang, 'noneFound')}</p>
            ) : (
              visibleStudents.map((stu) => {
                const checked = selectedIds.has(stu.id);
                const cls = classes.find((c) => c.id === stu.classId);
                const cfg = evalConfigs.find(
                  (ec) => ec.classId === stu.classId && ec.periodId === currentPeriod?.id
                ) || {
                  includeEval1: true,
                  includeEval2: true,
                  includeEval3: true,
                };
                const gr = grades.find(
                  (g) => g.studentId === stu.id && g.periodId === currentPeriod?.id
                );
                const avg = computeStudentAverage(gr, cfg).average;
                return (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => toggleOne(stu.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-start transition-colors ${
                      checked
                        ? 'bg-brand-50/70 dark:bg-brand-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {checked ? (
                        <CheckSquare className="h-5 w-5 shrink-0 text-brand-600 dark:text-brand-400" />
                      ) : (
                        <Square className="h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {stu.lastName} {stu.firstName}
                          {stu.isRepeater && (
                            <span className="ms-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                              ({t(lang, 'repeaterShort')})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {cls?.name} · {stu.matricule}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                      {avg !== null ? `${avg.toFixed(2)}/20` : '—'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Dedicated Bulk Action Panels */}
        <div className="space-y-4 lg:col-span-6">
          {/* 1. Bulk Grades & +/- */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {t(lang, 'bulkGradesTitle')}
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <select
                value={evalField}
                onChange={(e) =>
                  setEvalField(e.target.value as 'eval1' | 'eval2' | 'eval3' | 'eval4')
                }
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="eval1">E1</option>
                <option value="eval2">E2</option>
                <option value="eval3">E3</option>
                <option value="eval4">E4 (×2)</option>
              </select>
              <input
                type="number"
                step="0.25"
                min="0"
                max="20"
                value={evalValue}
                onChange={(e) => setEvalValue(e.target.value)}
                placeholder="0 – 20"
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={selectedList.length === 0}
                onClick={handleBulkSetGrade}
                className="min-h-[44px] rounded-xl bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
              >
                {t(lang, 'applyGradeBtn')}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t(lang, 'adjustBonusLabel')}
              </span>
              <input
                type="number"
                step="0.5"
                value={bonusDelta}
                onChange={(e) => setBonusDelta(e.target.value)}
                className="min-h-[40px] w-24 rounded-xl border border-slate-200 px-2.5 text-center font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={selectedList.length === 0}
                onClick={handleBulkBonus}
                className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t(lang, 'addBonusSelectionBtn')}
              </button>
            </div>
          </div>

          {/* 2. Bulk Attendance */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {t(lang, 'bulkAttTitle')}
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                value={attStatus}
                onChange={(e) => setAttStatus(e.target.value as AttendanceStatus)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="present">{getLocalizedStatus(lang, 'present')}</option>
                <option value="absent">{getLocalizedStatus(lang, 'absent')}</option>
                <option value="late">{getLocalizedStatus(lang, 'late')}</option>
                <option value="excused">{getLocalizedStatus(lang, 'excused')}</option>
              </select>
              <button
                type="button"
                disabled={selectedList.length === 0}
                onClick={handleBulkAttendance}
                className="min-h-[44px] rounded-xl bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
              >
                {t(lang, 'saveBtn')}
              </button>
            </div>
          </div>

          {/* 3. Bulk Move */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {t(lang, 'bulkMoveTitle')}
            </h2>
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <select
                value={moveTargetClassId}
                onChange={(e) => setMoveTargetClassId(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                {classes.map((c) => {
                  const yr = years.find((y) => y.id === c.yearId);
                  return (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.subject} · {yr?.label})
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                disabled={selectedList.length === 0 || !moveTargetClassId}
                onClick={handleBulkMove}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <ArrowRightLeft className="h-4 w-4" />
                {t(lang, 'moveBtn')}
              </button>
            </div>
            <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={preserveOnMove}
                onChange={(e) => setPreserveOnMove(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              <span>{t(lang, 'preserveDataMove')}</span>
            </label>
          </div>

          {/* 4. Bulk Deletion */}
          <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-900/60 dark:bg-rose-950/20">
            <h2 className="font-display text-sm font-semibold text-rose-800 dark:text-rose-300">
              {t(lang, 'bulkDeleteTitle')}
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedList.length === 0}
                onClick={handleBulkDeleteAttendance}
                className="min-h-[42px] rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-300"
              >
                {t(lang, 'clearAbsencesBtn')} ({currentPeriod?.name})
              </button>

              {!confirmDeleteStudents ? (
                <button
                  type="button"
                  disabled={selectedList.length === 0}
                  onClick={() => setConfirmDeleteStudents(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                  {t(lang, 'deleteSelectedBtn')} ({selectedList.length})
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBulkDeleteStudents}
                    className="min-h-[42px] rounded-xl bg-rose-700 px-3.5 text-xs font-semibold text-white"
                  >
                    {t(lang, 'confirmDeleteBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteStudents(false)}
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                  >
                    {t(lang, 'cancelBtn')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
