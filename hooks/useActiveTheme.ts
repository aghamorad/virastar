'use client'

import { useEffect, useState } from 'react'
import { THEME_STORAGE_KEY, normalizeThemeId } from '@/domain/themes'

const DEFAULT_THEME = 'light'

/** The currently-active theme, live-updating when the data-theme attr changes. */
export function useActiveTheme(): 'light' | 'dark' {
  const [theme, setTheme] = useState<'light' | 'dark'>(DEFAULT_THEME)

  useEffect(() => {
    const root = document.documentElement
    const update = () => setTheme(normalizeThemeId(root.getAttribute('data-theme')))
    update()
    const mo = new MutationObserver(update)
    mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])

  return theme
}

export function applyTheme(id: string) {
  const normalized = normalizeThemeId(id)
  try {
    localStorage.setItem(THEME_STORAGE_KEY, normalized)
  } catch {
    /* storage unavailable — theme still applies for this session */
  }
  document.documentElement.setAttribute('data-theme', normalized)
}
