'use client'

import type { ReactNode } from 'react'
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
  HomeGlyph,
  SettingsGlyph,
  StylesGlyph,
} from './Glyphs'
import { useSettings } from '@/hooks/useSettings'
import { MODEL_OPTIONS, modelChoiceFromSettings } from '@/domain/engine'

const NAV = [
  { href: '/edit', label: 'میز ویرایش', icon: EditGlyph },
  { href: '/styles', label: 'سبک‌ها', icon: StylesGlyph },
  { href: '/history', label: 'نوشته‌ها', icon: HistoryGlyph },
  { href: '/settings', label: 'تنظیمات', icon: SettingsGlyph },
]

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname.startsWith(href)
}

export function ScreenShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [settings] = useSettings()
  const currentChoice = modelChoiceFromSettings(settings)
  const option = MODEL_OPTIONS.find((o) => o.id === currentChoice) ?? MODEL_OPTIONS[0]

  return (
    <div className="min-h-dvh text-ink">
      {/* Desktop: Hovering Multi-Sheet Liquid Glass (Separated Sidebar Rail + 14px Gap + Workspace Sheet) */}
      <div className="mx-auto flex min-h-dvh w-full max-w-[1380px] flex-col gap-3.5 px-3 pb-28 pt-3 sm:px-4 lg:flex-row lg:items-start lg:gap-[14px] lg:p-4">
        {/* Mobile Top Floating Glass Bar */}
        <header className="glass-sheet relative z-30 flex items-center justify-between gap-2 px-3.5 py-2.5 lg:hidden">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2 rounded-full px-2 text-ink"
            aria-label="ویراستار — خانه"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-on-brand">
              <Star size={17} />
            </span>
            <span className="text-lg font-extrabold tracking-tight">ویراستار</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/settings"
              className="v-chip min-h-[40px] max-w-[148px] px-3 text-xs"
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

        {/* Desktop Hovering Right Sidebar Glass Sheet (RTL Start) */}
        <aside className="glass-sheet sticky top-4 z-30 hidden w-[264px] shrink-0 flex-col justify-between p-4 lg:flex lg:min-h-[calc(100dvh-2rem)]">
          <div className="space-y-6">
            {/* Brand Emblem */}
            <Link
              href="/"
              className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-highlight/50"
              aria-label="ویراستار — خانه"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-on-brand shadow-sm">
                <Star size={20} />
              </span>
              <div className="min-w-0">
                <span className="block text-xl font-black tracking-tight text-ink leading-tight">
                  ویراستار
                </span>
                <span className="block text-xs text-ink-soft">
                  بهتر بنویس، بهتر بگو
                </span>
              </div>
            </Link>

            {/* Primary Navigation */}
            <nav className="space-y-1.5" aria-label="اصلی">
              <Link
                href="/"
                prefetch={false}
                aria-current={pathname === '/' ? 'page' : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors ${
                  pathname === '/'
                    ? 'bg-brand text-on-brand font-bold'
                    : 'text-ink-soft hover:bg-highlight/60 hover:text-ink'
                }`}
              >
                <HomeGlyph size={18} className="shrink-0" />
                <span>خانه</span>
              </Link>
              {NAV.map((item) => {
                const active = isNavActive(pathname, item.href)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[44px] items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-brand text-on-brand font-bold'
                        : 'text-ink-soft hover:bg-highlight/60 hover:text-ink'
                    }`}
                  >
                    <Icon size={18} className="shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </nav>

            {/* Active Engine Status Pill */}
            <div className="glass-inset space-y-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-soft">موتور فعال</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-highlight px-2.5 py-0.5 text-[11px] font-bold text-brand">
                  {option.kind === 'online' ? 'ابری' : option.kind === 'local' ? 'آفلاین' : 'قواعد'}
                </span>
              </div>
              <p className="truncate text-sm font-bold text-ink">{option.shortLabel}</p>
              <Link
                href="/settings"
                className="inline-flex text-xs font-semibold text-brand hover:underline"
              >
                تغییر موتور، کلودفلر یا دیکته ←
              </Link>
            </div>
          </div>

          {/* Sidebar Bottom: Theme Switcher + Subtle "Made by Morad" Credit */}
          <div className="space-y-3 border-t border-border pt-4">
            <ThemeSwitcher />
            <div className="flex items-center justify-between px-1 text-[11px] text-ink-soft">
              <span className="font-medium">Made by Morad</span>
              <span>خصوصی · بدون حساب</span>
            </div>
          </div>
        </aside>

        {/* Main Hovering Workspace Glass Sheet (RTL End) */}
        <div className="glass-sheet flex min-w-0 flex-1 flex-col overflow-x-clip lg:min-h-[calc(100dvh-2rem)]">
          <UpdateNotice />
          <main className="flex-1 px-4 py-5 sm:px-7 sm:py-7">{children}</main>
          <footer className="flex items-center justify-between border-t border-border px-5 py-3.5 text-xs text-ink-soft lg:hidden">
            <span className="font-medium">Made by Morad</span>
            <span>ویراستار فارسی</span>
          </footer>
        </div>
      </div>

      {/* Mobile Hovering Capsule Bottom Dock */}
      <nav
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md lg:hidden"
        aria-label="ناوبری پایین"
      >
        <div className="glass-dock grid grid-cols-4 gap-1 p-1.5">
          {NAV.map((item) => {
            const active = isNavActive(pathname, item.href)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 text-[11px] font-bold transition-colors ${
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
