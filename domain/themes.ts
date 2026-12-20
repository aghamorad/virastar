// Virastar's signature Neyshabur Turquoise & Obsidian Ink themes.
// Keeps Housekeeper's calm two-mode discipline (Light / Dark) instead of an
// 8-theme dropdown clutter.

export interface ThemePalette {
  paper: string
  surface: string
  brand: string
  ink: string
  accent: string
}

export interface AppTheme {
  id: 'light' | 'dark'
  label: string
  taste: string
  blurb: string
  palette: ThemePalette
  soundProfile: 'pen' | 'starlight' | 'crystal' | 'velvet' | 'gilded' | 'cyber' | 'minimal' | 'typewriter'
  isDark?: boolean
}

export const THEMES: AppTheme[] = [
  {
    id: 'light',
    label: 'فیروزه و مرمر',
    taste: 'روشن · فیروزهٔ نیشابور',
    blurb: 'برگه‌های شیشه‌ای روشن با جوهر فیروزه‌ای نیشابور؛ آرام و خوانا برای نوشتن روزانه.',
    palette: {
      paper: '#edf2f1',
      surface: '#fcfeff',
      brand: '#0b7a75',
      ink: '#142120',
      accent: '#274c5b',
    },
    soundProfile: 'crystal',
  },
  {
    id: 'dark',
    label: 'آبسیدین و فیروزه',
    taste: 'تیره · آبسیدین دودی',
    blurb: 'شیشهٔ دودی شبانه با درخشش فیروزه‌ای ملایم؛ کنتراست نرم بدون خستگی چشم.',
    palette: {
      paper: '#0b1112',
      surface: '#111a1c',
      brand: '#2dd4bf',
      ink: '#edf5f4',
      accent: '#99f6e4',
    },
    soundProfile: 'starlight',
    isDark: true,
  },
]

export function normalizeThemeId(raw: string | null | undefined): 'light' | 'dark' {
  if (raw === 'dark' || raw === 'shabnevis' || raw === 'cyber-tehran') return 'dark'
  return 'light'
}

export const THEME_STORAGE_KEY = 'virastar-theme'
export const AUDIO_FEEDBACK_KEY = 'virastar-audio-feedback'
export const SIDEBAR_COLLAPSED_KEY = 'virastar-sidebar-collapsed'
