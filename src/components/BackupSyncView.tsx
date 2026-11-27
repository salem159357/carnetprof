import React, { useState } from 'react';
import {
  Building2,
  Check,
  Code2,
  Database,
  Download,
  Globe,
  History,
  LogOut,
  Palette,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import type {
  AppLanguage,
  DatabaseSnapshot,
  TeacherAccount,
  ThemeColorId,
} from '../types';
import {
  activateSchoolHistoryEntry,
  changeSchoolWithHistory,
  clearAllData,
  deleteSchoolHistoryEntry,
  getDatabaseBytes,
  getDatabaseSizeKb,
  readSnapshot,
  replaceDatabaseFromBytes,
  resetToDemoData,
  restoreFromSnapshot,
  setAppSetting,
} from '../db/sqlite';
import { exportCompleteFlutterZip } from '../utils/flutterExport';
import { THEME_PALETTES } from '../utils/themeColors';
import { t } from '../i18n/translations';

interface BackupSyncViewProps {
  snapshot: DatabaseSnapshot;
  teacherName: string;
  schoolName: string;
  lang: AppLanguage;
  themeColor: ThemeColorId;
  currentTeacher: TeacherAccount;
  onLanguageChange: (lang: AppLanguage) => Promise<void>;
  onThemeColorChange: (color: ThemeColorId) => Promise<void>;
  onLogout: () => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export const BackupSyncView: React.FC<BackupSyncViewProps> = ({
  snapshot,
  teacherName,
  schoolName,
  lang,
  themeColor,
  currentTeacher,
  onLanguageChange,
  onThemeColorChange,
  onLogout,
  onRefresh,
  onToast,
}) => {
  const [tName, setTName] = useState(teacherName);
  const [zipBusy, setZipBusy] = useState(false);

  // School switcher & history form
  const [newSchoolName, setNewSchoolName] = useState('');
  const [schoolPeriodLabel, setSchoolPeriodLabel] = useState('Semestre 1');
  const [schoolAcademicYear, setSchoolAcademicYear] = useState(
    () => snapshot.academicYears.find((y) => y.isActive)?.label || '2026-2027'
  );
  const [schoolStartDate, setSchoolStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [schoolEndDate, setSchoolEndDate] = useState('');

  const dbSizeKb = getDatabaseSizeKb();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await setAppSetting('teacher_name', tName.trim());
    onToast(
      lang === 'ar'
        ? 'تم حفظ بيانات الأستاذ في SQLite'
        : lang === 'en'
          ? 'Teacher settings saved in SQLite'
          : 'Paramètres enseignant enregistrés dans SQLite'
    );
    onRefresh();
  };

  const handleChangeSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchoolName.trim()) return;
    await changeSchoolWithHistory({
      schoolName: newSchoolName.trim(),
      periodLabel: schoolPeriodLabel.trim(),
      academicYear: schoolAcademicYear.trim(),
      startDate: schoolStartDate,
      endDate: schoolEndDate,
    });
    setNewSchoolName('');
    setSchoolEndDate('');
    onToast(
      lang === 'ar'
        ? 'تم تغيير المؤسسة وحفظها في السجل'
        : lang === 'en'
          ? 'School updated and archived in history'
          : 'Établissement mis à jour et archivé dans l’historique'
    );
    onRefresh();
  };

  const handleExportSqlite = () => {
    const bytes = getDatabaseBytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/x-sqlite3' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carnetpro_${new Date().toISOString().slice(0, 10)}.sqlite`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Base SQLite (.sqlite) exportée');
  };

  const handleImportSqlite = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      await replaceDatabaseFromBytes(new Uint8Array(buf));
      onToast('Base SQLite importée avec succès');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Fichier SQLite invalide');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportJson = () => {
    const snap = readSnapshot();
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carnetpro_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Sauvegarde JSON exportée');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DatabaseSnapshot;
      if (!parsed.academicYears || !parsed.classes || !parsed.students) {
        throw new Error('Structure JSON incompatible');
      }
      await restoreFromSnapshot(parsed);
      onToast('Sauvegarde JSON importée dans SQLite');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Fichier JSON invalide');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadFlutterZip = async () => {
    setZipBusy(true);
    try {
      await exportCompleteFlutterZip(snapshot);
      onToast(
        lang === 'ar'
          ? 'تم تحميل مشروع Flutter الكامل (.zip)'
          : lang === 'en'
            ? 'Complete Flutter ZIP project downloaded'
            : 'Projet Flutter complet (.zip) téléchargé'
      );
    } finally {
      setZipBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t(lang, 'syncTitle')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {t(lang, 'syncSubtitle')} ({dbSizeKb} Ko SQLite)
        </p>
      </div>

      {/* Row 1: Language, Theme Color & Teacher Account */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Language Picker */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'languageLabel')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">FR · العربية (RTL) · EN</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'fr', label: 'Français' },
                { id: 'ar', label: 'العربية' },
                { id: 'en', label: 'English' },
              ] as const
            ).map((opt) => {
              const active = lang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onLanguageChange(opt.id)}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Theme Color Picker */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'themeColorLabel')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {THEME_PALETTES.find((p) => p.id === themeColor)?.[
                  lang === 'ar' ? 'labelAr' : lang === 'en' ? 'labelEn' : 'labelFr'
                ] || 'Cobalt'}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {THEME_PALETTES.map((pal) => {
              const active = themeColor === pal.id;
              const label =
                lang === 'ar' ? pal.labelAr : lang === 'en' ? pal.labelEn : pal.labelFr;
              return (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() => onThemeColorChange(pal.id)}
                  className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: pal.swatch }}
                  >
                    {active && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Teacher Session Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <UserCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-semibold text-slate-900 dark:text-white">
                {currentTeacher.fullName}
              </h2>
              <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                {currentTeacher.email}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-3 flex gap-2">
            <input
              type="text"
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              className="min-h-[42px] flex-1 rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              placeholder={t(lang, 'fullNameLabel')}
            />
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              OK
            </button>
          </form>

          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/50 px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
            <span>{t(lang, 'logout')}</span>
          </button>
        </section>
      </div>

      {/* Row 2: School Switcher & History + Flutter ZIP */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* School Switcher & History */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t(lang, 'schoolSectionTitle')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'currentSchoolLabel')} :{' '}
                  <strong className="text-slate-900 dark:text-white">{schoolName}</strong>
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleChangeSchool}
            className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-2 dark:bg-slate-800/50"
          >
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'newSchoolName')} *
              </label>
              <input
                type="text"
                required
                value={newSchoolName}
                onChange={(e) => setNewSchoolName(e.target.value)}
                placeholder="ex: Lycée Ibn Sina"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'schoolPeriodLabel')}
              </label>
              <input
                type="text"
                value={schoolPeriodLabel}
                onChange={(e) => setSchoolPeriodLabel(e.target.value)}
                placeholder="Semestre 1 / Trimestre 2"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'pdfYear')}
              </label>
              <input
                type="text"
                value={schoolAcademicYear}
                onChange={(e) => setSchoolAcademicYear(e.target.value)}
                placeholder="2026-2027"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'schoolStartDate')}
              </label>
              <input
                type="date"
                value={schoolStartDate}
                onChange={(e) => setSchoolStartDate(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'schoolEndDate')}
              </label>
              <input
                type="date"
                value={schoolEndDate}
                onChange={(e) => setSchoolEndDate(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="min-h-[42px] w-full rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700"
              >
                {t(lang, 'changeSchoolBtn')}
              </button>
            </div>
          </form>

          {/* Historical list */}
          <div className="mt-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <History className="h-3.5 w-3.5" />
              <span>
                {t(lang, 'schoolHistoryTitle')} ({snapshot.schoolHistory.length})
              </span>
            </div>
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {snapshot.schoolHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                      <span className="truncate">{entry.schoolName}</span>
                      {entry.isCurrent && (
                        <span className="font-mono text-[10px] font-bold text-brand-600 dark:text-brand-400">
                          ● {t(lang, 'activeBadge')}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.periodLabel} · {entry.academicYear || '—'} ·{' '}
                      <span className="font-mono tabular-nums">
                        {entry.startDate || '?'} → {entry.endDate || '…'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!entry.isCurrent && (
                      <button
                        type="button"
                        onClick={async () => {
                          await activateSchoolHistoryEntry(entry.id);
                          onRefresh();
                        }}
                        className="min-h-[32px] rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-brand-600 hover:bg-brand-50 dark:border-slate-700 dark:text-brand-400"
                      >
                        {t(lang, 'activateBtn')}
                      </button>
                    )}
                    {snapshot.schoolHistory.length > 1 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSchoolHistoryEntry(entry.id);
                          onRefresh();
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Complete Flutter ZIP Project Export */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <Code2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t(lang, 'flutterZipTitle')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Flutter 3 · sqflite · FR/AR/EN · PDF · Theme
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {t(lang, 'flutterZipDesc')}
            </p>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <div>carnetpro_flutter_project.zip</div>
              <div>├── pubspec.yaml &amp; assets/carnetpro_seed.json</div>
              <div>├── lib/main.dart (Theme + Dark + FR/AR/EN + Années)</div>
              <div>├── lib/db/database_helper.dart (13 tables SQLite)</div>
              <div>├── lib/utils/grade_calculator.dart &amp; pdf_exporter.dart</div>
              <div>└── lib/screens/*.dart (9 écrans fidèles au Preview)</div>
            </div>
          </div>

          <button
            type="button"
            disabled={zipBusy}
            onClick={handleDownloadFlutterZip}
            className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{t(lang, 'flutterZipBtn')}</span>
          </button>
        </section>
      </div>

      {/* Row 3: Local SQLite & JSON Import/Export */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'sqliteSectionTitle')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {snapshot.academicYears.length} · {snapshot.classes.length}{' '}
                {t(lang, 'classesCountLabel')} · {snapshot.students.length}{' '}
                {t(lang, 'studentsCountLabel')}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportSqlite}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              {t(lang, 'exportSqliteBtn')}
            </button>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
              <Upload className="h-4 w-4" />
              {t(lang, 'importSqliteBtn')}
              <input
                type="file"
                accept=".sqlite,.db,.sqlite3"
                onChange={handleImportSqlite}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Download className="h-4 w-4" />
              {t(lang, 'exportJsonBtn')}
            </button>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">
              <Upload className="h-4 w-4" />
              {t(lang, 'importJsonBtn')}
              <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={async () => {
                await resetToDemoData();
                onToast(t(lang, 'resetDemoBtn'));
                onRefresh();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t(lang, 'resetDemoBtn')}
            </button>

            <button
              type="button"
              onClick={async () => {
                await clearAllData();
                onToast(t(lang, 'clearDbBtn'));
                onRefresh();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-rose-600 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t(lang, 'clearDbBtn')}
            </button>
          </div>
        </section>
    </div>
  );
};
