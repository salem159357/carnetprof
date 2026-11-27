import React, { useMemo, useState } from 'react';
import {
  CalendarX2,
  Check,
  CheckCheck,
  Clock,
  Edit3,
  FileDown,
  Filter,
  Plus,
  Search,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import type {
  AcademicYear,
  AppLanguage,
  AttendanceRecord,
  AttendanceStatus,
  Period,
  SchoolClass,
  Student,
  TeacherAbsence,
} from '../types';
import {
  bulkMarkAttendance,
  deleteAttendanceRecord,
  deleteTeacherAbsence,
  upsertAttendance,
  upsertTeacherAbsence,
} from '../db/sqlite';
import {
  exportAttendanceReportPdf,
  exportTeacherAbsencesPdf,
} from '../utils/pdfReports';
import { getLocalizedStatus, t } from '../i18n/translations';

interface AttendanceViewProps {
  activeYear: AcademicYear | undefined;
  periods: Period[];
  activePeriodId: string;
  onSelectPeriod: (id: string) => void;
  classes: SchoolClass[];
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  students: Student[];
  attendance: AttendanceRecord[];
  teacherAbsences: TeacherAbsence[];
  currentTeacherId: string;
  teacherName: string;
  lang?: AppLanguage;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  activeYear,
  periods,
  activePeriodId,
  onSelectPeriod,
  classes,
  selectedClassId,
  onSelectClass,
  students,
  attendance,
  teacherAbsences,
  currentTeacherId,
  teacherName,
  lang = 'fr',
  onRefresh,
  onToast,
}) => {
  const yearClasses = useMemo(
    () => classes.filter((c) => c.yearId === activeYear?.id),
    [classes, activeYear]
  );
  const currentClass = useMemo(
    () => yearClasses.find((c) => c.id === selectedClassId) || yearClasses[0],
    [yearClasses, selectedClassId]
  );
  const currentPeriod = useMemo(
    () => periods.find((p) => p.id === activePeriodId) || periods[0],
    [periods, activePeriodId]
  );

  const [mode, setMode] = useState<'rollcall' | 'history' | 'teacher'>('rollcall');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [searchQuery, setSearchQuery] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('all');
  const [historySort, setHistorySort] = useState<'date_desc' | 'date_asc' | 'name'>('date_desc');

  // Teacher Absences Modal & Confirmation state
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [editingTeacherAbs, setEditingTeacherAbs] = useState<TeacherAbsence | null>(null);
  const [confirmDeleteTeacherAbsId, setConfirmDeleteTeacherAbsId] = useState<string | null>(null);
  const [tAbsForm, setTAbsForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    endDate: '',
    hoursMissed: 2,
    classId: '',
    reason: '',
    justified: true,
    replacementNote: '',
  });

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === currentClass?.id)
        .filter((s) => {
          if (!searchQuery.trim()) return true;
          const q = searchQuery.toLowerCase();
          return `${s.lastName} ${s.firstName} ${s.matricule}`.toLowerCase().includes(q);
        })
        .sort((a, b) => a.lastName.localeCompare(b.lastName)),
    [students, currentClass, searchQuery]
  );

  const dayMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const a of attendance) {
      if (a.date === selectedDate && a.classId === currentClass?.id) {
        map.set(a.studentId, a);
      }
    }
    return map;
  }, [attendance, selectedDate, currentClass]);

  const handleSetStatus = async (studentId: string, status: AttendanceStatus) => {
    if (!currentClass || !currentPeriod) return;
    const prev = dayMap.get(studentId);
    await upsertAttendance({
      studentId,
      classId: currentClass.id,
      periodId: currentPeriod.id,
      date: selectedDate,
      status,
      justified: status === 'excused' ? true : prev?.justified ?? false,
      reason: prev?.reason ?? '',
    });
    onRefresh();
  };

  const handleMarkAllPresent = async () => {
    if (!currentClass || !currentPeriod || classStudents.length === 0) return;
    await bulkMarkAttendance(
      classStudents.map((s) => s.id),
      currentClass.id,
      currentPeriod.id,
      selectedDate,
      'present'
    );
    onToast(t(lang, 'markAllPresent'));
    onRefresh();
  };

  const historyRecords = useMemo(() => {
    const yearClassIds = new Set(yearClasses.map((c) => c.id));
    const list = attendance
      .filter((a) => yearClassIds.has(a.classId))
      .filter((a) => !currentClass || a.classId === currentClass.id)
      .filter((a) => !currentPeriod || a.periodId === currentPeriod.id)
      .filter((a) => historyStatusFilter === 'all' || a.status === historyStatusFilter)
      .map((a) => {
        const stu = students.find((s) => s.id === a.studentId);
        const cls = classes.find((c) => c.id === a.classId);
        return {
          record: a,
          studentName: stu ? `${stu.lastName} ${stu.firstName}` : '—',
          matricule: stu?.matricule || '—',
          className: cls?.name || '—',
        };
      })
      .filter((item) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          item.studentName.toLowerCase().includes(q) ||
          item.matricule.toLowerCase().includes(q) ||
          item.record.reason.toLowerCase().includes(q)
        );
      });

    list.sort((a, b) => {
      if (historySort === 'date_desc') return b.record.date.localeCompare(a.record.date);
      if (historySort === 'date_asc') return a.record.date.localeCompare(b.record.date);
      return a.studentName.localeCompare(b.studentName);
    });
    return list;
  }, [
    attendance,
    yearClasses,
    currentClass,
    currentPeriod,
    historyStatusFilter,
    students,
    classes,
    searchQuery,
    historySort,
  ]);

  const yearTeacherAbsences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teacherAbsences
      .filter((ta) => !activeYear || ta.yearId === activeYear.id)
      .filter((ta) => {
        if (!q) return true;
        const clsName = classes.find((c) => c.id === ta.classId)?.name || '';
        return `${ta.reason} ${ta.replacementNote} ${clsName} ${ta.date}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [teacherAbsences, activeYear, searchQuery, classes]);

  const teacherAbsTotals = useMemo(() => {
    const count = yearTeacherAbsences.length;
    const hours = yearTeacherAbsences.reduce((s, r) => s + (r.hoursMissed || 0), 0);
    const justifiedCount = yearTeacherAbsences.filter((r) => r.justified).length;
    return { count, hours, justifiedCount };
  }, [yearTeacherAbsences]);

  const openNewTeacherAbs = () => {
    setEditingTeacherAbs(null);
    setTAbsForm({
      date: new Date().toISOString().slice(0, 10),
      endDate: '',
      hoursMissed: 2,
      classId: '',
      reason: '',
      justified: true,
      replacementNote: '',
    });
    setShowTeacherModal(true);
  };

  const openEditTeacherAbs = (item: TeacherAbsence) => {
    setEditingTeacherAbs(item);
    setTAbsForm({
      date: item.date,
      endDate: item.endDate,
      hoursMissed: item.hoursMissed,
      classId: item.classId,
      reason: item.reason,
      justified: item.justified,
      replacementNote: item.replacementNote,
    });
    setShowTeacherModal(true);
  };

  const handleSaveTeacherAbs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeYear || !tAbsForm.reason.trim()) return;
    await upsertTeacherAbsence({
      id: editingTeacherAbs?.id,
      teacherId: currentTeacherId,
      yearId: activeYear.id,
      date: tAbsForm.date,
      endDate: tAbsForm.endDate,
      hoursMissed: Number(tAbsForm.hoursMissed || 0),
      classId: tAbsForm.classId,
      reason: tAbsForm.reason,
      justified: tAbsForm.justified,
      replacementNote: tAbsForm.replacementNote,
    });
    setShowTeacherModal(false);
    onToast(editingTeacherAbs ? t(lang, 'updateBtn') : t(lang, 'saveBtn'));
    onRefresh();
  };

  const locale = lang === 'ar' ? 'ar-MA' : lang === 'en' ? 'en-US' : 'fr-FR';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(lang, 'attendanceTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t(lang, 'attendanceSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMode('rollcall')}
            className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap ${
              mode === 'rollcall'
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t(lang, 'rollCallMode')}
          </button>
          <button
            type="button"
            onClick={() => setMode('history')}
            className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap ${
              mode === 'history'
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t(lang, 'historyMode')} ({historyRecords.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('teacher')}
            className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap ${
              mode === 'teacher'
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t(lang, 'teacherAbsenceMode')} ({yearTeacherAbsences.length})
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      {mode !== 'teacher' ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:flex-wrap sm:items-center dark:border-slate-800 dark:bg-slate-900">
          <select
            value={currentClass?.id || ''}
            onChange={(e) => onSelectClass(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            {yearClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.subject})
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

          {mode === 'rollcall' ? (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          ) : (
            <>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 dark:border-slate-700">
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={historyStatusFilter}
                  onChange={(e) => setHistoryStatusFilter(e.target.value)}
                  className="min-h-[42px] bg-transparent text-xs font-medium focus:outline-none"
                >
                  <option value="all">{t(lang, 'allStatuses')}</option>
                  <option value="absent">{t(lang, 'absentsOnly')}</option>
                  <option value="late">{t(lang, 'latesOnly')}</option>
                  <option value="excused">{t(lang, 'excusedOnly')}</option>
                  <option value="present">{t(lang, 'presentsOnly')}</option>
                </select>
              </div>
              <select
                value={historySort}
                onChange={(e) =>
                  setHistorySort(e.target.value as 'date_desc' | 'date_asc' | 'name')
                }
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="date_desc">{t(lang, 'sortNewest')}</option>
                <option value="date_asc">{t(lang, 'sortOldest')}</option>
                <option value="name">{t(lang, 'sortNameAsc')}</option>
              </select>
            </>
          )}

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
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'reasonPlaceholder')}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 ps-9 pe-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openNewTeacherAbs}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {t(lang, 'teacherAbsenceAddTitle')}
            </button>
            <button
              type="button"
              disabled={yearTeacherAbsences.length === 0}
              onClick={() => {
                exportTeacherAbsencesPdf({
                  teacherName,
                  yearLabel: activeYear?.label || '',
                  absences: yearTeacherAbsences,
                  classes,
                  lang,
                });
                onToast('PDF');
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <FileDown className="h-4 w-4 text-brand-600" />
              {t(lang, 'teacherAbsPdfBtn')}
            </button>
          </div>
        </div>
      )}

      {mode === 'rollcall' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {classStudents.length} {t(lang, 'studentsCountLabel')} · {t(lang, 'sessionOf')}{' '}
              {new Date(selectedDate + 'T00:00:00').toLocaleDateString(locale)}
            </span>
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <CheckCheck className="h-4 w-4" />
              {t(lang, 'markAllPresent')}
            </button>
          </div>

          {classStudents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              {t(lang, 'noStudentsInClass')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {classStudents.map((student) => {
                const rec = dayMap.get(student.id);
                const status = rec?.status;
                const isPresent = status === 'present';
                const isAbsent = status === 'absent';
                return (
                  <div
                    key={student.id}
                    className="flex items-center justify-between gap-3 p-3.5 sm:px-4"
                  >
                    {/* ONLY two icon buttons (Green ✓ / Red ✗) directly in front of each student's name */}
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSetStatus(student.id, 'present')}
                          aria-label={getLocalizedStatus(lang, 'present')}
                          title={getLocalizedStatus(lang, 'present')}
                          className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                            isPresent
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-emerald-200 bg-emerald-50/60 text-emerald-600 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-400'
                          }`}
                        >
                          <Check className="h-5 w-5 stroke-[2.5]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetStatus(student.id, 'absent')}
                          aria-label={getLocalizedStatus(lang, 'absent')}
                          title={getLocalizedStatus(lang, 'absent')}
                          className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                            isAbsent
                              ? 'border-rose-600 bg-rose-600 text-white'
                              : 'border-rose-200 bg-rose-50/60 text-rose-600 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-400'
                          }`}
                        >
                          <X className="h-5 w-5 stroke-[2.5]" />
                        </button>
                      </div>

                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900 dark:text-white">
                          {student.lastName} {student.firstName}
                          {student.isRepeater && (
                            <span className="ms-2 text-xs font-medium text-amber-600 dark:text-amber-400">
                              ({t(lang, 'repeaterShort')})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{student.matricule}</span>
                          {rec?.reason ? ` · ${rec.reason}` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : mode === 'history' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {historyRecords.length} {t(lang, 'recordsCountLabel')}
            </span>
            <button
              type="button"
              disabled={historyRecords.length === 0}
              onClick={() => {
                exportAttendanceReportPdf({
                  title: `${t(lang, 'pdfAttendanceListTitle')} - ${currentClass?.name || ''}`,
                  subtitle: `${t(lang, 'pdfPeriod')} : ${currentPeriod?.name || ''} | ${historyRecords.length}`,
                  lang,
                  records: historyRecords.map((item) => ({
                    date: item.record.date,
                    studentName: item.studentName,
                    matricule: item.matricule,
                    className: item.className,
                    status: item.record.status,
                    justified: item.record.justified,
                    reason: item.record.reason,
                  })),
                });
                onToast('PDF');
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
            >
              <FileDown className="h-4 w-4" />
              {t(lang, 'attendancePdfBtn')}
            </button>
          </div>

          {historyRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              {t(lang, 'noAttendanceRecords')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {historyRecords.map(({ record, studentName, matricule, className }) => (
                <div
                  key={record.id}
                  className="flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {record.status === 'absent' ? (
                        <UserX className="h-4 w-4 text-rose-600 shrink-0" />
                      ) : record.status === 'late' ? (
                        <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                      ) : (
                        <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                      )}
                      <span className="truncate font-semibold text-slate-900 dark:text-white">
                        {studentName}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        · {getLocalizedStatus(lang, record.status)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">{record.date}</span> · {className} ·{' '}
                      {matricule} ·{' '}
                      {record.justified ? t(lang, 'justifiedLabel') : t(lang, 'unjustifiedLabel')}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      defaultValue={record.reason}
                      placeholder={t(lang, 'reasonPlaceholder')}
                      onBlur={async (e) => {
                        if (e.target.value !== record.reason) {
                          await upsertAttendance({
                            studentId: record.studentId,
                            classId: record.classId,
                            periodId: record.periodId,
                            date: record.date,
                            status: record.status,
                            justified: record.justified,
                            reason: e.target.value,
                          });
                          onRefresh();
                        }
                      }}
                      className="min-h-[38px] w-44 rounded-lg border border-slate-200 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await upsertAttendance({
                          studentId: record.studentId,
                          classId: record.classId,
                          periodId: record.periodId,
                          date: record.date,
                          status: record.status,
                          justified: !record.justified,
                          reason: record.reason,
                        });
                        onRefresh();
                      }}
                      className={`min-h-[38px] rounded-lg border px-2.5 text-xs font-medium ${
                        record.justified
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {record.justified ? t(lang, 'justifiedLabel') : t(lang, 'toJustifyLabel')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAttendanceRecord(record.id);
                        onToast(t(lang, 'deleteBtn'));
                        onRefresh();
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Teacher Absences Mode */
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'teacherAbsenceTotalCount')}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {teacherAbsTotals.count}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'teacherAbsenceTotalHours')}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-brand-600 dark:text-brand-400">
                {teacherAbsTotals.hours}h
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'justifiedLabel')}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {teacherAbsTotals.justifiedCount} / {teacherAbsTotals.count}
              </div>
            </div>
          </div>

          {yearTeacherAbsences.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              {t(lang, 'teacherAbsenceNoRecords')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {yearTeacherAbsences.map((item) => {
                const cls = classes.find((c) => c.id === item.classId);
                const isConfirming = confirmDeleteTeacherAbsId === item.id;
                return (
                  <div key={item.id} className="p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                          <CalendarX2 className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {item.reason}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {item.date}
                              {item.endDate && item.endDate !== item.date ? ` → ${item.endDate}` : ''}
                            </span>
                            <span>·</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {item.hoursMissed}h
                            </span>
                            <span>·</span>
                            <span>{cls?.name || t(lang, 'allClassesOption')}</span>
                            {item.replacementNote && (
                              <>
                                <span>·</span>
                                <span className="text-slate-600 dark:text-slate-300">
                                  {item.replacementNote}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={async () => {
                            await upsertTeacherAbsence({
                              ...item,
                              justified: !item.justified,
                            });
                            onRefresh();
                          }}
                          className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-medium ${
                            item.justified
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {item.justified ? t(lang, 'justifiedLabel') : t(lang, 'toJustifyLabel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTeacherAbs(item)}
                          title={t(lang, 'editBtn')}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteTeacherAbsId(isConfirming ? null : item.id)
                          }
                          title={t(lang, 'deleteBtn')}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isConfirming && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs dark:border-rose-900/60 dark:bg-rose-950/30">
                        <span className="font-medium text-rose-800 dark:text-rose-200">
                          {t(lang, 'confirmDeleteBtn')} ?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTeacherAbsId(null)}
                            className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                          >
                            {t(lang, 'cancelBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteTeacherAbsence(item.id);
                              setConfirmDeleteTeacherAbsId(null);
                              onToast(t(lang, 'deleteBtn'));
                              onRefresh();
                            }}
                            className="min-h-[34px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            {t(lang, 'deleteBtn')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Add / Edit Teacher Absence */}
      {showTeacherModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t(lang, 'teacherAbsenceAddTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowTeacherModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacherAbs} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'teacherAbsenceDate')}
                  </label>
                  <input
                    type="date"
                    required
                    value={tAbsForm.date}
                    onChange={(e) => setTAbsForm({ ...tAbsForm, date: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'teacherAbsenceEndDate')}
                  </label>
                  <input
                    type="date"
                    value={tAbsForm.endDate}
                    onChange={(e) => setTAbsForm({ ...tAbsForm, endDate: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'teacherAbsenceHours')}
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={tAbsForm.hoursMissed}
                    onChange={(e) =>
                      setTAbsForm({ ...tAbsForm, hoursMissed: Number(e.target.value) })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'teacherAbsenceClass')}
                  </label>
                  <select
                    value={tAbsForm.classId}
                    onChange={(e) => setTAbsForm({ ...tAbsForm, classId: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">{t(lang, 'allClassesOption')}</option>
                    {yearClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'teacherAbsenceReason')}
                </label>
                <input
                  type="text"
                  required
                  value={tAbsForm.reason}
                  onChange={(e) => setTAbsForm({ ...tAbsForm, reason: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'teacherAbsenceReplacement')}
                </label>
                <input
                  type="text"
                  value={tAbsForm.replacementNote}
                  onChange={(e) => setTAbsForm({ ...tAbsForm, replacementNote: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={tAbsForm.justified}
                  onChange={(e) => setTAbsForm({ ...tAbsForm, justified: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{t(lang, 'justifiedLabel')}</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTeacherModal(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-xs font-semibold dark:border-slate-700"
                >
                  {t(lang, 'cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-brand-600 px-5 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  {t(lang, 'saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
