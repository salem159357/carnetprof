import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Calculator,
  Edit3,
  FileDown,
  FileSpreadsheet,
  Filter,
  Minus,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AcademicYear,
  AppLanguage,
  AttendanceRecord,
  EvalConfig,
  GradeRecord,
  Period,
  SchoolClass,
  Student,
} from '../types';
import {
  addStudent,
  addStudentsBulk,
  createSchoolClass,
  deleteSchoolClass,
  deleteStudentsBulk,
  moveStudentsToClass,
  toggleStudentRepeater,
  updateSchoolClass,
  updateStudent,
  upsertEvalConfig,
  upsertGrade,
} from '../db/sqlite';
import { computeStudentAverage, formatNum } from '../utils/grades';
import { getLocalizedAppreciation, t } from '../i18n/translations';
import {
  exportClassBulletinsPdf,
  exportGradesListPdf,
  exportStudentBulletinPdf,
} from '../utils/pdfReports';
import {
  downloadSampleStudentsExcel,
  parseStudentsSpreadsheet,
  type ParsedStudentRow,
} from '../utils/excelImport';

interface ClassesAndGradesViewProps {
  activeYear: AcademicYear | undefined;
  years: AcademicYear[];
  periods: Period[];
  activePeriodId: string;
  onSelectPeriod: (id: string) => void;
  classes: SchoolClass[];
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  students: Student[];
  grades: GradeRecord[];
  evalConfigs: EvalConfig[];
  attendance: AttendanceRecord[];
  schoolName: string;
  teacherName: string;
  lang?: AppLanguage;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

type SortKey = 'name_asc' | 'name_desc' | 'avg_desc' | 'avg_asc' | 'bonus_desc' | 'matricule';
type FilterMode = 'all' | 'passing' | 'failing' | 'incomplete' | 'repeaters';
type EvalTarget = 'eval1' | 'eval2' | 'eval3' | 'eval4' | 'bonus';

const CLASS_COLORS = ['#2563EB', '#0D9488', '#D97706', '#DC2626', '#4F46E5', '#059669'];

export const ClassesAndGradesView: React.FC<ClassesAndGradesViewProps> = ({
  activeYear,
  years,
  periods,
  activePeriodId,
  onSelectPeriod,
  classes,
  selectedClassId,
  onSelectClass,
  students,
  grades,
  evalConfigs,
  attendance,
  schoolName,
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

  const evalConfig: EvalConfig = useMemo(() => {
    const found = evalConfigs.find(
      (ec) => ec.classId === currentClass?.id && ec.periodId === currentPeriod?.id
    );
    return (
      found || {
        id: `${currentClass?.id || ''}__${currentPeriod?.id || ''}`,
        classId: currentClass?.id || '',
        periodId: currentPeriod?.id || '',
        includeEval1: true,
        includeEval2: true,
        includeEval3: true,
        eval1Label: 'Éval 1',
        eval2Label: 'Éval 2',
        eval3Label: 'Éval 3',
        eval4Label: 'Éval 4 (×2)',
      }
    );
  }, [evalConfigs, currentClass, currentPeriod]);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('name_asc');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [gradeViewMode, setGradeViewMode] = useState<'vertical' | 'matrix'>('vertical');
  const [globalEvalTarget, setGlobalEvalTarget] = useState<EvalTarget>('eval1');
  const [rowEvalOverrides, setRowEvalOverrides] = useState<Record<string, EvalTarget>>({});

  // Modals state
  const [showClassModal, setShowClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [clsForm, setClsForm] = useState({ name: '', subject: '', room: '', color: '#2563EB' });

  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [stuForm, setStuForm] = useState({
    matricule: '',
    firstName: '',
    lastName: '',
    parentContact: '',
    birthDate: '',
    notes: '',
    appreciation: '',
    isRepeater: false,
  });

  const [showImportModal, setShowImportModal] = useState(false);
  const [importRows, setImportRows] = useState<ParsedStudentRow[]>([]);
  const [importError, setImportError] = useState('');

  const [movingStudent, setMovingStudent] = useState<Student | null>(null);
  const [moveTargetClassId, setMoveTargetClassId] = useState('');
  const [movePreserveData, setMovePreserveData] = useState(true);

  const classStudents = useMemo(
    () => students.filter((s) => s.classId === currentClass?.id),
    [students, currentClass]
  );

  const enrichedRows = useMemo(() => {
    return classStudents.map((student) => {
      const grade = grades.find(
        (g) => g.studentId === student.id && g.periodId === currentPeriod?.id
      );
      const avgInfo = computeStudentAverage(grade, evalConfig);
      const absCount = attendance.filter(
        (a) =>
          a.studentId === student.id &&
          a.periodId === currentPeriod?.id &&
          a.status === 'absent'
      ).length;
      return { student, grade, avgInfo, absCount };
    });
  }, [classStudents, grades, currentPeriod, evalConfig, attendance]);

  const classAverage = useMemo(() => {
    const valid = enrichedRows.map((r) => r.avgInfo.average).filter((v): v is number => v !== null);
    if (valid.length === 0) return null;
    return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2));
  }, [enrichedRows]);

  const rankMap = useMemo(() => {
    const sorted = [...enrichedRows].sort(
      (a, b) => (b.avgInfo.average ?? -1) - (a.avgInfo.average ?? -1)
    );
    const map = new Map<string, number>();
    sorted.forEach((r, idx) => map.set(r.student.id, idx + 1));
    return map;
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = enrichedRows.filter(({ student, grade, avgInfo }) => {
      if (q) {
        const hay = `${student.firstName} ${student.lastName} ${student.matricule}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterMode === 'passing') return avgInfo.average !== null && avgInfo.average >= 10;
      if (filterMode === 'failing') return avgInfo.average !== null && avgInfo.average < 10;
      if (filterMode === 'repeaters') return student.isRepeater;
      if (filterMode === 'incomplete') {
        return (
          !grade ||
          grade.eval1 === null ||
          grade.eval2 === null ||
          grade.eval3 === null ||
          grade.eval4 === null
        );
      }
      return true;
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return `${a.student.lastName} ${a.student.firstName}`.localeCompare(
            `${b.student.lastName} ${b.student.firstName}`
          );
        case 'name_desc':
          return `${b.student.lastName} ${b.student.firstName}`.localeCompare(
            `${a.student.lastName} ${a.student.firstName}`
          );
        case 'avg_desc':
          return (b.avgInfo.average ?? -1) - (a.avgInfo.average ?? -1);
        case 'avg_asc':
          return (a.avgInfo.average ?? 99) - (b.avgInfo.average ?? 99);
        case 'bonus_desc':
          return (b.grade?.bonusPoints ?? 0) - (a.grade?.bonusPoints ?? 0);
        case 'matricule':
          return a.student.matricule.localeCompare(b.student.matricule);
        default:
          return 0;
      }
    });

    return filtered;
  }, [enrichedRows, searchQuery, filterMode, sortBy]);

  const handleToggleInclude = async (field: 'includeEval1' | 'includeEval2' | 'includeEval3') => {
    if (!currentClass || !currentPeriod) return;
    await upsertEvalConfig({
      ...evalConfig,
      [field]: !evalConfig[field],
    });
    onRefresh();
  };

  const handleGradeChange = async (
    studentId: string,
    field: 'eval1' | 'eval2' | 'eval3' | 'eval4',
    rawValue: string
  ) => {
    if (!currentClass || !currentPeriod) return;
    const trimmed = rawValue.trim().replace(',', '.');
    let parsed: number | null = null;
    if (trimmed !== '') {
      const num = Number(trimmed);
      if (Number.isNaN(num)) return;
      parsed = Math.max(0, Math.min(20, num));
    }
    await upsertGrade({
      studentId,
      classId: currentClass.id,
      periodId: currentPeriod.id,
      [field]: parsed,
    });
    onRefresh();
  };

  const handleBonusDelta = async (studentId: string, currentBonus: number, delta: number) => {
    if (!currentClass || !currentPeriod) return;
    const next = Number((currentBonus + delta).toFixed(2));
    await upsertGrade({
      studentId,
      classId: currentClass.id,
      periodId: currentPeriod.id,
      bonusPoints: next,
    });
    onRefresh();
  };

  const openNewClassModal = () => {
    setEditingClass(null);
    setClsForm({ name: '', subject: 'Mathématiques', room: '', color: '#2563EB' });
    setShowClassModal(true);
  };

  const openEditClassModal = (cls: SchoolClass) => {
    setEditingClass(cls);
    setClsForm({ name: cls.name, subject: cls.subject, room: cls.room, color: cls.color });
    setShowClassModal(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeYear || !clsForm.name.trim()) return;
    if (editingClass) {
      await updateSchoolClass(editingClass.id, clsForm);
      onToast('Classe mise à jour');
    } else {
      const newId = await createSchoolClass({
        yearId: activeYear.id,
        ...clsForm,
      });
      onSelectClass(newId);
      onToast('Nouvelle classe créée avec 4 évaluations vides');
    }
    setShowClassModal(false);
    onRefresh();
  };

  const handleDeleteClass = async (cls: SchoolClass) => {
    await deleteSchoolClass(cls.id);
    onToast(`Classe "${cls.name}" supprimée`);
    onRefresh();
  };

  const openNewStudentModal = () => {
    setEditingStudent(null);
    setStuForm({
      matricule: '',
      firstName: '',
      lastName: '',
      parentContact: '',
      birthDate: '',
      notes: '',
      appreciation: '',
      isRepeater: false,
    });
    setShowStudentModal(true);
  };

  const openEditStudentModal = (student: Student, grade?: GradeRecord) => {
    setEditingStudent(student);
    setStuForm({
      matricule: student.matricule,
      firstName: student.firstName,
      lastName: student.lastName,
      parentContact: student.parentContact,
      birthDate: student.birthDate,
      notes: student.notes,
      appreciation: grade?.appreciation || '',
      isRepeater: student.isRepeater,
    });
    setShowStudentModal(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || (!stuForm.firstName.trim() && !stuForm.lastName.trim())) return;
    if (editingStudent) {
      await updateStudent(editingStudent.id, stuForm);
      if (currentPeriod) {
        await upsertGrade({
          studentId: editingStudent.id,
          classId: currentClass.id,
          periodId: currentPeriod.id,
          appreciation: stuForm.appreciation,
        });
      }
      onToast(t(lang, 'updateBtn'));
    } else {
      await addStudent({
        classId: currentClass.id,
        ...stuForm,
      });
      onToast(t(lang, 'addStudent'));
    }
    setShowStudentModal(false);
    onRefresh();
  };

  const handleToggleRepeater = async (student: Student) => {
    await toggleStudentRepeater(student.id, !student.isRepeater);
    onRefresh();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      const rows = await parseStudentsSpreadsheet(file);
      if (rows.length === 0) {
        setImportError(
          'Aucun élève détecté. Vérifiez les colonnes : Nom, Prenom, Matricule, Contact.'
        );
      }
      setImportRows(rows);
    } catch {
      setImportError('Impossible de lire le fichier Excel/CSV.');
    }
  };

  const handleConfirmImport = async () => {
    if (!currentClass || importRows.length === 0) return;
    const count = await addStudentsBulk(currentClass.id, importRows);
    setShowImportModal(false);
    setImportRows([]);
    onToast(`${count} élève(s) importé(s) dans ${currentClass.name}`);
    onRefresh();
  };

  const handleMoveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingStudent || !moveTargetClassId) return;
    await moveStudentsToClass([movingStudent.id], moveTargetClassId, movePreserveData);
    setMovingStudent(null);
    onToast('Élève déplacé avec conservation des informations');
    onRefresh();
  };

  const otherClasses = useMemo(
    () => classes.filter((c) => c.id !== currentClass?.id),
    [classes, currentClass]
  );

  return (
    <div className="space-y-5">
      {/* Top Bar: Class Selector & Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(lang, 'classesTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t(lang, 'classesSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewClassModal}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            {t(lang, 'newClass')}
          </button>
          {currentClass && (
            <>
              <button
                type="button"
                onClick={openNewStudentModal}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4" />
                {t(lang, 'addStudent')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportRows([]);
                  setImportError('');
                  setShowImportModal(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                {t(lang, 'importExcel')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Horizontal Class Tabs + Period Selector */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-1.5 overflow-x-auto pb-1">
            {yearClasses.map((cls) => {
              const active = cls.id === currentClass?.id;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => onSelectClass(cls.id)}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-brand-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: active ? '#FFFFFF' : cls.color }}
                  />
                  <span>{cls.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {periods.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPeriod(p.id)}
                className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  p.id === currentPeriod?.id
                    ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-800'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {currentClass && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {currentClass.name}
              </span>
              <span>·</span>
              <span>{currentClass.subject}</span>
              {currentClass.room && (
                <>
                  <span>·</span>
                  <span>{currentClass.room}</span>
                </>
              )}
              <span>·</span>
              <span className="tabular-nums">
                {classStudents.length} {t(lang, 'studentsCountLabel')}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {t(lang, 'pdfClassAvg')} :{' '}
                <strong className="text-slate-900 dark:text-white">
                  {classAverage !== null ? `${classAverage.toFixed(2)}/20` : '—'}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openEditClassModal(currentClass)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {t(lang, 'editClassTitle')}
              </button>
              {currentPeriod && classStudents.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      exportGradesListPdf({
                        cls: currentClass,
                        yearLabel: activeYear?.label || '',
                        period: currentPeriod,
                        students: filteredRows.map((r) => r.student),
                        grades,
                        config: evalConfig,
                        lang,
                      });
                      onToast('PDF');
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileDown className="h-3.5 w-3.5 text-brand-600" />
                    {t(lang, 'pdfReport')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportClassBulletinsPdf({
                        students: filteredRows.map((r) => r.student),
                        cls: currentClass,
                        yearLabel: activeYear?.label || '',
                        period: currentPeriod,
                        grades,
                        config: evalConfig,
                        attendance,
                        schoolName,
                        teacherName,
                        lang,
                      });
                      onToast('PDF');
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-700 whitespace-nowrap"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    {t(lang, 'pdfBulletinsClass')}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {!currentClass ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Créez une classe pour commencer la saisie des élèves et des 4 évaluations.
          </p>
        </div>
      ) : (
        <>
          {/* Evaluation Formula Config Bar (Checkboxes at top of Eval 1, 2, 3) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Calculator className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <span>{t(lang, 'countedEvals')}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={evalConfig.includeEval1}
                    onChange={() => handleToggleInclude('includeEval1')}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  />
                  <span>{evalConfig.eval1Label} (×1)</span>
                </label>

                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={evalConfig.includeEval2}
                    onChange={() => handleToggleInclude('includeEval2')}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  />
                  <span>{evalConfig.eval2Label} (×1)</span>
                </label>

                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={evalConfig.includeEval3}
                    onChange={() => handleToggleInclude('includeEval3')}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  />
                  <span>{evalConfig.eval3Label} + Pts (+/-) (×1)</span>
                </label>

                <div className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 dark:bg-brand-950/60 dark:text-brand-300">
                  <span>{evalConfig.eval4Label} (×2)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Search, Filter & Sort Toolbar */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, 'searchPlaceholder')}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-900">
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={filterMode}
                  onChange={(e) => setFilterMode(e.target.value as FilterMode)}
                  className="min-h-[42px] bg-transparent text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200"
                >
                  <option value="all">{t(lang, 'filterAllStudents')}</option>
                  <option value="passing">{t(lang, 'filterPassing')}</option>
                  <option value="failing">{t(lang, 'filterFailing')}</option>
                  <option value="incomplete">{t(lang, 'filterIncomplete')}</option>
                  <option value="repeaters">{t(lang, 'filterRepeaters')}</option>
                </select>
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="name_asc">{t(lang, 'sortNameAsc')}</option>
                <option value="name_desc">{t(lang, 'sortNameDesc')}</option>
                <option value="avg_desc">{t(lang, 'sortAvgDesc')}</option>
                <option value="avg_asc">{t(lang, 'sortAvgAsc')}</option>
                <option value="bonus_desc">{t(lang, 'sortBonusDesc')}</option>
                <option value="matricule">{t(lang, 'sortMatricule')}</option>
              </select>

              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setGradeViewMode('vertical')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    gradeViewMode === 'vertical'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {t(lang, 'viewVertical')}
                </button>
                <button
                  type="button"
                  onClick={() => setGradeViewMode('matrix')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    gradeViewMode === 'matrix'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {t(lang, 'viewMatrix')}
                </button>
              </div>
            </div>
          </div>

          {/* Empty State */}
          {filteredRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {t(lang, 'noneFound')}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={openNewStudentModal}
                  className="min-h-[44px] rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  {t(lang, 'addStudent')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  {t(lang, 'importExcel')}
                </button>
              </div>
            </div>
          ) : gradeViewMode === 'vertical' ? (
            /* Vertical Table Mode: (Nom élève | Choix Éval | Note) */
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'quickVerticalLabel')} · {filteredRows.length} {t(lang, 'studentsCountLabel')}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t(lang, 'applyAllList')}
                  </span>
                  <select
                    value={globalEvalTarget}
                    onChange={(e) => {
                      setGlobalEvalTarget(e.target.value as EvalTarget);
                      setRowEvalOverrides({});
                    }}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <option value="eval1">{evalConfig.eval1Label}</option>
                    <option value="eval2">{evalConfig.eval2Label}</option>
                    <option value="eval3">{evalConfig.eval3Label}</option>
                    <option value="eval4">{evalConfig.eval4Label}</option>
                    <option value="bonus">{t(lang, 'bonusOptionLabel')}</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-start text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                      <th className="px-3 py-3 sm:px-4">{t(lang, 'colStudentName')}</th>
                      <th className="px-2 py-3 sm:px-3">{t(lang, 'colEvalChoice')}</th>
                      <th className="px-3 py-3 text-end sm:px-4">{t(lang, 'colGrade')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRows.map(({ student, grade, avgInfo, absCount }) => {
                      const chosenEval: EvalTarget =
                        rowEvalOverrides[student.id] || globalEvalTarget;
                      const bonus = grade?.bonusPoints ?? 0;

                      return (
                        <tr
                          key={student.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          {/* Col 1: Checkbox Redoublant devant Nom élève + Moyenne + Actions rapides */}
                          <td className="px-3 py-3 sm:px-4">
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={student.isRepeater}
                                onChange={() => handleToggleRepeater(student)}
                                title={t(lang, 'repeaterLabel')}
                                aria-label={`${t(lang, 'repeaterLabel')} - ${student.lastName} ${student.firstName}`}
                                className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                              />
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {student.lastName} {student.firstName}
                              </span>
                              {student.isRepeater && (
                                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                  ({t(lang, 'repeaterShort')})
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 ps-6 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono">{student.matricule}</span>
                              <span>·</span>
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  avgInfo.average === null
                                    ? 'text-slate-400'
                                    : avgInfo.average >= 10
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                }`}
                                title={avgInfo.formulaText}
                              >
                                {t(lang, 'avgShort')} {avgInfo.average !== null ? `${avgInfo.average.toFixed(2)}/20` : '—'}
                              </span>
                              <span>·</span>
                              <span>{absCount} {t(lang, 'absShort')}</span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1 ps-5">
                              <button
                                type="button"
                                title="PDF"
                                onClick={() => {
                                  if (!currentPeriod) return;
                                  exportStudentBulletinPdf({
                                    student,
                                    cls: currentClass,
                                    yearLabel: activeYear?.label || '',
                                    period: currentPeriod,
                                    grade,
                                    config: evalConfig,
                                    attendance,
                                    schoolName,
                                    teacherName,
                                    rank: rankMap.get(student.id),
                                    classSize: classStudents.length,
                                    classAverage,
                                    lang,
                                  });
                                  onToast(`PDF · ${student.firstName}`);
                                }}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-950/50"
                              >
                                <FileDown className="h-3.5 w-3.5" />
                                PDF
                              </button>
                              <button
                                type="button"
                                title={t(lang, 'moveBtn')}
                                onClick={() => {
                                  setMovingStudent(student);
                                  setMoveTargetClassId(otherClasses[0]?.id || '');
                                  setMovePreserveData(true);
                                }}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" />
                                {t(lang, 'moveBtn')}
                              </button>
                              <button
                                type="button"
                                title={t(lang, 'profileBtn')}
                                onClick={() => openEditStudentModal(student, grade)}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                {t(lang, 'profileBtn')}
                              </button>
                            </div>
                          </td>

                          {/* Col 2: Choix Éval */}
                          <td className="px-2 py-3 align-middle sm:px-3">
                            <select
                              value={chosenEval}
                              onChange={(e) =>
                                setRowEvalOverrides((prev) => ({
                                  ...prev,
                                  [student.id]: e.target.value as EvalTarget,
                                }))
                              }
                              aria-label={`Choix évaluation pour ${student.lastName} ${student.firstName}`}
                              className="min-h-[44px] w-full max-w-[160px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="eval1">
                                {evalConfig.eval1Label}
                                {!evalConfig.includeEval1 ? ' (excl.)' : ''}
                              </option>
                              <option value="eval2">
                                {evalConfig.eval2Label}
                                {!evalConfig.includeEval2 ? ' (excl.)' : ''}
                              </option>
                              <option value="eval3">
                                {evalConfig.eval3Label}
                                {!evalConfig.includeEval3 ? ' (excl.)' : ''}
                              </option>
                              <option value="eval4">{evalConfig.eval4Label}</option>
                              <option value="bonus">{t(lang, 'bonusOptionLabel')}</option>
                            </select>
                          </td>

                          {/* Col 3: Note */}
                          <td className="px-3 py-3 text-end align-middle sm:px-4">
                            {chosenEval === 'bonus' ? (
                              <div className="inline-flex flex-col items-end gap-1">
                                <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/70">
                                  <button
                                    type="button"
                                    onClick={() => handleBonusDelta(student.id, bonus, -0.5)}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-white dark:text-rose-400 dark:hover:bg-slate-700"
                                    title="-0.5"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span
                                    className={`min-w-[44px] text-center font-mono text-sm font-bold tabular-nums ${
                                      bonus > 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : bonus < 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    {bonus > 0 ? `+${formatNum(bonus)}` : formatNum(bonus)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleBonusDelta(student.id, bonus, 0.5)}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-emerald-600 hover:bg-white dark:text-emerald-400 dark:hover:bg-slate-700"
                                    title="+0.5"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {avgInfo.effectiveEval3 !== null
                                    ? `${t(lang, 'pdfEff3')} : ${formatNum(avgInfo.effectiveEval3)}/20`
                                    : avgInfo.pendingBonus
                                      ? t(lang, 'pendingE3')
                                      : t(lang, 'countedWithE3')}
                                </span>
                              </div>
                            ) : (
                              <div className="inline-flex flex-col items-end gap-1">
                                <input
                                  type="number"
                                  step="0.25"
                                  min="0"
                                  max="20"
                                  placeholder="—"
                                  defaultValue={grade?.[chosenEval] ?? ''}
                                  key={`v_${student.id}_${currentPeriod?.id}_${chosenEval}_${grade?.[chosenEval] ?? 'empty'}`}
                                  onBlur={(e) =>
                                    handleGradeChange(student.id, chosenEval, e.target.value)
                                  }
                                  className={`min-h-[44px] w-20 sm:w-24 rounded-xl border px-2 text-center font-mono text-base font-semibold tabular-nums focus:border-brand-500 focus:outline-none ${
                                    chosenEval === 'eval4'
                                      ? 'border-brand-200 bg-brand-50/40 text-slate-900 dark:border-brand-900 dark:bg-brand-950/30 dark:text-white'
                                      : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
                                  }`}
                                />
                                {chosenEval === 'eval3' && bonus !== 0 && (
                                  <span className="font-mono text-[11px] tabular-nums text-brand-600 dark:text-brand-400">
                                    {avgInfo.effectiveEval3 !== null
                                      ? `${bonus > 0 ? '+' : ''}${formatNum(bonus)} → ${formatNum(avgInfo.effectiveEval3)}`
                                      : `${bonus > 0 ? '+' : ''}${formatNum(bonus)}`}
                                  </span>
                                )}
                                {chosenEval === 'eval4' && (
                                  <span className="text-[11px] text-brand-600 dark:text-brand-400">
                                    Coeff ×2
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop High-Density Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full border-collapse text-start text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                      <th className="px-4 py-3 text-start">{t(lang, 'colStudentName')}</th>
                      <th className="px-2 py-3 text-center">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={evalConfig.includeEval1}
                            onChange={() => handleToggleInclude('includeEval1')}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600"
                          />
                          <span>{evalConfig.eval1Label}</span>
                        </label>
                      </th>
                      <th className="px-2 py-3 text-center">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={evalConfig.includeEval2}
                            onChange={() => handleToggleInclude('includeEval2')}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600"
                          />
                          <span>{evalConfig.eval2Label}</span>
                        </label>
                      </th>
                      <th className="px-2 py-3 text-center">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={evalConfig.includeEval3}
                            onChange={() => handleToggleInclude('includeEval3')}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600"
                          />
                          <span>{evalConfig.eval3Label}</span>
                        </label>
                      </th>
                      <th className="px-2 py-3 text-center">{t(lang, 'bonusOptionLabel')}</th>
                      <th className="px-2 py-3 text-center">{evalConfig.eval4Label}</th>
                      <th className="px-3 py-3 text-end">{t(lang, 'fieldAverage')}</th>
                      <th className="px-4 py-3 text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRows.map(({ student, grade, avgInfo, absCount }) => {
                      const bonus = grade?.bonusPoints ?? 0;
                      return (
                        <tr
                          key={student.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                              <input
                                type="checkbox"
                                checked={student.isRepeater}
                                onChange={() => handleToggleRepeater(student)}
                                title={t(lang, 'repeaterLabel')}
                                aria-label={`${t(lang, 'repeaterLabel')} - ${student.lastName} ${student.firstName}`}
                                className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                              />
                              <span>
                                {student.lastName} {student.firstName}
                              </span>
                              {student.isRepeater && (
                                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                  ({t(lang, 'repeaterShort')})
                                </span>
                              )}
                            </div>
                            <div className="ps-6 text-xs text-slate-500 dark:text-slate-400">
                              {student.matricule} · {absCount} {t(lang, 'absShort')}
                            </div>
                          </td>

                          {(['eval1', 'eval2', 'eval3'] as const).map((field, idx) => {
                            const included =
                              idx === 0
                                ? evalConfig.includeEval1
                                : idx === 1
                                  ? evalConfig.includeEval2
                                  : evalConfig.includeEval3;
                            const val = grade?.[field] ?? null;
                            return (
                              <td key={field} className="px-2 py-2.5 text-center">
                                <input
                                  type="number"
                                  step="0.25"
                                  min="0"
                                  max="20"
                                  placeholder="—"
                                  defaultValue={val ?? ''}
                                  key={`${student.id}_${currentPeriod?.id}_${field}_${val ?? 'empty'}`}
                                  onBlur={(e) => handleGradeChange(student.id, field, e.target.value)}
                                  className={`h-10 w-18 rounded-lg border px-2 text-center font-mono text-sm tabular-nums focus:border-blue-500 focus:outline-none ${
                                    included
                                      ? 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
                                      : 'border-dashed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50'
                                  }`}
                                />
                                {field === 'eval3' && avgInfo.effectiveEval3 !== null && bonus !== 0 && (
                                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-blue-600 dark:text-blue-400">
                                    = {formatNum(avgInfo.effectiveEval3)}
                                  </div>
                                )}
                              </td>
                            );
                          })}

                          {/* Bonus +/- Counter */}
                          <td className="px-2 py-2.5 text-center">
                            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/70">
                              <button
                                type="button"
                                onClick={() => handleBonusDelta(student.id, bonus, -0.5)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-white dark:text-rose-400 dark:hover:bg-slate-700"
                                title="-0.5 point"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span
                                className={`min-w-[48px] font-mono text-xs font-semibold tabular-nums ${
                                  bonus > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : bonus < 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {bonus > 0 ? `+${formatNum(bonus)}` : formatNum(bonus)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleBonusDelta(student.id, bonus, 0.5)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-600 hover:bg-white dark:text-emerald-400 dark:hover:bg-slate-700"
                                title="+0.5 point"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {avgInfo.pendingBonus && (
                              <div className="mt-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                                en attente É3
                              </div>
                            )}
                          </td>

                          {/* Eval 4 (Coeff x2) */}
                          <td className="px-2 py-2.5 text-center">
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              max="20"
                              placeholder="—"
                              defaultValue={grade?.eval4 ?? ''}
                              key={`${student.id}_${currentPeriod?.id}_eval4_${grade?.eval4 ?? 'empty'}`}
                              onBlur={(e) => handleGradeChange(student.id, 'eval4', e.target.value)}
                              className="h-10 w-18 rounded-lg border border-blue-200 bg-blue-50/30 px-2 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-blue-900 dark:bg-blue-950/30 dark:text-white"
                            />
                          </td>

                          {/* Average */}
                          <td className="px-3 py-2.5 text-right" title={avgInfo.formulaText}>
                            <div
                              className={`font-mono text-base font-bold tabular-nums ${
                                avgInfo.average === null
                                  ? 'text-slate-400'
                                  : avgInfo.average >= 10
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {avgInfo.average !== null ? avgInfo.average.toFixed(2) : '—'}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {getLocalizedAppreciation(lang, avgInfo.average)}
                            </div>
                          </td>

                          {/* Row Actions */}
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="PDF"
                                onClick={() => {
                                  if (!currentPeriod) return;
                                  exportStudentBulletinPdf({
                                    student,
                                    cls: currentClass,
                                    yearLabel: activeYear?.label || '',
                                    period: currentPeriod,
                                    grade,
                                    config: evalConfig,
                                    attendance,
                                    schoolName,
                                    teacherName,
                                    rank: rankMap.get(student.id),
                                    classSize: classStudents.length,
                                    classAverage,
                                    lang,
                                  });
                                  onToast(`PDF · ${student.firstName}`);
                                }}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-brand-600 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <FileDown className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Déplacer vers une autre classe"
                                onClick={() => {
                                  setMovingStudent(student);
                                  setMoveTargetClassId(otherClasses[0]?.id || '');
                                  setMovePreserveData(true);
                                }}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-amber-600 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <ArrowRightLeft className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Modifier fiche & appréciation"
                                onClick={() => openEditStudentModal(student, grade)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Supprimer élève"
                                onClick={async () => {
                                  await deleteStudentsBulk([student.id]);
                                  onToast('Élève supprimé');
                                  onRefresh();
                                }}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Thumb-Friendly Cards */}
              <div className="space-y-3 lg:hidden">
                {filteredRows.map(({ student, grade, avgInfo, absCount }) => {
                  const bonus = grade?.bonusPoints ?? 0;
                  return (
                    <div
                      key={student.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                            <input
                              type="checkbox"
                              checked={student.isRepeater}
                              onChange={() => handleToggleRepeater(student)}
                              title={t(lang, 'repeaterLabel')}
                              aria-label={`${t(lang, 'repeaterLabel')} - ${student.lastName} ${student.firstName}`}
                              className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                            />
                            <span className="truncate">
                              {student.lastName} {student.firstName}
                            </span>
                            {student.isRepeater && (
                              <span className="shrink-0 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                ({t(lang, 'repeaterShort')})
                              </span>
                            )}
                          </div>
                          <div className="ps-6 text-xs text-slate-500 dark:text-slate-400">
                            {student.matricule} · {absCount} {t(lang, 'absShort')}
                          </div>
                        </div>
                        <div className="text-end shrink-0">
                          <div
                            className={`font-mono text-xl font-bold tabular-nums ${
                              avgInfo.average === null
                                ? 'text-slate-400'
                                : avgInfo.average >= 10
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {avgInfo.average !== null ? `${avgInfo.average.toFixed(2)}/20` : '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {getLocalizedAppreciation(lang, avgInfo.average)}
                          </div>
                        </div>
                      </div>

                      {/* 4 Evaluations Grid */}
                      <div className="mt-3 grid grid-cols-4 gap-2">
                        {(
                          [
                            { key: 'eval1', label: 'Éval 1', inc: evalConfig.includeEval1 },
                            { key: 'eval2', label: 'Éval 2', inc: evalConfig.includeEval2 },
                            { key: 'eval3', label: 'Éval 3', inc: evalConfig.includeEval3 },
                            { key: 'eval4', label: 'Éval 4 ×2', inc: true },
                          ] as const
                        ).map((item) => {
                          const val = grade?.[item.key] ?? null;
                          return (
                            <div key={item.key}>
                              <label className="mb-1 block text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {item.label}
                                {!item.inc && ' (off)'}
                              </label>
                              <input
                                type="number"
                                step="0.25"
                                min="0"
                                max="20"
                                placeholder="—"
                                defaultValue={val ?? ''}
                                key={`m_${student.id}_${currentPeriod?.id}_${item.key}_${val ?? 'empty'}`}
                                onBlur={(e) => handleGradeChange(student.id, item.key, e.target.value)}
                                className={`min-h-[44px] w-full rounded-xl border px-1 text-center font-mono text-sm tabular-nums focus:border-blue-500 focus:outline-none ${
                                  item.key === 'eval4'
                                    ? 'border-blue-200 bg-blue-50/40 font-semibold dark:border-blue-900 dark:bg-blue-950/30'
                                    : item.inc
                                      ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950'
                                      : 'border-dashed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50'
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Tactile +/- Points Counter */}
                      <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                        <div className="text-xs">
                          <div className="font-medium text-slate-700 dark:text-slate-200">
                            Points +/- (Éval 3)
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {avgInfo.effectiveEval3 !== null
                              ? `Éval 3 effective : ${formatNum(avgInfo.effectiveEval3)}/20`
                              : avgInfo.pendingBonus
                                ? 'Sera compté avec Éval 3'
                                : 'Compteur prêt'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleBonusDelta(student.id, bonus, -1)}
                            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBonusDelta(student.id, bonus, -0.5)}
                            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
                          >
                            -0.5
                          </button>
                          <span className="min-w-[42px] text-center font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                            {bonus > 0 ? `+${formatNum(bonus)}` : formatNum(bonus)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleBonusDelta(student.id, bonus, 0.5)}
                            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400"
                          >
                            +0.5
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBonusDelta(student.id, bonus, 1)}
                            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400"
                          >
                            +1
                          </button>
                        </div>
                      </div>

                      {/* Mobile Actions Footer */}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentPeriod) return;
                            exportStudentBulletinPdf({
                              student,
                              cls: currentClass,
                              yearLabel: activeYear?.label || '',
                              period: currentPeriod,
                              grade,
                              config: evalConfig,
                              attendance,
                              schoolName,
                              teacherName,
                              rank: rankMap.get(student.id),
                              classSize: classStudents.length,
                              classAverage,
                              lang,
                            });
                            onToast(`PDF · ${student.firstName}`);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-950/50"
                        >
                          <FileDown className="h-4 w-4" />
                          PDF
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setMovingStudent(student);
                              setMoveTargetClassId(otherClasses[0]?.id || '');
                              setMovePreserveData(true);
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                            {t(lang, 'moveBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditStudentModal(student, grade)}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            {t(lang, 'profileBtn')}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Modal: Create / Edit Class */}
      {showClassModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingClass ? t(lang, 'editClassTitle') : t(lang, 'newClass')}
              </h3>
              <button
                type="button"
                onClick={() => setShowClassModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveClass} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'classNameField')}
                </label>
                <input
                  type="text"
                  required
                  value={clsForm.name}
                  onChange={(e) => setClsForm({ ...clsForm, name: e.target.value })}
                  placeholder="ex : Terminale S1, 3ème B"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'subjectField')}
                </label>
                <input
                  type="text"
                  required
                  value={clsForm.subject}
                  onChange={(e) => setClsForm({ ...clsForm, subject: e.target.value })}
                  placeholder="ex : Mathématiques"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'roomField')}
                </label>
                <input
                  type="text"
                  value={clsForm.room}
                  onChange={(e) => setClsForm({ ...clsForm, room: e.target.value })}
                  placeholder="ex : Salle B204"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'classColorField')}
                </label>
                <div className="flex items-center gap-2">
                  {CLASS_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setClsForm({ ...clsForm, color: col })}
                      className={`h-9 w-9 rounded-full border-2 ${
                        clsForm.color === col
                          ? 'border-slate-900 scale-110 dark:border-white'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {editingClass ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteClass(editingClass);
                      setShowClassModal(false);
                    }}
                    className="min-h-[44px] rounded-xl px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                  >
                    {t(lang, 'deleteClassBtn')}
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowClassModal(false)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-xs font-semibold dark:border-slate-700"
                  >
                    {t(lang, 'cancelBtn')}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    {t(lang, 'saveBtn')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Student */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingStudent ? t(lang, 'editStudentTitle') : t(lang, 'addStudent')}
              </h3>
              <button
                type="button"
                onClick={() => setShowStudentModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {lang === 'ar' ? 'النسب *' : lang === 'en' ? 'Last Name *' : 'Nom *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={stuForm.lastName}
                    onChange={(e) => setStuForm({ ...stuForm, lastName: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {lang === 'ar' ? 'الاسم الشخصي *' : lang === 'en' ? 'First Name *' : 'Prénom *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={stuForm.firstName}
                    onChange={(e) => setStuForm({ ...stuForm, firstName: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <label className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={stuForm.isRepeater}
                  onChange={(e) => setStuForm({ ...stuForm, isRepeater: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span>{t(lang, 'repeaterLabel')}</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'pdfMatricule')}
                  </label>
                  <input
                    type="text"
                    value={stuForm.matricule}
                    onChange={(e) => setStuForm({ ...stuForm, matricule: e.target.value })}
                    placeholder="Auto"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {lang === 'ar' ? 'تاريخ الميلاد' : lang === 'en' ? 'Birth Date' : 'Date de naissance'}
                  </label>
                  <input
                    type="date"
                    value={stuForm.birthDate}
                    onChange={(e) => setStuForm({ ...stuForm, birthDate: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'pdfContact')}
                </label>
                <input
                  type="text"
                  value={stuForm.parentContact}
                  onChange={(e) => setStuForm({ ...stuForm, parentContact: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              {editingStudent && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'pdfAppreciation')} ({currentPeriod?.name})
                  </label>
                  <textarea
                    rows={2}
                    value={stuForm.appreciation}
                    onChange={(e) => setStuForm({ ...stuForm, appreciation: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'pdfNotesCol')}
                </label>
                <textarea
                  rows={2}
                  value={stuForm.notes}
                  onChange={(e) => setStuForm({ ...stuForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowStudentModal(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-xs font-semibold dark:border-slate-700"
                >
                  {t(lang, 'cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-brand-600 px-5 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  {editingStudent ? t(lang, 'updateBtn') : t(lang, 'addBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Excel / CSV Import */}
      {showImportModal && currentClass && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t(lang, 'importExcel')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'pdfClass')} : {currentClass.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                <span className="text-slate-600 dark:text-slate-300">
                  {lang === 'ar'
                    ? 'الأعمدة المدعومة: Nom, Prénom, Matricule, Contact, DateNaissance, Redoublant'
                    : lang === 'en'
                      ? 'Supported columns: LastName, FirstName, Matricule, Contact, BirthDate, Repeater'
                      : 'Colonnes reconnues : Nom, Prénom, Matricule, Contact, DateNaissance, Redoublant'}
                </span>
                <button
                  type="button"
                  onClick={downloadSampleStudentsExcel}
                  className="font-semibold text-brand-600 hover:underline dark:text-brand-400"
                >
                  {lang === 'ar'
                    ? 'تحميل نموذج .xlsx'
                    : lang === 'en'
                      ? 'Download .xlsx template'
                      : 'Télécharger modèle .xlsx'}
                </button>
              </div>

              <label className="flex min-h-[110px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 p-4 text-center hover:border-brand-500 dark:border-slate-700">
                <Upload className="h-6 w-6 text-slate-400" />
                <span className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  {lang === 'ar'
                    ? 'اختر ملف .xlsx أو .xls أو .csv'
                    : lang === 'en'
                      ? 'Select an .xlsx, .xls or .csv file'
                      : 'Sélectionner un fichier .xlsx, .xls ou .csv'}
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {importError && (
                <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {importError}
                </div>
              )}

              {importRows.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {importRows.length} {t(lang, 'studentsCountLabel')} :
                  </div>
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 text-xs dark:border-slate-700">
                    <table className="w-full text-start">
                      <thead className="bg-slate-50 dark:bg-slate-800">
                        <tr>
                          <th className="px-3 py-2 text-start">{t(lang, 'pdfMatricule')}</th>
                          <th className="px-3 py-2 text-start">
                            {lang === 'ar' ? 'النسب' : lang === 'en' ? 'Last Name' : 'Nom'}
                          </th>
                          <th className="px-3 py-2 text-start">
                            {lang === 'ar' ? 'الاسم' : lang === 'en' ? 'First Name' : 'Prénom'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {importRows.slice(0, 20).map((r, i) => (
                          <tr key={i}>
                            <td className="px-3 py-1.5 font-mono">{r.matricule || 'Auto'}</td>
                            <td className="px-3 py-1.5">{r.lastName}</td>
                            <td className="px-3 py-1.5">{r.firstName}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-xs font-semibold dark:border-slate-700"
                >
                  {t(lang, 'closeBtn')}
                </button>
                <button
                  type="button"
                  disabled={importRows.length === 0}
                  onClick={handleConfirmImport}
                  className="min-h-[44px] rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                >
                  {t(lang, 'addBtn')} {importRows.length > 0 ? `(${importRows.length})` : ''}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Move Student to Another Class */}
      {movingStudent && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t(lang, 'moveStudentTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setMovingStudent(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleMoveStudent} className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t(lang, 'pdfStudentCol')} :{' '}
                <strong className="text-slate-900 dark:text-white">
                  {movingStudent.lastName} {movingStudent.firstName}
                </strong>
              </p>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'targetClassLabel')}
                </label>
                {otherClasses.length === 0 ? (
                  <p className="text-xs text-amber-600">
                    {t(lang, 'noneFound')}
                  </p>
                ) : (
                  <select
                    value={moveTargetClassId}
                    onChange={(e) => setMoveTargetClassId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {otherClasses.map((c) => {
                      const yr = years.find((y) => y.id === c.yearId);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.subject} · {yr?.label})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={movePreserveData}
                  onChange={(e) => setMovePreserveData(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span className="text-slate-700 dark:text-slate-200">
                  {t(lang, 'preserveDataMove')}
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMovingStudent(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-xs font-semibold dark:border-slate-700"
                >
                  {t(lang, 'cancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={!moveTargetClassId}
                  className="min-h-[44px] rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                >
                  {t(lang, 'confirmMoveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
