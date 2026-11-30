// 8 Curated Liquid Glass themes for Virastar 2.0
// Preserves Virastar's Persian Carmine & Housekeeper's Obsidian-Maroon identities.

export interface ThemePalette {
  paper: string
  surface: string
  brand: string
  ink: string
  accent: string
}

export interface AppTheme {
  id: string
  label: string
  taste: string
  blurb: string
  palette: ThemePalette
  interactiveFeature: string
  soundProfile: 'pen' | 'starlight' | 'crystal' | 'velvet' | 'gilded' | 'cyber' | 'minimal' | 'typewriter'
  isDark?: boolean
}

export const THEMES: AppTheme[] = [
  {
    id: 'virastar',
    label: 'شیشهٔ عقیق و کاغذ',
    taste: 'روشن · عقیق فارسی و مرمر گرم',
    blurb: 'برگه‌های شیشه‌ای شناور با رنگ گرم کاغذ و جوهر عقیق؛ خوانا و آرام برای نوشتن طولانی.',
    palette: {
      paper: '#efe7df',
      surface: '#fffbf7',
      brand: '#9e2a3b',
      ink: '#1e181a',
      accent: '#2c4a6e',
    },
    interactiveFeature: 'شفافیت ملایم شیشه‌ای با صدای آرام قلم',
    soundProfile: 'pen',
  },
  {
    id: 'shabnevis',
    label: 'شیشهٔ عنابی شبانه',
    taste: 'تیره · عنابی مخملی و آبسیدین',
    blurb: 'پوستهٔ شبانهٔ امضادار با شیشهٔ عنابی تیره، کنتراست نرم و درخشش لبه‌ها بدون خستگی چشم.',
    palette: {
      paper: '#120d10',
      surface: '#22161c',
      brand: '#d94c64',
      ink: '#f7eef0',
      accent: '#e8a4b2',
    },
    interactiveFeature: 'شیشهٔ عنابی شبانه هماهنگ با طراحی جدید Housekeeper',
    soundProfile: 'starlight',
    isDark: true,
  },
  {
    id: 'firouzeh',
    label: 'فیروزهٔ نیشابور',
    taste: 'روشن · فیروزه‌ای و یشمی',
    blurb: 'شفافیت خنک با ته‌رنگ فیروزه‌ای و جوهر سبز-آبی؛ مناسب پژوهش و نوشته‌های علمی.',
    palette: {
      paper: '#e9f2f1',
      surface: '#fafffe',
      brand: '#0d766e',
      ink: '#162b29',
      accent: '#1d4ed8',
    },
    interactiveFeature: 'طنین زلال و تمیز روی سطح روشن',
    soundProfile: 'crystal',
  },
  {
    id: 'golestan',
    label: 'گلستان و رز',
    taste: 'روشن · گلاب و عنابی لطیف',
    blurb: 'برگه‌های شیشه‌ای با ته‌مایهٔ گل سرخ و جوهر عنابی نرم برای نثر ادبی و یادداشت‌های شخصی.',
    palette: {
      paper: '#f4ebe8',
      surface: '#fffaf8',
      brand: '#b0425c',
      ink: '#2c1d20',
      accent: '#553b63',
    },
    interactiveFeature: 'لمس نرم و مخملی کلیدها',
    soundProfile: 'velvet',
  },
  {
    id: 'termeh',
    label: 'زعفران و عنبر',
    taste: 'روشن · کهربایی و کتان',
    blurb: 'نور گرم طلایی با رنگ زعفرانی و جوهر قهوه‌ای عمیق؛ الهام‌گرفته از نسخه‌های خطی.',
    palette: {
      paper: '#f3ede0',
      surface: '#fffdf7',
      brand: '#b45309',
      ink: '#2a2115',
      accent: '#274c44',
    },
    interactiveFeature: 'صدای آرام قلم‌نی بر کاغذ گرم',
    soundProfile: 'gilded',
  },
  {
    id: 'cyber-tehran',
    label: 'لاجوردی شب',
    taste: 'تیره · لاجوردی و زمرد',
    blurb: 'پوستهٔ شبانهٔ آبی-دودی با نشانگرهای روشن آسمانی و خوانایی بالا در نور کم.',
    palette: {
      paper: '#0e131c',
      surface: '#141b28',
      brand: '#38bdf8',
      ink: '#eef4fb',
      accent: '#34d399',
    },
    interactiveFeature: 'شفافیت لاجوردی با کلیک‌های دقیق',
    soundProfile: 'cyber',
    isDark: true,
  },
  {
    id: 'minimal-barfi',
    label: 'برفی مینیمال',
    taste: 'روشن · سپید خالص و عقیق',
    blurb: 'سادگی کامل با بیشترین تمرکز روی متن و کمترین رنگ اضافی.',
    palette: {
      paper: '#f1f2f4',
      surface: '#ffffff',
      brand: '#9e2a3b',
      ink: '#191a1d',
      accent: '#2d4a6e',
    },
    interactiveFeature: 'تمرکز بی‌حاشیه و سبک',
    soundProfile: 'minimal',
  },
  {
    id: 'cafe-naderi',
    label: 'کافه نادری',
    taste: 'روشن · کاهی و قهوه',
    blurb: 'گرمای کاغذ کاهی و جوهر قهوه با برگه‌های شیشه‌ای مات و حس کلاسیک.',
    palette: {
      paper: '#e8dcc8',
      surface: '#faf3e6',
      brand: '#8c3325',
      ink: '#2c1e13',
      accent: '#2e4a40',
    },
    interactiveFeature: 'ریتم ملایم ماشین‌تحریر کلاسیک',
    soundProfile: 'typewriter',
  },
]

export const THEME_STORAGE_KEY = 'virastar-theme'
export const AUDIO_FEEDBACK_KEY = 'virastar-audio-feedback'
