import { ThemeId, ThemePreset } from '../types/app';

export const DEFAULT_THEME_ID: ThemeId = 'navy';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'navy',
    name: 'Navy Klasik',
    description: 'Biru dongker formal dengan aksen biru cerah',
    chrome: '#1E293B',
    accent: '#2563EB',
    canvasLight: '#F1F5F9',
    canvasDark: '#0F172A',
    surfaceDark: '#1E293B',
  },
  {
    id: 'ocean',
    name: 'Biru Samudra',
    description: 'Nuansa biru laut dalam yang segar dan jernih',
    chrome: '#0C4A6E',
    accent: '#0284C7',
    canvasLight: '#EFF6FF',
    canvasDark: '#081421',
    surfaceDark: '#0F2236',
  },
  {
    id: 'emerald',
    name: 'Zamrud Sekolah',
    description: 'Hijau zamrud sejuk khas lingkungan pendidikan',
    chrome: '#064E3B',
    accent: '#059669',
    canvasLight: '#ECFDF5',
    canvasDark: '#051711',
    surfaceDark: '#0B261C',
  },
  {
    id: 'teal',
    name: 'Teal Modern',
    description: 'Toska elegan dengan kontras bersih dan tenang',
    chrome: '#134E4A',
    accent: '#0D9488',
    canvasLight: '#F0FDFA',
    canvasDark: '#061717',
    surfaceDark: '#0E2626',
  },
  {
    id: 'indigo',
    name: 'Indigo Akademik',
    description: 'Biru nila akademis yang fokus dan berwibawa',
    chrome: '#1E1B4B',
    accent: '#4F46E5',
    canvasLight: '#EEF2FF',
    canvasDark: '#0B0A1E',
    surfaceDark: '#151436',
  },
  {
    id: 'violet',
    name: 'Violet Kreatif',
    description: 'Ungu tua modern dengan sorotan warna tegas',
    chrome: '#3B0764',
    accent: '#7C3AED',
    canvasLight: '#F5F3FF',
    canvasDark: '#120822',
    surfaceDark: '#1E1136',
  },
  {
    id: 'amber',
    name: 'Terakota Hangat',
    description: 'Kertas hangat dengan aksen amber keemasan',
    chrome: '#451A03',
    accent: '#B45309',
    canvasLight: '#FAF6EE',
    canvasDark: '#170E07',
    surfaceDark: '#26180D',
  },
  {
    id: 'rose',
    name: 'Marun Nusantara',
    description: 'Merah marun berkarakter dengan kontras tinggi',
    chrome: '#4C0519',
    accent: '#E11D48',
    canvasLight: '#FFF1F2',
    canvasDark: '#1A080E',
    surfaceDark: '#2B1019',
  },
  {
    id: 'forest',
    name: 'Hutan Pinus',
    description: 'Hijau daun alami yang nyaman untuk pemakaian lama',
    chrome: '#143322',
    accent: '#15803D',
    canvasLight: '#F2FBF4',
    canvasDark: '#07160D',
    surfaceDark: '#0F2618',
  },
  {
    id: 'graphite',
    name: 'Grafit Minimalis',
    description: 'Monokrom arang netral tanpa distraksi warna',
    chrome: '#18181B',
    accent: '#3F3F46',
    canvasLight: '#F4F4F5',
    canvasDark: '#101012',
    surfaceDark: '#1B1B1F',
  },
];

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return Boolean(value && THEME_PRESETS.some((t) => t.id === value));
}

export function getThemePreset(id: ThemeId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export function applyThemeToDocument(themeId: ThemeId, darkMode: boolean): void {
  document.documentElement.setAttribute('data-color-theme', themeId);
  document.documentElement.classList.toggle('dark', darkMode);
}
