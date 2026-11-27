import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Edit3,
  FileDown,
  FileText,
  Filter,
  FolderPlus,
  Paperclip,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AcademicYear,
  AdminDocCategory,
  AdminDocument,
  AppLanguage,
} from '../types';
import { deleteAdminDocument, upsertAdminDocument } from '../db/sqlite';
import { exportAdminDocumentsPdf } from '../utils/pdfReports';
import { getLocalizedDocCategory, t } from '../i18n/translations';

interface DocumentsArchiveViewProps {
  activeYear: AcademicYear | undefined;
  years: AcademicYear[];
  documents: AdminDocument[];
  schoolName: string;
  lang?: AppLanguage;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

const DOC_CATEGORIES: AdminDocCategory[] = [
  'circular',
  'report',
  'attestation',
  'schedule',
  'pedagogical',
  'meeting',
  'other',
];

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB local SQLite safety limit

export const DocumentsArchiveView: React.FC<DocumentsArchiveViewProps> = ({
  activeYear,
  years,
  documents,
  schoolName,
  lang = 'fr',
  onRefresh,
  onToast,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AdminDocCategory>('all');
  const [yearFilter, setYearFilter] = useState<string>(activeYear?.id || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'title'>('date_desc');

  const [showModal, setShowModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<AdminDocument | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [fileError, setFileError] = useState('');

  const [form, setForm] = useState({
    yearId: activeYear?.id || years[0]?.id || '',
    schoolName,
    title: '',
    category: 'circular' as AdminDocCategory,
    docDate: new Date().toISOString().slice(0, 10),
    referenceCode: '',
    description: '',
    fileName: '',
    mimeType: '',
    fileDataBase64: '',
  });

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = documents
      .filter((d) => categoryFilter === 'all' || d.category === categoryFilter)
      .filter((d) => yearFilter === 'all' || d.yearId === yearFilter)
      .filter((d) => {
        if (!q) return true;
        return `${d.title} ${d.referenceCode} ${d.schoolName} ${d.description} ${d.fileName}`
          .toLowerCase()
          .includes(q);
      });

    list.sort((a, b) => {
      if (sortBy === 'date_desc') return b.docDate.localeCompare(a.docDate);
      if (sortBy === 'date_asc') return a.docDate.localeCompare(b.docDate);
      return a.title.localeCompare(b.title);
    });
    return list;
  }, [documents, categoryFilter, yearFilter, searchQuery, sortBy]);

  // Organized chronologically by month (YYYY-MM) when sorted by date
  const groupedSections = useMemo(() => {
    if (sortBy === 'title') {
      return [{ key: 'all', label: '', items: filteredDocs }];
    }
    const groups = new Map<string, AdminDocument[]>();
    for (const d of filteredDocs) {
      const monthKey = (d.docDate || '').slice(0, 7) || '0000-00';
      const arr = groups.get(monthKey) || [];
      arr.push(d);
      groups.set(monthKey, arr);
    }
    const locale = lang === 'ar' ? 'ar-MA' : lang === 'en' ? 'en-US' : 'fr-FR';
    return Array.from(groups.entries()).map(([key, items]) => {
      let label = key;
      if (/^\d{4}-\d{2}$/.test(key)) {
        const [y, m] = key.split('-').map(Number);
        const dt = new Date(y, m - 1, 1);
        label = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(dt);
      }
      return { key, label, items };
    });
  }, [filteredDocs, sortBy, lang]);

  const openNewDoc = () => {
    setEditingDoc(null);
    setFileError('');
    setForm({
      yearId: activeYear?.id || years[0]?.id || '',
      schoolName,
      title: '',
      category: 'circular',
      docDate: new Date().toISOString().slice(0, 10),
      referenceCode: '',
      description: '',
      fileName: '',
      mimeType: '',
      fileDataBase64: '',
    });
    setShowModal(true);
  };

  const openEditDoc = (doc: AdminDocument) => {
    setEditingDoc(doc);
    setFileError('');
    setForm({
      yearId: doc.yearId,
      schoolName: doc.schoolName || schoolName,
      title: doc.title,
      category: doc.category,
      docDate: doc.docDate,
      referenceCode: doc.referenceCode,
      description: doc.description,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileDataBase64: doc.fileDataBase64,
    });
    setShowModal(true);
  };

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setFileError('');
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFileError(
        lang === 'ar'
          ? 'حجم الملف يتجاوز 5 ميغابايت.'
          : lang === 'en'
            ? 'File size exceeds 5 MB limit.'
            : 'Le fichier dépasse la limite locale de 5 Mo.'
      );
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setForm((prev) => ({
        ...prev,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileDataBase64: base64,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadAttachment = (doc: AdminDocument) => {
    if (!doc.fileDataBase64) return;
    try {
      const byteString = atob(doc.fileDataBase64);
      const bytes = new Uint8Array(byteString.length);
      for (let i = 0; i < byteString.length; i++) {
        bytes[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: doc.mimeType || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || `${doc.title}.bin`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      onToast('Download error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.docDate) return;
    await upsertAdminDocument({
      id: editingDoc?.id,
      yearId: form.yearId || activeYear?.id || '',
      schoolName: form.schoolName,
      title: form.title,
      category: form.category,
      docDate: form.docDate,
      referenceCode: form.referenceCode,
      description: form.description,
      fileName: form.fileName,
      mimeType: form.mimeType,
      fileDataBase64: form.fileDataBase64,
    });
    setShowModal(false);
    onToast(editingDoc ? t(lang, 'updateBtn') : t(lang, 'saveBtn'));
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    await deleteAdminDocument(id);
    setConfirmDeleteId(null);
    onToast(t(lang, 'deleteBtn'));
    onRefresh();
  };

  const locale = lang === 'ar' ? 'ar-MA' : lang === 'en' ? 'en-US' : 'fr-FR';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(lang, 'docsTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t(lang, 'docsSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewDoc}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" />
            {t(lang, 'addDocumentBtn')}
          </button>
          <button
            type="button"
            disabled={filteredDocs.length === 0}
            onClick={() => {
              exportAdminDocumentsPdf({
                schoolName,
                documents: filteredDocs,
                lang,
              });
              onToast('PDF');
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileDown className="h-4 w-4 text-brand-600" />
            {t(lang, 'exportArchivePdfBtn')}
          </button>
        </div>
      </div>

      {/* Category Summary Row */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
            categoryFilter === 'all'
              ? 'bg-brand-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          {t(lang, 'allCategoriesOpt')} ({documents.length})
        </button>
        {DOC_CATEGORIES.map((cat) => {
          const count = documents.filter((d) => d.category === cat).length;
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-brand-600 text-white font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {getLocalizedDocCategory(lang, cat)} ({count})
            </button>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:flex-wrap sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[210px]">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(lang, 'searchDocsPlaceholder')}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 ps-9 pe-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 dark:border-slate-700">
          <Filter className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="min-h-[42px] bg-transparent text-xs font-medium focus:outline-none"
          >
            <option value="all">{t(lang, 'allYearsOpt')}</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.label}
              </option>
            ))}
          </select>
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'date_desc' | 'date_asc' | 'title')}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="date_desc">{t(lang, 'sortNewest')}</option>
          <option value="date_asc">{t(lang, 'sortOldest')}</option>
          <option value="title">{t(lang, 'sortNameAsc')}</option>
        </select>
      </div>

      {/* Organized Archive List */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          {t(lang, 'noDocsArchived')}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((section) => (
            <section key={section.key} className="space-y-2.5">
              {section.label && (
                <div className="flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                  <span>{section.label}</span>
                  <span className="font-mono text-[11px] font-normal">({section.items.length})</span>
                </div>
              )}

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {section.items.map((doc) => {
                  const yr = years.find((y) => y.id === doc.yearId);
                  const isConfirming = confirmDeleteId === doc.id;
                  return (
                    <div key={doc.id} className="p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                            <FileText className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                              {doc.title}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                                {doc.docDate
                                  ? new Date(doc.docDate + 'T00:00:00').toLocaleDateString(locale)
                                  : '—'}
                              </span>
                              <span>·</span>
                              <span className="font-medium text-brand-700 dark:text-brand-400">
                                {getLocalizedDocCategory(lang, doc.category)}
                              </span>
                              {doc.referenceCode && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono">{doc.referenceCode}</span>
                                </>
                              )}
                              {yr && (
                                <>
                                  <span>·</span>
                                  <span className="tabular-nums">{yr.label}</span>
                                </>
                              )}
                              {doc.schoolName && (
                                <>
                                  <span>·</span>
                                  <span>{doc.schoolName}</span>
                                </>
                              )}
                            </div>
                            {doc.description && (
                              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                {doc.description}
                              </p>
                            )}
                            {doc.fileName && (
                              <button
                                type="button"
                                onClick={() => handleDownloadAttachment(doc)}
                                className="mt-2 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-800 dark:text-brand-300"
                              >
                                <Paperclip className="h-3.5 w-3.5" />
                                <span className="truncate max-w-[220px]">{doc.fileName}</span>
                                <Download className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                          <button
                            type="button"
                            onClick={() => openEditDoc(doc)}
                            title={t(lang, 'editBtn')}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(isConfirming ? null : doc.id)}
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
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                            >
                              {t(lang, 'cancelBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(doc.id)}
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
            </section>
          ))}
        </div>
      )}

      {/* Modal: Create / Edit Document */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingDoc ? t(lang, 'editDocumentTitle') : t(lang, 'addDocumentBtn')}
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
                  {t(lang, 'docTitleField')}
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'docCategoryField')}
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as AdminDocCategory })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {DOC_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {getLocalizedDocCategory(lang, cat)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'docDateField')}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.docDate}
                    onChange={(e) => setForm({ ...form, docDate: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'docRefField')}
                  </label>
                  <input
                    type="text"
                    value={form.referenceCode}
                    onChange={(e) => setForm({ ...form, referenceCode: e.target.value })}
                    placeholder="CIR-2026-01"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'pdfYear')}
                  </label>
                  <select
                    value={form.yearId}
                    onChange={(e) => setForm({ ...form, yearId: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'docSchoolField')}
                  </label>
                  <input
                    type="text"
                    value={form.schoolName}
                    onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'docDescField')}
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'docAttachmentField')}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Upload className="h-4 w-4" />
                    <span>{form.fileName || t(lang, 'docAttachmentField')}</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt"
                      onChange={handleFileAttach}
                      className="hidden"
                    />
                  </label>
                  {form.fileName && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          fileName: '',
                          mimeType: '',
                          fileDataBase64: '',
                        }))
                      }
                      className="min-h-[42px] rounded-xl px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      {t(lang, 'deleteBtn')}
                    </button>
                  )}
                </div>
                {fileError && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fileError}</p>
                )}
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
