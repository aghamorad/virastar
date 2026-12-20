'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Star } from './Star'
import { ThemeSwitcher } from './ThemeSwitcher'
import { UpdateNotice } from './UpdateNotice'
import {
  CloudGlyph,
  CpuGlyph,
  EditGlyph,
  HistoryGlyph,
  SettingsGlyph,
} from './Glyphs'
import { useSettings } from '@/hooks/useSettings'
import { MODEL_OPTIONS, modelChoiceFromSettings } from '@/domain/engine'
import { SIDEBAR_COLLAPSED_KEY } from '@/domain/themes'

const NAV = [
  { href: '/', match: ['/', '/edit'], label: 'میز ویرایش', icon: EditGlyph },
  { href: '/history', match: ['/history'], label: 'نوشته‌ها', icon: HistoryGlyph },
  { href: '/settings', match: ['/settings', '/styles'], label: 'تنظیمات', icon: SettingsGlyph },
]

function isNavActive(pathname: string, matches: string[]): boolean {
  return matches.some((m) => (m === '/' ? pathname === '/' : pathname.startsWith(m)))
}

function SidebarToggleGlyph({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M15 4v16" />
    </svg>
  )
}

export function ScreenShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [settings] = useSettings()
  const [sidebarHidden, setSidebarHidden] = useState(false)
  const currentChoice = modelChoiceFromSettings(settings)
  const option = MODEL_OPTIONS.find((o) => o.id === currentChoice) ?? MODEL_OPTIONS[0]

  useEffect(() => {
    try {
      setSidebarHidden(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1')
    } catch {
      /* ignore */
    }
  }, [])

  function toggleSidebar() {
    setSidebarHidden((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        /* ignore */
      }
      return next
    })
  }

  return (
    <div className="min-h-dvh text-ink">
      {/* Hovering Multi-Sheet Liquid Glass Layout (26px radii, 14px open gap) */}
      <div className="mx-auto flex min-h-dvh w-full max-w-[1400px] flex-col gap-3.5 px-3 pb-24 pt-3 sm:px-4 lg:flex-row lg:items-start lg:gap-[14px] lg:p-4">
        {/* Mobile Top Glass Bar */}
        <header className="glass-sheet relative z-30 flex items-center justify-between gap-2 px-3.5 py-2 lg:hidden">
          <Link
            href="/"
            className="flex min-h-[42px] items-center gap-2 rounded-full px-1.5 text-ink"
            aria-label="ویراستار"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-on-brand">
              <Star size={16} />
            </span>
            <span className="text-base font-extrabold tracking-tight">ویراستار</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/settings"
              className="v-chip min-h-[38px] max-w-[140px] px-2.5 text-xs"
              title="تغییر موتور هوش مصنوعی"
            >
              {option.kind === 'online' ? (
                <CloudGlyph size={14} className="shrink-0 text-brand" />
              ) : (
                <CpuGlyph size={14} className="shrink-0 text-accent" />
              )}
              <span className="truncate">{option.shortLabel}</span>
            </Link>
            <ThemeSwitcher compact />
          </div>
        </header>

        {/* Desktop Hideable Hovering Sidebar Rail (RTL Start) */}
        {!sidebarHidden && (
          <aside className="glass-sheet sticky top-4 z-30 hidden w-[238px] shrink-0 flex-col justify-between p-4 lg:flex lg:min-h-[calc(100dvh-2rem)]">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-2">
                <Link
                  href="/"
                  className="flex min-w-0 items-center gap-2.5 rounded-2xl p-1.5 transition-colors hover:bg-highlight/50"
                  aria-label="ویراستار"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand text-on-brand">
                    <Star size={19} />
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-lg font-black leading-tight tracking-tight text-ink">
                      ویراستار
                    </span>
                    <span className="block truncate text-[11px] text-ink-soft">
                      ویرایش و بازنویسی فارسی
                    </span>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-ink-soft hover:text-ink cursor-pointer"
                  aria-label="پنهان کردن نوار کناری"
                  title="پنهان کردن نوار کناری"
                >
                  <SidebarToggleGlyph size={16} />
                </button>
              </div>

              <nav className="space-y-1.5" aria-label="اصلی">
                {NAV.map((item) => {
                  const active = isNavActive(pathname, item.match)
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[44px] items-center gap-3 rounded-full px-4 py-2.5 text-sm transition-colors ${
                        active
                          ? 'bg-brand font-bold text-on-brand'
                          : 'font-semibold text-ink-soft hover:bg-highlight/60 hover:text-ink'
                      }`}
                    >
                      <Icon size={18} className="shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  )
                })}
              </nav>
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <Link
                href="/settings"
                className="flex items-center justify-between gap-2 rounded-full border border-border bg-paper-deep px-3.5 py-2 text-xs text-ink-soft transition-colors hover:border-brand/40 hover:text-ink"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  {option.kind === 'online' ? (
                    <CloudGlyph size={14} className="shrink-0 text-brand" />
                  ) : (
                    <CpuGlyph size={14} className="shrink-0 text-accent" />
                  )}
                  <span className="truncate font-semibold text-ink">{option.shortLabel}</span>
                </span>
                <span className="shrink-0 text-[10px] font-bold text-brand">
                  {option.kind === 'online' ? 'ابری' : option.kind === 'local' ? 'آفلاین' : 'قواعد'}
                </span>
              </Link>
              <ThemeSwitcher />
              <div className="flex items-center justify-between px-1 text-[11px] text-ink-soft">
                <span className="font-medium">Made by Morad</span>
                <span>خصوصی</span>
              </div>
            </div>
          </aside>
        )}

        {/* Main Hovering Workspace Glass Sheet */}
        <div className="glass-sheet flex min-w-0 flex-1 flex-col overflow-x-clip lg:min-h-[calc(100dvh-2rem)]">
          <UpdateNotice />
          {sidebarHidden && (
            <div className="hidden items-center justify-between border-b border-border px-5 py-2.5 lg:flex">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="v-chip min-h-[36px] px-3 text-xs"
                  aria-label="نمایش نوار کناری"
                >
                  <SidebarToggleGlyph size={15} />
                  <span>نوار کناری</span>
                </button>
                <span className="text-sm font-extrabold text-ink">ویراستار</span>
              </div>
              <ThemeSwitcher compact />
            </div>
          )}
          <main className="flex-1 px-4 py-4 sm:px-6 sm:py-6">{children}</main>
          <footer className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-ink-soft lg:hidden">
            <span className="font-medium">Made by Morad</span>
            <span>ویراستار فارسی</span>
          </footer>
        </div>
      </div>

      {/* Mobile Hovering Capsule Dock (3 clean destinations) */}
      <nav
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-sm lg:hidden"
        aria-label="ناوبری پایین"
      >
        <div className="glass-dock grid grid-cols-3 gap-1 p-1.5">
          {NAV.map((item) => {
            const active = isNavActive(pathname, item.match)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1 text-[11px] font-bold transition-colors ${
                  active ? 'bg-brand text-on-brand' : 'text-ink-soft'
                }`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
