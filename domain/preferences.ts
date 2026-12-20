// User writing preferences: length, edit intensity, personal glossary
// ("never alter these spellings/names"), and preferred local Persian model.

export type EditLength = 'shorter' | 'normal' | 'longer'
export type EditIntensity = 'light' | 'balanced' | 'full'

export interface WritingPreferences {
  length: EditLength
  intensity: EditIntensity
  glossary: string[]
  preferredLocalModelId: string
}

export const DEFAULT_LOCAL_MODEL_ID = 'ibnsina-3b'

export const DEFAULT_WRITING_PREFS: WritingPreferences = {
  length: 'normal',
  intensity: 'balanced',
  glossary: [],
  preferredLocalModelId: DEFAULT_LOCAL_MODEL_ID,
}

export const PREFS_STORAGE_KEY = 'virastar-writing-prefs-v1'

export function readWritingPreferences(): WritingPreferences {
  if (typeof localStorage === 'undefined') return DEFAULT_WRITING_PREFS
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return DEFAULT_WRITING_PREFS
    const parsed = JSON.parse(raw) as Partial<WritingPreferences>
    return {
      length:
        parsed.length === 'shorter' || parsed.length === 'longer' ? parsed.length : 'normal',
      intensity:
        parsed.intensity === 'light' || parsed.intensity === 'full'
          ? parsed.intensity
          : 'balanced',
      glossary: Array.isArray(parsed.glossary)
        ? parsed.glossary.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [],
      preferredLocalModelId:
        typeof parsed.preferredLocalModelId === 'string' && parsed.preferredLocalModelId
          ? parsed.preferredLocalModelId
          : DEFAULT_LOCAL_MODEL_ID,
    }
  } catch {
    return DEFAULT_WRITING_PREFS
  }
}

export function saveWritingPreferences(prefs: WritingPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs))
    window.dispatchEvent(new Event('virastar-prefs-change'))
  } catch {
    /* ignore storage errors */
  }
}

/**
 * Builds crisp Persian instructions for length, edit intensity, and pinned
 * glossary terms. Returns an empty string when defaults are active.
 */
export function buildConstraintSuffix(prefs: WritingPreferences): string {
  const parts: string[] = []
  if (prefs.length === 'shorter') {
    parts.push('متن را کوتاه‌تر، فشرده‌تر و بدون حاشیه بنویس.')
  } else if (prefs.length === 'longer') {
    parts.push('متن را کمی مفصل‌تر و با توضیح روان‌تر بازنویسی کن، بدون افزودن واقعیت جعلی.')
  }

  if (prefs.intensity === 'light') {
    parts.push('تغییرات را به حداقل برسان و فقط غلط‌های روشن، نیم‌فاصله و نشانه‌گذاری را اصلاح کن.')
  } else if (prefs.intensity === 'full') {
    parts.push('ساختار جمله‌ها را در صورت نیاز کاملاً بازسازی کن تا نثر نهایی روان و حرفه‌ای شود.')
  }

  if (prefs.glossary.length > 0) {
    parts.push(`این واژه‌ها و نام‌ها را دقیقاً با همین املا حفظ کن و تغییر نده: ${prefs.glossary.join('، ')}.`)
  }
  return parts.join('\n')
}
