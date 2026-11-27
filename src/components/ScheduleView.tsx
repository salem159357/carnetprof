import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Edit3,
  FileDown,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AcademicYear, AppLanguage, SchoolClass, ScheduleSlot } from '../types';
import { deleteScheduleSlot, upsertScheduleSlot } from '../db/sqlite';
import { exportSchedulePdf } from '../utils/pdfReports';
import { DAY_NAMES_BY_LANG, t } from '../i18n/translations';

interface ScheduleViewProps {
  activeYear: AcademicYear | undefined;
  classes: SchoolClass[];
  schedules: ScheduleSlot[];
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotifications: () => Promise<void>;
  onTriggerTestReminder: () => void;
  lang?: AppLanguage;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

// localized days computed via DAY_NAMES_BY_LANG inside component

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  activeYear,
  classes,
  schedules,
  notificationPermission,
  onRequestNotifications,
  onTriggerTestReminder,
  lang = 'fr',
  onRefresh,
  onToast,
}) => {
  const DAYS = [1, 2, 3, 4, 5, 6].map((id) => ({
    id,
    short: DAY_NAMES_BY_LANG[lang].short[id],
    full: DAY_NAMES_BY_LANG[lang].full[id],
  }));
  const yearClasses = useMemo(
    () => classes.filter((c) => c.yearId === activeYear?.id),
    [classes, activeYear]
  );

  const yearSlots = useMemo(
    () => schedules.filter((s) => s.yearId === activeYear?.id),
    [schedules, activeYear]
  );

  const todayJs = new Date().getDay();
  const [mobileDay, setMobileDay] = useState<number>(todayJs >= 1 && todayJs <= 6 ? todayJs : 1);
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [showModal, setShowModal] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ScheduleSlot | null>(null);
  const [form, setForm] = useState({
    classId: '',
    dayOfWeek: 1,
    startTime: '08:30',
    endTime: '10:00',
    room: '',
    reminderMinutes: 15,
    reminderEnabled: true,
    notes: '',
  });

  const filteredSlots = useMemo(() => {
    return yearSlots
      .filter((s) => filterClassId === 'all' || s.classId === filterClassId)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [yearSlots, filterClassId]);

  const openNewSlot = (day = mobileDay, hour?: number) => {
    setEditingSlot(null);
    const firstCls = yearClasses[0];
    const startH = hour !== undefined ? `${String(hour).padStart(2, '0')}:00` : '08:30';
    const endH =
      hour !== undefined ? `${String(Math.min(19, hour + 1)).padStart(2, '0')}:00` : '10:00';
    setForm({
      classId: firstCls?.id || '',
      dayOfWeek: day,
      startTime: startH,
      endTime: endH,
      room: firstCls?.room || '',
      reminderMinutes: 15,
      reminderEnabled: true,
      notes: '',
    });
    setShowModal(true);
  };

  const openEditSlot = (slot: ScheduleSlot) => {
    setEditingSlot(slot);
    setForm({
      classId: slot.classId,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      reminderMinutes: slot.reminderMinutes,
      reminderEnabled: slot.reminderEnabled,
      notes: slot.notes,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeYear || !form.classId) return;
    await upsertScheduleSlot({
      id: editingSlot?.id,
      yearId: activeYear.id,
      classId: form.classId,
      dayOfWeek: form.dayOfWeek,
      startTime: form.startTime,
      endTime: form.endTime,
      room: form.room,
      reminderMinutes: form.reminderMinutes,
      reminderEnabled: form.reminderEnabled,
      notes: form.notes,
    });
    setShowModal(false);
    onToast(editingSlot ? t(lang, 'updateBtn') : t(lang, 'saveBtn'));
    onRefresh();
  };

  const toggleReminder = async (slot: ScheduleSlot) => {
    await upsertScheduleSlot({
      ...slot,
      reminderEnabled: !slot.reminderEnabled,
    });
    onToast(
      slot.reminderEnabled
        ? t(lang, 'pdfNo')
        : `${t(lang, 'pdfReminderCol')} (-${slot.reminderMinutes} min)`
    );
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(lang, 'scheduleTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t(lang, 'scheduleSubtitle')} · {activeYear?.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openNewSlot()}
            disabled={yearClasses.length === 0}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {t(lang, 'addCourse')}
          </button>
          <button
            type="button"
            disabled={filteredSlots.length === 0}
            onClick={() => {
              exportSchedulePdf({
                yearLabel: activeYear?.label || '',
                slots: filteredSlots,
                classes,
                lang,
              });
              onToast('PDF');
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <FileDown className="h-4 w-4 text-brand-600" />
            {t(lang, 'pdfReport')}
          </button>
        </div>
      </div>

      {/* Automatic Reminders Control Card */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(lang, 'autoReminders')}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {notificationPermission === 'granted'
                ? t(lang, 'notificationsActive')
                : t(lang, 'visualAlertsActive')}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestNotifications}
              className="min-h-[40px] rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              {t(lang, 'allowNotifications')}
            </button>
          )}
          <button
            type="button"
            onClick={onTriggerTestReminder}
            className="min-h-[40px] rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t(lang, 'testReminder')}
          </button>
        </div>
      </div>

      {/* Class Filter + View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={filterClassId}
          onChange={(e) => setFilterClassId(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="all">
            {t(lang, 'allClassesOpt')} ({yearSlots.length})
          </option>
          {yearClasses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.subject}
            </option>
          ))}
        </select>

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              viewMode === 'grid'
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t(lang, 'viewGrid')}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              viewMode === 'list'
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t(lang, 'viewList')}
          </button>
        </div>
      </div>

      {viewMode === 'grid' ? (
        /* Hourly Timetable Grid (Jour / Séance 08h -> 18h par heure) */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200">
                  <th className="sticky start-0 z-10 w-20 border-e border-slate-200 bg-slate-50 px-3 py-3 text-center font-semibold dark:border-slate-800 dark:bg-slate-800">
                    {t(lang, 'hourCol')}
                  </th>
                  {DAYS.map((day) => (
                    <th
                      key={day.id}
                      className="min-w-[120px] border-e border-slate-200 px-3 py-3 text-center font-semibold last:border-e-0 dark:border-slate-800"
                    >
                      <span className="hidden sm:inline">{day.full}</span>
                      <span className="sm:hidden">{day.short}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {HOURS.map((hour) => {
                  const hourLabel = `${String(hour).padStart(2, '0')}:00`;
                  return (
                    <tr key={hour} className="align-top">
                      <td className="sticky start-0 z-10 border-e border-slate-200 bg-slate-50/95 px-2 py-3 text-center font-mono text-xs font-semibold tabular-nums text-slate-600 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-300">
                        {hourLabel}
                      </td>
                      {DAYS.map((day) => {
                        const startingHere = filteredSlots.filter((s) => {
                          if (s.dayOfWeek !== day.id) return false;
                          const startH = Math.floor(parseTimeToMinutes(s.startTime) / 60);
                          return startH === hour;
                        });
                        const continuingHere = filteredSlots.filter((s) => {
                          if (s.dayOfWeek !== day.id) return false;
                          const startMin = parseTimeToMinutes(s.startTime);
                          const endMin = parseTimeToMinutes(s.endTime);
                          const startH = Math.floor(startMin / 60);
                          return startH < hour && endMin > hour * 60;
                        });

                        return (
                          <td
                            key={day.id}
                            className="group relative min-h-[60px] border-r border-slate-100 p-1.5 last:border-r-0 hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30"
                          >
                            {startingHere.map((slot) => {
                              const cls = classes.find((c) => c.id === slot.classId);
                              return (
                                <div
                                  key={slot.id}
                                  className="mb-1 rounded-xl border border-slate-200 bg-brand-50/60 p-2 dark:border-slate-700 dark:bg-brand-950/35"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-mono text-[11px] font-semibold tabular-nums text-brand-700 dark:text-brand-300">
                                      {slot.startTime}–{slot.endTime}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleReminder(slot)}
                                      title={
                                        slot.reminderEnabled
                                          ? `Rappel -${slot.reminderMinutes} min`
                                          : 'Rappel désactivé'
                                      }
                                      className="text-slate-400 hover:text-brand-600"
                                    >
                                      {slot.reminderEnabled ? (
                                        <Bell className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                                      ) : (
                                        <BellOff className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-1.5">
                                    <span
                                      className="h-2 w-2 shrink-0 rounded-full"
                                      style={{ backgroundColor: cls?.color || '#2563EB' }}
                                    />
                                    <span className="truncate font-semibold text-slate-900 dark:text-white">
                                      {cls?.name || 'Classe'}
                                    </span>
                                  </div>
                                  <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {slot.room || cls?.room || 'Salle'}
                                  </div>
                                  <div className="mt-1 flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEditSlot(slot)}
                                      className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900 dark:hover:bg-slate-800"
                                      title="Modifier"
                                    >
                                      <Edit3 className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await deleteScheduleSlot(slot.id);
                                        onToast('Créneau supprimé');
                                        onRefresh();
                                      }}
                                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                                      title="Supprimer"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}

                            {continuingHere.map((slot) => {
                              const cls = classes.find((c) => c.id === slot.classId);
                              return (
                                <button
                                  key={`cont_${slot.id}`}
                                  type="button"
                                  onClick={() => openEditSlot(slot)}
                                  className="mb-1 flex w-full items-center gap-1.5 rounded-lg border border-dashed border-brand-200 bg-brand-50/30 px-2 py-1 text-left text-[11px] text-brand-700 hover:bg-brand-50 dark:border-brand-900/60 dark:bg-brand-950/20 dark:text-brand-300"
                                >
                                  <span
                                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: cls?.color || '#2563EB' }}
                                  />
                                  <span className="truncate">Suite · {cls?.name}</span>
                                </button>
                              );
                            })}

                            {startingHere.length === 0 && continuingHere.length === 0 && (
                              <button
                                type="button"
                                disabled={yearClasses.length === 0}
                                onClick={() => openNewSlot(day.id, hour)}
                                className="flex h-11 w-full items-center justify-center rounded-lg text-slate-300 opacity-60 transition-opacity hover:bg-slate-100 hover:text-brand-600 hover:opacity-100 disabled:pointer-events-none dark:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-brand-400"
                                title={`Ajouter cours ${day.full} à ${hourLabel}`}
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Day Scroller */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden">
            {DAYS.map((d) => {
              const count = filteredSlots.filter((s) => s.dayOfWeek === d.id).length;
              const active = mobileDay === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setMobileDay(d.id)}
                  className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-brand-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {d.short} ({count})
                </button>
              );
            })}
          </div>

          {/* Mobile Day Slots */}
          <div className="space-y-3 lg:hidden">
            {filteredSlots.filter((s) => s.dayOfWeek === mobileDay).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                {t(lang, 'noCourseToday')}
              </div>
            ) : (
              filteredSlots
                .filter((s) => s.dayOfWeek === mobileDay)
                .map((slot) => {
                  const cls = classes.find((c) => c.id === slot.classId);
                  return (
                    <div
                      key={slot.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono text-xs font-semibold tabular-nums text-brand-600 dark:text-brand-400">
                            {slot.startTime} — {slot.endTime}
                          </div>
                          <div className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                            {cls?.name || 'Classe'}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {cls?.subject} · {slot.room || cls?.room || 'Salle'}
                          </div>
                          {slot.notes && (
                            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                              {slot.notes}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleReminder(slot)}
                            className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                              slot.reminderEnabled
                                ? 'border-brand-200 bg-brand-50 text-brand-600 dark:border-brand-900 dark:bg-brand-950/60 dark:text-brand-400'
                                : 'border-slate-200 text-slate-400 dark:border-slate-700'
                            }`}
                            title="Activer/désactiver rappel"
                          >
                            {slot.reminderEnabled ? (
                              <Bell className="h-4 w-4" />
                            ) : (
                              <BellOff className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditSlot(slot)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
            )}
          </div>

          {/* Desktop Column View */}
          <div className="hidden gap-3 lg:grid lg:grid-cols-6">
            {DAYS.map((day) => {
              const daySlots = filteredSlots.filter((s) => s.dayOfWeek === day.id);
              return (
                <div
                  key={day.id}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-3 dark:border-slate-800">
                    <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {day.full}
                    </span>
                    <button
                      type="button"
                      onClick={() => openNewSlot(day.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title={`Ajouter le ${day.full}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-2.5 p-2.5">
                    {daySlots.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">{t(lang, 'freeSlot')}</p>
                    ) : (
                      daySlots.map((slot) => {
                        const cls = classes.find((c) => c.id === slot.classId);
                        return (
                          <div
                            key={slot.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-brand-600 dark:text-brand-400">
                                {slot.startTime} - {slot.endTime}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleReminder(slot)}
                                className="text-slate-400 hover:text-brand-600"
                                title={
                                  slot.reminderEnabled
                                    ? `Rappel -${slot.reminderMinutes} min`
                                    : 'Rappel désactivé'
                                }
                              >
                                {slot.reminderEnabled ? (
                                  <Bell className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                                ) : (
                                  <BellOff className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>

                            <div className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-white">
                              {cls?.name || 'Classe'}
                            </div>
                            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {slot.room || cls?.room || 'Salle'}
                            </div>
                            {slot.notes && (
                              <div className="mt-1 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                                {slot.notes}
                              </div>
                            )}

                            <div className="mt-2 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditSlot(slot)}
                                className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteScheduleSlot(slot.id);
                                  onToast('Créneau supprimé');
                                  onRefresh();
                                }}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal: Add/Edit Schedule Slot */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingSlot ? t(lang, 'editCourse') : t(lang, 'planCourse')}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'pdfClass')} *
                </label>
                <select
                  required
                  value={form.classId}
                  onChange={(e) => setForm({ ...form, classId: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {yearClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.subject})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'dayLabel')}
                  </label>
                  <select
                    value={form.dayOfWeek}
                    onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {DAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'startLabel')}
                  </label>
                  <input
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'endLabel')}
                  </label>
                  <input
                    type="time"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'roomLabel')}
                  </label>
                  <input
                    type="text"
                    value={form.room}
                    onChange={(e) => setForm({ ...form, room: e.target.value })}
                    placeholder="B204"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'reminderBeforeLabel')}
                  </label>
                  <select
                    value={form.reminderMinutes}
                    onChange={(e) =>
                      setForm({ ...form, reminderMinutes: Number(e.target.value) })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value={5}>5 min</option>
                    <option value={10}>10 min</option>
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.reminderEnabled}
                  onChange={(e) => setForm({ ...form, reminderEnabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{t(lang, 'enableReminderCheck')}</span>
              </label>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'sessionNoteLabel')}
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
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
