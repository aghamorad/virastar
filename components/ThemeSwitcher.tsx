'use client'

import { useEffect, useRef, useState } from 'react'
import { THEMES } from '@/domain/themes'
import { applyTheme, useActiveTheme } from '@/hooks/useActiveTheme'
import { playTactileSound } from '@/domain/audioFeedback'
import { CheckGlyph, ChevronDownGlyph } from './Glyphs'

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const active = useActiveTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const theme = THEMES.find((t) => t.id === active) ?? THEMES[0]

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v)
          playTactileSound(theme.id, 'tap')
        }}
        className={`v-btn-ghost ${compact ? 'px-3' : 'w-full justify-between px-3.5'} min-h-[42px] text-xs`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`تغییر پوسته — فعلی: ${theme.label}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-full border border-border"
            style={{ backgroundColor: theme.palette.brand }}
          />
          {!compact && <span className="truncate font-semibold text-ink">{theme.label}</span>}
        </span>
        <ChevronDownGlyph size={14} className="shrink-0 text-ink-soft" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="پوسته‌ها"
          className={`glass-sheet-strong absolute z-50 w-72 max-h-[75dvh] overflow-y-auto p-2.5 ${
            compact ? 'end-0 top-[calc(100%+0.5rem)]' : 'bottom-[calc(100%+0.5rem)] start-0'
          }`}
        >
          <div className="mb-2 flex items-center justify-between border-b border-border px-2 pb-2">
            <span className="text-xs font-bold text-ink">پوسته‌های شیشه‌ای</span>
            <span className="text-[11px] text-ink-soft tabular-nums">{THEMES.length} طرح</span>
          </div>

          <div className="space-y-1">
            {THEMES.map((t) => {
              const isActive = t.id === active
              return (
                <button
                  key={t.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onClick={() => {
                    applyTheme(t.id)
                    playTactileSound(t.id, 'special')
                    setOpen(false)
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-start transition-colors cursor-pointer ${
                    isActive ? 'bg-highlight text-ink font-bold' : 'text-ink-soft hover:bg-highlight/40 hover:text-ink'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex shrink-0 items-center -space-x-1 space-x-reverse">
                      <span
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ backgroundColor: t.palette.paper }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ backgroundColor: t.palette.brand }}
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-bold text-ink">{t.label}</span>
                      <span className="block truncate text-[11px] text-ink-soft">{t.taste}</span>
                    </div>
                  </div>
                  {isActive && <CheckGlyph size={15} className="shrink-0 text-brand" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
