import type { ThemeColorId } from '../types';

export interface ThemePalette {
  id: ThemeColorId;
  labelFr: string;
  labelAr: string;
  labelEn: string;
  swatch: string;
  vars: Record<string, string>;
}

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'blue',
    labelFr: 'Bleu Cobalt',
    labelAr: 'أزرق كوبالت',
    labelEn: 'Cobalt Blue',
    swatch: '#2563eb',
    vars: {
      '--brand-50': '#eff6ff',
      '--brand-100': '#dbeafe',
      '--brand-200': '#bfdbfe',
      '--brand-400': '#60a5fa',
      '--brand-500': '#3b82f6',
      '--brand-600': '#2563eb',
      '--brand-700': '#1d4ed8',
      '--brand-800': '#1e40af',
      '--brand-900': '#1e3a8a',
      '--brand-950': '#172554',
    },
  },
  {
    id: 'emerald',
    labelFr: 'Émeraude',
    labelAr: 'زمردي',
    labelEn: 'Emerald',
    swatch: '#059669',
    vars: {
      '--brand-50': '#ecfdf5',
      '--brand-100': '#d1fae5',
      '--brand-200': '#a7f3d0',
      '--brand-400': '#34d399',
      '--brand-500': '#10b981',
      '--brand-600': '#059669',
      '--brand-700': '#047857',
      '--brand-800': '#065f46',
      '--brand-900': '#064e3b',
      '--brand-950': '#022c22',
    },
  },
  {
    id: 'indigo',
    labelFr: 'Indigo',
    labelAr: 'نيلي',
    labelEn: 'Indigo',
    swatch: '#4f46e5',
    vars: {
      '--brand-50': '#eef2ff',
      '--brand-100': '#e0e7ff',
      '--brand-200': '#c7d2fe',
      '--brand-400': '#818cf8',
      '--brand-500': '#6366f1',
      '--brand-600': '#4f46e5',
      '--brand-700': '#4338ca',
      '--brand-800': '#3730a3',
      '--brand-900': '#312e81',
      '--brand-950': '#1e1b4b',
    },
  },
  {
    id: 'amber',
    labelFr: 'Ambre',
    labelAr: 'كهرماني',
    labelEn: 'Amber',
    swatch: '#d97706',
    vars: {
      '--brand-50': '#fffbeb',
      '--brand-100': '#fef3c7',
      '--brand-200': '#fde68a',
      '--brand-400': '#fbbf24',
      '--brand-500': '#f59e0b',
      '--brand-600': '#d97706',
      '--brand-700': '#b45309',
      '--brand-800': '#92400e',
      '--brand-900': '#78350f',
      '--brand-950': '#451a03',
    },
  },
  {
    id: 'rose',
    labelFr: 'Rubis',
    labelAr: 'ياقوتي',
    labelEn: 'Ruby Rose',
    swatch: '#e11d48',
    vars: {
      '--brand-50': '#fff1f2',
      '--brand-100': '#ffe4e6',
      '--brand-200': '#fecdd3',
      '--brand-400': '#fb7185',
      '--brand-500': '#f43f5e',
      '--brand-600': '#e11d48',
      '--brand-700': '#be123c',
      '--brand-800': '#9f1239',
      '--brand-900': '#881337',
      '--brand-950': '#4c0519',
    },
  },
  {
    id: 'slate',
    labelFr: 'Ardoise',
    labelAr: 'رمادي داكن',
    labelEn: 'Slate',
    swatch: '#334155',
    vars: {
      '--brand-50': '#f8fafc',
      '--brand-100': '#f1f5f9',
      '--brand-200': '#e2e8f0',
      '--brand-400': '#94a3b8',
      '--brand-500': '#64748b',
      '--brand-600': '#334155',
      '--brand-700': '#1e293b',
      '--brand-800': '#0f172a',
      '--brand-900': '#0f172a',
      '--brand-950': '#020617',
    },
  },
];

export function applyThemeColor(id: string): void {
  const palette = THEME_PALETTES.find((p) => p.id === id) || THEME_PALETTES[0];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(palette.vars)) {
    root.style.setProperty(k, v);
  }
}

export function getThemePrimaryHex(id: string): string {
  return (THEME_PALETTES.find((p) => p.id === id) || THEME_PALETTES[0]).swatch;
}
