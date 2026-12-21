'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MODES, type WritingMode } from '@/domain/modes'
import { ModeGlyph } from '../editor/ModeGlyph'

const SECTIONS = [
  {
    id: 'official',
    shortLabel: 'رسمی',
    title: 'دیوان و مکاتبات رسمی',
    tagline: 'برای ایمیل کاری، نامه‌های اداری، لوایح حقوقی و نثر دیوانی قدیم',
    modeIds: ['tashih', 'rasmi', 'edari', 'hoghooghi', 'divani'],
  },
  {
    id: 'literary',
    shortLabel: 'ادبی',
    title: 'ادبستان و اندیشه',
    tagline: 'برای پژوهش دانشگاهی، نثر ادبی خوش‌ساخت و نگارش آهنگین و شاعرانه',
    modeIds: ['adabi', 'daneshgahi', 'shaeraneh'],
  },
  {
    id: 'casual',
    shortLabel: 'محاوره',
    title: 'کوچه، بازار و لحن صمیمانه',
    tagline: 'برای گفت‌وگوی روزمره، تعارف ایرانی، مرام تهرانی، پاچه‌خواری و زبان نسل زد',
    modeIds: ['khodmani', 'lati', 'taaroofi', 'pachelhkhor', 'naslezed'],
  },
]

const MOBILE_PER_PAGE = 2

export function StylesScreen() {
  const [activeSec, setActiveSec] = useState(0)
  const [page, setPage] = useState(0)

  const currentSec = SECTIONS[activeSec] ?? SECTIONS[0]
  const currentModes = MODES.filter((m) => currentSec.modeIds.includes(m.id))
  const totalPages = Math.max(1, Math.ceil(currentModes.length / MOBILE_PER_PAGE))
  const safePage = Math.min(page, totalPages - 1)
  const pageModes = currentModes.slice(safePage * MOBILE_PER_PAGE, (safePage + 1) * MOBILE_PER_PAGE)

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-3 lg:block lg:h-auto lg:space-y-10 lg:pb-8">
      <header className="shrink-0 space-y-1 border-b border-border pb-3 lg:space-y-2 lg:pb-5">
        <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-3xl">
          سیزده سبک نگارش
        </h1>
        <p className="hidden max-w-2xl text-sm leading-relaxed text-ink-soft lg:block">
          هر سبک در ویراستار لحن، واژگان و ساختار جمله را متناسب با مخاطب شما بازآفرینی می‌کند و معنای اصلی، اعداد و نام‌ها را دست‌نخورده نگه می‌دارد.
        </p>
      </header>

      {/* Mobile: Category Switcher + Paginated 2-Card View (Zero Scroll) */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:hidden">
        <div className="grid shrink-0 grid-cols-3 gap-1 rounded-full border border-border bg-paper-deep p-1">
          {SECTIONS.map((sec, idx) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => {
                setActiveSec(idx)
                setPage(0)
              }}
              className={`min-h-[40px] rounded-full text-xs font-bold transition-colors cursor-pointer ${
                activeSec === idx ? 'bg-brand text-on-brand' : 'text-ink-soft'
              }`}
            >
              {sec.shortLabel}
            </button>
          ))}
        </div>

        <div className="grid min-h-0 flex-1 content-start gap-2.5">
          {pageModes.map((m) => (
            <ModeCard key={m.id} mode={m} compact />
          ))}
        </div>

        {totalPages > 1 && (
          <div className="mt-auto flex shrink-0 items-center justify-between border-t border-border pt-2.5">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="v-btn-ghost min-h-[40px] px-4 text-xs disabled:opacity-40"
            >
              قبلی
            </button>
            <span className="text-xs font-semibold text-ink-soft tabular-nums">
              {(safePage + 1).toLocaleString('fa-IR')} / {totalPages.toLocaleString('fa-IR')}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="v-btn-ghost min-h-[40px] px-4 text-xs disabled:opacity-40"
            >
              بعدی
            </button>
          </div>
        )}
      </div>

      {/* Desktop: Full 3-Section Grid */}
      <div className="hidden space-y-10 lg:block">
        {SECTIONS.map((sec) => {
          const modes = MODES.filter((m) => sec.modeIds.includes(m.id))
          return (
            <section key={sec.title} className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-ink sm:text-xl">{sec.title}</h2>
                  <p className="text-xs text-ink-soft sm:text-sm">{sec.tagline}</p>
                </div>
                <span className="rounded-full bg-paper-deep px-3 py-1 text-xs font-semibold text-ink-soft tabular-nums">
                  {modes.length.toLocaleString('fa-IR')} لحن
                </span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {modes.map((m) => (
                  <ModeCard key={m.id} mode={m} />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function ModeCard({ mode, compact = false }: { mode: WritingMode; compact?: boolean }) {
  return (
    <Link
      href={`/edit?mode=${mode.id}`}
      prefetch={false}
      className={`glass-inset group flex flex-col justify-between transition-colors hover:border-brand/45 ${
        compact ? 'p-4' : 'p-5'
      }`}
    >
      <div className={compact ? 'space-y-2' : 'space-y-3'}>
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-highlight text-brand">
            <ModeGlyph modeId={mode.id} size={20} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-ink">{mode.label}</h3>
            <p className="truncate text-xs text-ink-soft">{mode.tagline}</p>
          </div>
        </div>

        <p className={`text-xs leading-relaxed text-ink-soft ${compact ? 'line-clamp-2' : ''}`}>
          {mode.description}
        </p>
      </div>

      <div className={`flex items-center justify-between border-t border-border text-xs font-bold text-brand ${compact ? 'mt-2.5 pt-2' : 'mt-4 pt-3'}`}>
        <span>نوشتن با این لحن</span>
        <span>←</span>
      </div>
    </Link>
  )
}
