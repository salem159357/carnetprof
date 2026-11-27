import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Database,
  Edit3,
  FolderArchive,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Plus,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AcademicYear,
  ActiveTab,
  AppLanguage,
  DatabaseSnapshot,
  TeacherAccount,
  ThemeColorId,
} from './types';
import {
  createAcademicYear,
  deleteAcademicYear,
  getTeacherById,
  initDatabase,
  readSnapshot,
  setActiveAcademicYear,
  setAppSetting,
  updateAcademicYear,
} from './db/sqlite';
import { DashboardView } from './components/DashboardView';
import { ClassesAndGradesView } from './components/ClassesAndGradesView';
import { AttendanceView } from './components/AttendanceView';
import { ScheduleView } from './components/ScheduleView';
import { StatisticsView } from './components/StatisticsView';
import { DocumentsArchiveView } from './components/DocumentsArchiveView';
import { BulkOperationsView } from './components/BulkOperationsView';
import { BackupSyncView } from './components/BackupSyncView';
import { LoginScreen } from './components/LoginScreen';
import { applyThemeColor } from './utils/themeColors';
import { isRtl, t } from './i18n/translations';

const AUTH_TEACHER_STORAGE_KEY = 'carnetpro_auth_teacher_id';
const LANG_STORAGE_KEY = 'carnetpro_lang';
const THEME_COLOR_STORAGE_KEY = 'carnetpro_theme_color';

const VALID_LANGS: AppLanguage[] = ['fr', 'ar', 'en'];
const VALID_THEME_COLORS: ThemeColorId[] = ['blue', 'emerald', 'indigo', 'amber', 'rose', 'slate'];

function isAppLanguage(val: unknown): val is AppLanguage {
  return typeof val === 'string' && VALID_LANGS.includes(val as AppLanguage);
}

function isThemeColorId(val: unknown): val is ThemeColorId {
  return typeof val === 'string' && VALID_THEME_COLORS.includes(val as ThemeColorId);
}

function playReminderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // ignore audio restrictions
  }
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [snapshot, setSnapshot] = useState<DatabaseSnapshot | null>(null);
  const [currentTeacher, setCurrentTeacher] = useState<TeacherAccount | null>(null);

  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return isAppLanguage(saved) ? saved : 'fr';
    } catch {
      return 'fr';
    }
  });

  const [themeColor, setThemeColor] = useState<ThemeColorId>(() => {
    try {
      const saved = localStorage.getItem(THEME_COLOR_STORAGE_KEY);
      return isThemeColorId(saved) ? saved : 'blue';
    } catch {
      return 'blue';
    }
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [activePeriodId, setActivePeriodId] = useState<string>('');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('carnetpro_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [showMobileMore, setShowMobileMore] = useState(false);
  const [showYearModal, setShowYearModal] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('2027-2028');
  const [newYearPeriodCount, setNewYearPeriodCount] = useState<number>(3);
  const [editingYearId, setEditingYearId] = useState<string | null>(null);
  const [editYearLabel, setEditYearLabel] = useState('');
  const [editPeriodCount, setEditPeriodCount] = useState<number>(3);
  const [editPeriodNames, setEditPeriodNames] = useState<string[]>([]);
  const [confirmDeleteYearId, setConfirmDeleteYearId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeReminder, setActiveReminder] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);

  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));

  const firedRemindersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('carnetpro_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = isRtl(lang) ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    applyThemeColor(themeColor);
    try {
      localStorage.setItem(THEME_COLOR_STORAGE_KEY, themeColor);
    } catch {
      // ignore
    }
  }, [themeColor]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 3000);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const refreshData = useCallback(() => {
    const snap = readSnapshot();
    setSnapshot(snap);
    if (isAppLanguage(snap.settings.language)) {
      setLang(snap.settings.language);
    }
    if (isThemeColorId(snap.settings.theme_color)) {
      setThemeColor(snap.settings.theme_color);
    }
    try {
      const savedTeacherId = localStorage.getItem(AUTH_TEACHER_STORAGE_KEY);
      if (savedTeacherId) {
        const verified = getTeacherById(savedTeacherId);
        if (verified) {
          setCurrentTeacher(verified);
        } else {
          localStorage.removeItem(AUTH_TEACHER_STORAGE_KEY);
          setCurrentTeacher(null);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    initDatabase()
      .then(() => {
        const snap = readSnapshot();
        setSnapshot(snap);

        if (isAppLanguage(snap.settings.language)) {
          setLang(snap.settings.language);
        }
        if (isThemeColorId(snap.settings.theme_color)) {
          setThemeColor(snap.settings.theme_color);
        }

        try {
          const savedId = localStorage.getItem(AUTH_TEACHER_STORAGE_KEY);
          if (savedId) {
            const teacher = getTeacherById(savedId);
            if (teacher) {
              setCurrentTeacher(teacher);
            } else {
              localStorage.removeItem(AUTH_TEACHER_STORAGE_KEY);
            }
          }
        } catch {
          // ignore
        }

        const yr = snap.academicYears.find((y) => y.isActive) || snap.academicYears[0];
        if (yr) {
          const yrPeriods = snap.periods.filter((p) => p.yearId === yr.id);
          if (yrPeriods[0]) setActivePeriodId(yrPeriods[0].id);
          const yrClasses = snap.classes.filter((c) => c.yearId === yr.id);
          if (yrClasses[0]) setSelectedClassId(yrClasses[0].id);
        }
        setReady(true);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'SQLite init error');
      });
  }, []);

  const activeYear = useMemo(() => {
    if (!snapshot) return undefined;
    return snapshot.academicYears.find((y) => y.isActive) || snapshot.academicYears[0];
  }, [snapshot]);

  const yearPeriods = useMemo(() => {
    if (!snapshot || !activeYear) return [];
    return snapshot.periods
      .filter((p) => p.yearId === activeYear.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }, [snapshot, activeYear]);

  // Keep activePeriodId and selectedClassId synced when switching academic year
  useEffect(() => {
    if (!snapshot || !activeYear) return;
    if (!yearPeriods.some((p) => p.id === activePeriodId)) {
      setActivePeriodId(yearPeriods[0]?.id || '');
    }
    const yrClasses = snapshot.classes.filter((c) => c.yearId === activeYear.id);
    if (!yrClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(yrClasses[0]?.id || '');
    }
  }, [snapshot, activeYear, yearPeriods, activePeriodId, selectedClassId]);

  const fireReminder = useCallback((title: string, subtitle: string) => {
    setActiveReminder({ title, subtitle });
    playReminderChime();
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, { body: subtitle });
      } catch {
        // ignore in restricted iframe contexts
      }
    }
  }, []);

  // Automatic Schedule Reminder Checker
  useEffect(() => {
    if (!snapshot || !activeYear || !currentTeacher) return;
    const checkSchedules = () => {
      const now = new Date();
      const jsDay = now.getDay(); // 0=Sun..6=Sat
      const dow = jsDay === 0 ? 7 : jsDay;
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const dateStr = now.toISOString().slice(0, 10);

      for (const slot of snapshot.schedules) {
        if (slot.yearId !== activeYear.id || !slot.reminderEnabled || slot.dayOfWeek !== dow) {
          continue;
        }
        const [sh, sm] = slot.startTime.split(':').map(Number);
        if (Number.isNaN(sh) || Number.isNaN(sm)) continue;
        const slotStartMin = sh * 60 + sm;
        const diff = slotStartMin - nowMinutes;
        if (diff >= 0 && diff <= slot.reminderMinutes) {
          const key = `${slot.id}_${dateStr}`;
          if (!firedRemindersRef.current.has(key)) {
            firedRemindersRef.current.add(key);
            const cls = snapshot.classes.find((c) => c.id === slot.classId);
            const label =
              lang === 'ar'
                ? `حصة خلال ${diff} د : ${cls?.name || 'القسم'}`
                : lang === 'en'
                  ? `Class in ${diff} min: ${cls?.name || 'Class'}`
                  : `Cours dans ${diff === 0 ? 'quelques instants' : `${diff} min`} : ${cls?.name || 'Classe'}`;
            fireReminder(
              label,
              `${slot.startTime} - ${slot.endTime} · ${slot.room || cls?.room || ''}`
            );
          }
        }
      }
    };

    checkSchedules();
    const interval = setInterval(checkSchedules, 20000);
    return () => clearInterval(interval);
  }, [snapshot, activeYear, currentTeacher, lang, fireReminder]);

  const handleLanguageChange = useCallback(async (nextLang: AppLanguage) => {
    setLang(nextLang);
    try {
      await setAppSetting('language', nextLang);
      setSnapshot(readSnapshot());
    } catch {
      // fallback if DB not ready yet
    }
  }, []);

  const handleThemeColorChange = useCallback(async (nextColor: ThemeColorId) => {
    setThemeColor(nextColor);
    try {
      await setAppSetting('theme_color', nextColor);
      setSnapshot(readSnapshot());
    } catch {
      // ignore
    }
  }, []);

  const handleAuthenticated = useCallback((teacher: TeacherAccount) => {
    try {
      localStorage.setItem(AUTH_TEACHER_STORAGE_KEY, teacher.id);
    } catch {
      // ignore
    }
    setCurrentTeacher(teacher);
    setSnapshot(readSnapshot());
  }, []);

  const handleLogout = useCallback(() => {
    try {
      localStorage.removeItem(AUTH_TEACHER_STORAGE_KEY);
    } catch {
      // ignore
    }
    setCurrentTeacher(null);
    setShowMobileMore(false);
    setActiveReminder(null);
  }, []);

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotificationPermission(perm);
      showToast(
        perm === 'granted'
          ? lang === 'ar'
            ? 'تم تفعيل التنبيهات'
            : lang === 'en'
              ? 'Notifications enabled'
              : 'Notifications activées pour vos cours'
          : lang === 'ar'
            ? 'التنبيهات المرئية مفعلة داخل التطبيق'
            : lang === 'en'
              ? 'Visual in-app reminders active'
              : 'Notifications refusées (alertes visuelles maintenues)'
      );
    } catch {
      showToast('OK');
    }
  };

  const handleSwitchYear = async (yearId: string) => {
    await setActiveAcademicYear(yearId);
    refreshData();
    setShowYearModal(false);
    showToast(
      lang === 'ar'
        ? 'تم اختيار السنة الدراسية'
        : lang === 'en'
          ? 'Academic year switched'
          : 'Année scolaire sélectionnée'
    );
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearLabel.trim()) return;
    await createAcademicYear(newYearLabel.trim(), true, newYearPeriodCount);
    refreshData();
    setShowYearModal(false);
    setNewYearLabel('');
    setNewYearPeriodCount(3);
    showToast(t(lang, 'yearCreatedToast'));
  };

  const buildDefaultPeriodName = (idx: number, count: number): string => {
    if (lang === 'ar') {
      return count === 2 ? `الأسدوس ${idx + 1}` : `الفصل ${idx + 1}`;
    }
    if (lang === 'en') {
      return count === 2 ? `Semester ${idx + 1}` : `Term ${idx + 1}`;
    }
    return count === 2 ? `Semestre ${idx + 1}` : `Trimestre ${idx + 1}`;
  };

  const startEditYear = (yr: AcademicYear) => {
    if (!snapshot) return;
    const yrPeriods = snapshot.periods
      .filter((p) => p.yearId === yr.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    const count = Math.max(1, Math.min(6, yrPeriods.length || 3));
    setEditingYearId(yr.id);
    setConfirmDeleteYearId(null);
    setEditYearLabel(yr.label);
    setEditPeriodCount(count);
    setEditPeriodNames(
      Array.from({ length: count }, (_, idx) => yrPeriods[idx]?.name || buildDefaultPeriodName(idx, count))
    );
  };

  const handleEditPeriodCountChange = (nextCount: number) => {
    const safe = Math.max(1, Math.min(6, nextCount));
    setEditPeriodCount(safe);
    setEditPeriodNames((prev) =>
      Array.from({ length: safe }, (_, idx) => prev[idx] || buildDefaultPeriodName(idx, safe))
    );
  };

  const handleSaveEditYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingYearId || !editYearLabel.trim()) return;
    await updateAcademicYear(editingYearId, editYearLabel.trim(), editPeriodCount, editPeriodNames);
    refreshData();
    setEditingYearId(null);
    showToast(t(lang, 'yearUpdatedToast'));
  };

  const handleDeleteYear = async (yearId: string) => {
    if (!snapshot || snapshot.academicYears.length <= 1) {
      setConfirmDeleteYearId(null);
      showToast(t(lang, 'cannotDeleteLastYear'));
      return;
    }
    try {
      await deleteAcademicYear(yearId);
      if (editingYearId === yearId) setEditingYearId(null);
      setConfirmDeleteYearId(null);
      refreshData();
      showToast(t(lang, 'yearDeletedToast'));
    } catch (err) {
      if (err instanceof Error && err.message === 'LAST_YEAR_CANNOT_DELETE') {
        showToast(t(lang, 'cannotDeleteLastYear'));
      } else {
        showToast(err instanceof Error ? err.message : 'Error');
      }
    }
  };

  const handleNavigate = (tab: ActiveTab, classId?: string) => {
    if (classId) setSelectedClassId(classId);
    setActiveTab(tab);
    setShowMobileMore(false);
  };

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 dark:border-rose-900 dark:bg-slate-900">
          <h1 className="font-display text-lg font-bold text-rose-700 dark:text-rose-400">
            SQLite Error
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!ready || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="space-y-3 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            SQLite...
          </p>
        </div>
      </div>
    );
  }

  if (!currentTeacher) {
    return (
      <LoginScreen
        lang={lang}
        onChangeLang={handleLanguageChange}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const teacherName = snapshot.settings.teacher_name || currentTeacher.fullName || 'Enseignant';
  const schoolName = snapshot.settings.school_name || 'Établissement Scolaire';

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t(lang, 'navDashboard'), icon: LayoutDashboard },
    { id: 'classes', label: t(lang, 'navClasses'), icon: BookOpen },
    { id: 'attendance', label: t(lang, 'navAttendance'), icon: ClipboardCheck },
    { id: 'schedule', label: t(lang, 'navSchedule'), icon: CalendarClock },
    { id: 'stats', label: t(lang, 'navStats'), icon: BarChart3 },
    { id: 'documents', label: t(lang, 'navDocuments'), icon: FolderArchive },
    { id: 'bulk', label: t(lang, 'navBulk'), icon: Layers },
    { id: 'sync', label: t(lang, 'navSync'), icon: Database },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-slate-200 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5 dark:border-slate-800">
          <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {t(lang, 'appName')}
          </span>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            title={darkMode ? 'Light' : 'Dark'}
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        {/* Academic Year Switcher */}
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'activeYear')}
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingYearId(null);
              setConfirmDeleteYearId(null);
              setShowYearModal(true);
            }}
            className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <span className="tabular-nums">{activeYear?.label || '2026-2027'}</span>
            <span className="text-xs font-medium text-brand-600 dark:text-brand-400">
              {t(lang, 'change')}
            </span>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Language, Teacher & School, Logout */}
        <div className="space-y-3 border-t border-slate-100 p-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            {(['fr', 'ar', 'en'] as AppLanguage[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => handleLanguageChange(code)}
                className={`min-h-[28px] rounded-lg px-2 text-[11px] font-bold uppercase transition-colors ${
                  lang === code
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {code === 'ar' ? 'AR' : code.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-semibold text-slate-800 dark:text-slate-200">
                {teacherName}
              </div>
              <div className="truncate text-[11px]">{schoolName}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title={t(lang, 'logout')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Top App Bar (56px) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/90">
        <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
          {t(lang, 'appName')}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setEditingYearId(null);
              setConfirmDeleteYearId(null);
              setShowYearModal(true);
            }}
            className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {activeYear?.label}
          </button>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Active Course Reminder Banner */}
      {activeReminder && (
        <div className="sticky top-14 z-30 border-b border-brand-200 bg-brand-600 px-4 py-3 text-white lg:top-0 lg:ms-64">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Bell className="h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{activeReminder.title}</div>
                <div className="truncate text-xs text-brand-100">{activeReminder.subtitle}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveReminder(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="px-4 pb-24 pt-5 sm:px-6 lg:ms-64 lg:px-8 lg:pb-10 lg:pt-7">
        <div className="mx-auto max-w-6xl">
          {activeTab === 'dashboard' && (
            <DashboardView
              activeYear={activeYear}
              periods={yearPeriods}
              activePeriodId={activePeriodId}
              onSelectPeriod={setActivePeriodId}
              classes={snapshot.classes}
              students={snapshot.students}
              grades={snapshot.grades}
              evalConfigs={snapshot.evalConfigs}
              attendance={snapshot.attendance}
              schedules={snapshot.schedules}
              lang={lang}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'classes' && (
            <ClassesAndGradesView
              activeYear={activeYear}
              years={snapshot.academicYears}
              periods={yearPeriods}
              activePeriodId={activePeriodId}
              onSelectPeriod={setActivePeriodId}
              classes={snapshot.classes}
              selectedClassId={selectedClassId}
              onSelectClass={setSelectedClassId}
              students={snapshot.students}
              grades={snapshot.grades}
              evalConfigs={snapshot.evalConfigs}
              attendance={snapshot.attendance}
              schoolName={schoolName}
              teacherName={teacherName}
              lang={lang}
              onRefresh={refreshData}
              onToast={showToast}
            />
          )}

          {activeTab === 'attendance' && (
            <AttendanceView
              activeYear={activeYear}
              periods={yearPeriods}
              activePeriodId={activePeriodId}
              onSelectPeriod={setActivePeriodId}
              classes={snapshot.classes}
              selectedClassId={selectedClassId}
              onSelectClass={setSelectedClassId}
              students={snapshot.students}
              attendance={snapshot.attendance}
              teacherAbsences={snapshot.teacherAbsences}
              currentTeacherId={currentTeacher.id}
              teacherName={teacherName}
              lang={lang}
              onRefresh={refreshData}
              onToast={showToast}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleView
              activeYear={activeYear}
              classes={snapshot.classes}
              schedules={snapshot.schedules}
              notificationPermission={notificationPermission}
              onRequestNotifications={handleRequestNotifications}
              onTriggerTestReminder={() =>
                fireReminder(
                  lang === 'ar'
                    ? 'تنبيه تجريبي : حصة قريبة'
                    : lang === 'en'
                      ? 'Test Reminder: Upcoming Class'
                      : 'Rappel de cours (Test) : Terminale S1',
                  '15 min · B204'
                )
              }
              lang={lang}
              onRefresh={refreshData}
              onToast={showToast}
            />
          )}

          {activeTab === 'stats' && (
            <StatisticsView
              activeYear={activeYear}
              periods={yearPeriods}
              classes={snapshot.classes}
              students={snapshot.students}
              grades={snapshot.grades}
              evalConfigs={snapshot.evalConfigs}
              attendance={snapshot.attendance}
              lang={lang}
              onToast={showToast}
            />
          )}

          {activeTab === 'documents' && (
            <DocumentsArchiveView
              activeYear={activeYear}
              years={snapshot.academicYears}
              documents={snapshot.adminDocuments}
              schoolName={schoolName}
              lang={lang}
              onRefresh={refreshData}
              onToast={showToast}
            />
          )}

          {activeTab === 'bulk' && (
            <BulkOperationsView
              activeYear={activeYear}
              years={snapshot.academicYears}
              periods={yearPeriods}
              activePeriodId={activePeriodId}
              onSelectPeriod={setActivePeriodId}
              classes={snapshot.classes}
              students={snapshot.students}
              grades={snapshot.grades}
              evalConfigs={snapshot.evalConfigs}
              lang={lang}
              onRefresh={refreshData}
              onToast={showToast}
            />
          )}

          {activeTab === 'sync' && (
            <BackupSyncView
              snapshot={snapshot}
              teacherName={teacherName}
              schoolName={schoolName}
              lang={lang}
              themeColor={themeColor}
              currentTeacher={currentTeacher}
              onLanguageChange={handleLanguageChange}
              onThemeColorChange={handleThemeColorChange}
              onLogout={handleLogout}
              onRefresh={refreshData}
              onToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (64px) */}
      <nav className="fixed bottom-0 start-0 end-0 z-40 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid h-16 grid-cols-5 items-center">
          {(
            [
              { id: 'dashboard', label: t(lang, 'mobileDashboard'), icon: LayoutDashboard },
              { id: 'classes', label: t(lang, 'mobileClasses'), icon: BookOpen },
              { id: 'attendance', label: t(lang, 'mobileAttendance'), icon: ClipboardCheck },
              { id: 'schedule', label: t(lang, 'mobileSchedule'), icon: CalendarClock },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex h-full flex-col items-center justify-center gap-1 ${
                  active
                    ? 'text-brand-600 dark:text-brand-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowMobileMore(true)}
            className={`flex h-full flex-col items-center justify-center gap-1 ${
              ['stats', 'documents', 'bulk', 'sync'].includes(activeTab)
                ? 'text-brand-600 dark:text-brand-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span className="text-[11px] font-medium tracking-tight">{t(lang, 'mobileMore')}</span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet Drawer ("Plus") */}
      {showMobileMore && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={() => setShowMobileMore(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white p-5 pb-8 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {teacherName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{schoolName}</p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                {(['fr', 'ar', 'en'] as AppLanguage[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleLanguageChange(code)}
                    className={`min-h-[28px] rounded-lg px-2 text-xs font-bold uppercase ${
                      lang === code ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleNavigate('stats')}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-800"
              >
                <BarChart3 className="h-5 w-5 text-brand-600" />
                {t(lang, 'navStats')}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('documents')}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-800"
              >
                <FolderArchive className="h-5 w-5 text-indigo-600" />
                {t(lang, 'navDocuments')}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('bulk')}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-800"
              >
                <Layers className="h-5 w-5 text-amber-600" />
                {t(lang, 'navBulk')}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('sync')}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-800"
              >
                <Database className="h-5 w-5 text-emerald-600" />
                {t(lang, 'navSync')}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-rose-200 px-4 text-sm font-semibold text-rose-600 dark:border-rose-900/60 dark:text-rose-400"
              >
                <LogOut className="h-5 w-5" />
                {t(lang, 'logout')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Academic Year Modal (Create / Edit / Delete with confirmation / Switch) */}
      {showYearModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t(lang, 'academicYearsTitle')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowYearModal(false);
                  setEditingYearId(null);
                  setConfirmDeleteYearId(null);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {snapshot.academicYears.map((yr) => {
                const yrPeriodCount = snapshot.periods.filter((p) => p.yearId === yr.id).length;
                const yrClassCount = snapshot.classes.filter((c) => c.yearId === yr.id).length;
                const isEditing = editingYearId === yr.id;
                const isConfirmingDelete = confirmDeleteYearId === yr.id;
                const isActive = yr.id === activeYear?.id;

                return (
                  <div
                    key={yr.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isActive
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-950/50'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchYear(yr.id)}
                        className="flex min-h-[38px] flex-1 items-center justify-between gap-2 text-start"
                      >
                        <div>
                          <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                            {yr.label}
                            {isActive && (
                              <span className="ms-2 text-[11px] font-bold uppercase text-brand-600 dark:text-brand-400">
                                ({t(lang, 'activeBadge')})
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {yrPeriodCount} {t(lang, 'trimestersWord')} · {yrClassCount}{' '}
                            {t(lang, 'classesCountLabel')}
                          </div>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingYearId(null) : startEditYear(yr))}
                          title={t(lang, 'editBtn')}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (snapshot.academicYears.length <= 1) {
                              showToast(t(lang, 'cannotDeleteLastYear'));
                              return;
                            }
                            setEditingYearId(null);
                            setConfirmDeleteYearId(isConfirmingDelete ? null : yr.id);
                          }}
                          title={t(lang, 'deleteBtn')}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-800 dark:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isConfirmingDelete && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        <span className="font-medium">{t(lang, 'confirmDeleteYear')}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteYearId(null)}
                            className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {t(lang, 'cancelBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteYear(yr.id)}
                            className="min-h-[34px] rounded-lg bg-rose-600 px-3 font-semibold text-white hover:bg-rose-700"
                          >
                            {t(lang, 'confirmDeleteBtn')}
                          </button>
                        </div>
                      </div>
                    )}

                    {isEditing && (
                      <form
                        onSubmit={handleSaveEditYear}
                        className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-700"
                      >
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {t(lang, 'editYearTitle')}
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              {t(lang, 'yearLabelInput')}
                            </label>
                            <input
                              type="text"
                              required
                              value={editYearLabel}
                              onChange={(e) => setEditYearLabel(e.target.value)}
                              className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              {t(lang, 'periodCountLabel')}
                            </label>
                            <select
                              value={editPeriodCount}
                              onChange={(e) => handleEditPeriodCountChange(Number(e.target.value))}
                              className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                            >
                              {[1, 2, 3, 4, 5, 6].map((n) => (
                                <option key={n} value={n}>
                                  {n} {t(lang, 'trimestersWord')}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {editPeriodNames.map((pName, idx) => (
                            <input
                              key={idx}
                              type="text"
                              value={pName}
                              onChange={(e) =>
                                setEditPeriodNames((prev) =>
                                  prev.map((item, i) => (i === idx ? e.target.value : item))
                                )
                              }
                              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                            />
                          ))}
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingYearId(null)}
                            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                          >
                            {t(lang, 'cancelBtn')}
                          </button>
                          <button
                            type="submit"
                            className="min-h-[38px] rounded-lg bg-brand-600 px-3.5 text-xs font-semibold text-white hover:bg-brand-700"
                          >
                            {t(lang, 'saveYearBtn')}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleCreateYear}
              className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800"
            >
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                + {t(lang, 'createYearBtn')}
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  required
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  placeholder={t(lang, 'yearLabelInput')}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm sm:col-span-6 dark:border-slate-700 dark:bg-slate-950"
                />
                <select
                  value={newYearPeriodCount}
                  onChange={(e) => setNewYearPeriodCount(Number(e.target.value))}
                  aria-label={t(lang, 'periodCountLabel')}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium sm:col-span-3 dark:border-slate-700 dark:bg-slate-950"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {t(lang, 'trimestersWord')}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 whitespace-nowrap sm:col-span-3"
                >
                  <Plus className="h-4 w-4" />
                  {t(lang, 'addBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-20 start-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg rtl:translate-x-1/2 lg:bottom-6 dark:bg-brand-600">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
