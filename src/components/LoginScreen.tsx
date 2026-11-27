import React, { useState } from 'react';
import { BookOpenCheck, Lock, LogIn, Mail, School, User, UserPlus } from 'lucide-react';
import type { AppLanguage, TeacherAccount } from '../types';
import { authenticateTeacher, registerTeacher } from '../db/sqlite';
import { t } from '../i18n/translations';

interface LoginScreenProps {
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
  onAuthenticated: (teacher: TeacherAccount) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  lang,
  onChangeLang,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('prof@carnetpro.local');
  const [password, setPassword] = useState('123456');
  const [fullName, setFullName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const teacher = await authenticateTeacher(email, password);
        if (!teacher) {
          setError(t(lang, 'invalidCreds'));
          return;
        }
        onAuthenticated(teacher);
      } else {
        if (!fullName.trim() || !email.trim() || password.length < 4) {
          setError(t(lang, 'invalidCreds'));
          return;
        }
        const teacher = await registerTeacher({
          email,
          fullName,
          password,
          schoolName,
        });
        onAuthenticated(teacher);
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        setError(t(lang, 'emailExists'));
      } else {
        setError(t(lang, 'invalidCreds'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setBusy(true);
    try {
      const teacher = await authenticateTeacher('prof@carnetpro.local', '123456');
      if (teacher) {
        onAuthenticated(teacher);
      } else {
        setError(t(lang, 'invalidCreds'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto w-full max-w-md">
        {/* Top bar: Brand + Language switcher */}
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              CarnetPro
            </span>
          </div>

          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['fr', 'ar', 'en'] as AppLanguage[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLang(code)}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold uppercase whitespace-nowrap transition-colors ${
                  lang === code
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {code === 'ar' ? 'العربية' : code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {mode === 'login' ? t(lang, 'loginTitle') : t(lang, 'registerTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t(lang, 'loginSubtitle')}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'fullNameLabel')} *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Prof. Karim Mansour"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white ps-9 pe-3 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'schoolInitialLabel')}
                  </label>
                  <div className="relative">
                    <School className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="Lycée Jean Moulin"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white ps-9 pe-3 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'emailLabel')} *
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white ps-9 pe-3 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'passwordLabel')} *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white ps-9 pe-3 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {mode === 'login' ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              <span>{mode === 'login' ? t(lang, 'signInBtn') : t(lang, 'registerBtn')}</span>
            </button>
          </form>

          {mode === 'login' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDemoLogin}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t(lang, 'demoLoginBtn')} · prof@carnetpro.local / 123456
            </button>
          )}

          <div className="mt-4 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setError('');
                if (mode === 'login') {
                  setMode('register');
                  setEmail('');
                  setPassword('');
                } else {
                  setMode('login');
                  setEmail('prof@carnetpro.local');
                  setPassword('123456');
                }
              }}
              className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
            >
              {mode === 'login' ? t(lang, 'switchToRegister') : t(lang, 'switchToLogin')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
