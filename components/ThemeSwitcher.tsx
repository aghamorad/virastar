'use client'

import { useEffect, useState } from 'react'
import { THEME_STORAGE_KEY, normalizeThemeId } from '@/domain/themes'

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const saved = normalizeThemeId(localStorage.getItem(THEME_STORAGE_KEY))
    setTheme(saved)
    document.documentElement.setAttribute('data-theme', saved)
  }, [])

  function toggle() {
    const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    localStorage.setItem(THEME_STORAGE_KEY, next)
    document.documentElement.setAttribute('data-theme', next)
    window.dispatchEvent(new CustomEvent('virastar-theme-change', { detail: next }))
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت شب'}
      className={`v-chip min-h-[40px] ${compact ? 'px-3 text-xs' : 'w-full px-3.5 text-xs'}`}
      style={compact ? undefined : { justifyContent: 'space-between' }}
    >
      <span className="inline-flex items-center gap-2">
        <span
          className="h-3 w-3 rounded-full border border-border"
          style={{
            background: theme === 'dark' ? '#2dd4bf' : '#0b7a75',
          }}
          aria-hidden="true"
        />
        <span>{compact ? (theme === 'dark' ? 'شب' : 'روز') : theme === 'dark' ? 'آبسیدین و فیروزه' : 'فیروزه و مرمر'}</span>
      </span>
      {!compact && (
        <span className="text-[11px] text-ink-soft">
          {theme === 'dark' ? 'روشن؟' : 'تیره؟'}
        </span>
      )}
    </button>
  )
}
