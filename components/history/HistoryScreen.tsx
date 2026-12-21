'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useHistory } from '@/hooks/useHistory'
import { getMode } from '@/domain/modes'
import { saveDraft } from '@/services/draft'
import { Star } from '../Star'
import { ModeGlyph } from '../editor/ModeGlyph'
import { CheckGlyph, CloseGlyph, CopyGlyph, EditGlyph } from '../Glyphs'

function faDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  } catch {
    return ''
  }
}

function countWords(s: string): number {
  const m = s.match(/[؀-ۿ][؀-ۿ‌]*/g)
  return m ? m.length : 0
}

export function HistoryScreen() {
  const { entries, remove, clear } = useHistory()
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [search, setSearch] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const MOBILE_PER_PAGE = 2

  function reopen(e: (typeof entries)[number]) {
    saveDraft({ input: e.input, modeId: e.modeId })
    router.push('/edit')
  }

  async function copyEntry(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      /* ignore */
    }
  }

  const filtered = entries.filter((e) => {
    if (!search.trim()) return true
    return (
      e.title.includes(search) ||
      e.output.includes(search) ||
      e.input.includes(search)
    )
  })

  if (entries.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center py-16 text-center">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-highlight text-brand">
          <Star size={26} />
        </span>
        <h1 className="text-xl font-extrabold text-ink">هنوز نوشته‌ای ذخیره نشده است</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          هر متنی را که در میز ویرایش ذخیره کنید، فقط روی همین دستگاه و کاملاً خصوصی نگه داشته می‌شود.
        </p>
        <Link href="/edit" className="v-btn-primary mt-6">
          <EditGlyph size={16} />
          <span>رفتن به میز ویرایش</span>
        </Link>
      </div>
    )
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / MOBILE_PER_PAGE))
  const safePage = Math.min(page, totalPages - 1)
  const mobileSlice = filtered.slice(safePage * MOBILE_PER_PAGE, (safePage + 1) * MOBILE_PER_PAGE)

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-3 lg:block lg:h-auto lg:space-y-6 lg:pb-8">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-3 lg:gap-3 lg:pb-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-ink lg:text-2xl">نوشته‌های ذخیره‌شده</h1>
          <p className="mt-0.5 text-xs text-ink-soft tabular-nums sm:text-sm">
            {entries.length.toLocaleString('fa-IR')} دست‌نوشته در حافظهٔ محلی دستگاه
          </p>
        </div>

        <div className="flex items-center gap-2">
          {confirming ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="v-btn-ghost min-h-[38px] px-3.5 text-xs"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  clear()
                  setConfirming(false)
                }}
                className="v-btn-primary min-h-[38px] px-4 text-xs"
                style={{ backgroundColor: 'var(--color-danger)', color: '#fff' }}
              >
                تأیید پاک‌کردن همه
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="v-btn-ghost min-h-[38px] px-3.5 text-xs text-brand"
            >
              پاک کردن همه
            </button>
          )}
        </div>
      </header>

      {entries.length > 2 && (
        <div className="relative shrink-0">
          <input
            type="search"
            enterKeyHint="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
            placeholder="جست‌وجو در نوشته‌ها…"
            className="v-field text-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink cursor-pointer"
              aria-label="پاک کردن جست‌وجو"
            >
              <CloseGlyph size={14} />
            </button>
          )}
        </div>
      )}

      {/* Mobile: Paginated 2-Item List (Zero Scroll) */}
      <ul className="flex min-h-0 flex-1 flex-col gap-2.5 lg:hidden">
        {mobileSlice.map((e) => {
          const mode = getMode(e.modeId)
          const words = countWords(e.output)
          const isCopied = copiedId === e.id
          return (
            <li key={e.id} className="glass-inset space-y-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-highlight text-brand">
                    <ModeGlyph modeId={e.modeId} size={16} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-ink">{e.title}</h3>
                    <p className="truncate text-[11px] text-ink-soft tabular-nums">
                      {mode.label} · {words.toLocaleString('fa-IR')} واژه
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => remove(e.id)}
                  className="v-btn-ghost min-h-[34px] px-2 text-xs text-brand"
                  aria-label="حذف این نوشته"
                >
                  <CloseGlyph size={13} />
                </button>
              </div>
              <p className="line-clamp-2 text-xs leading-relaxed text-ink-soft">{e.output}</p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => void copyEntry(e.id, e.output)} className="v-btn-ghost min-h-[38px] flex-1 text-xs">
                  {isCopied ? <CheckGlyph size={14} className="text-success" /> : <CopyGlyph size={14} />}
                  <span>{isCopied ? 'کپی شد' : 'کپی'}</span>
                </button>
                <button type="button" onClick={() => reopen(e)} className="v-btn-primary min-h-[38px] flex-1 text-xs">
                  ویرایش مجدد
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {totalPages > 1 && (
        <div className="mt-auto flex shrink-0 items-center justify-between border-t border-border pt-2.5 lg:hidden">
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

      {/* Desktop: Full List */}
      <ul className="hidden space-y-3.5 lg:block">
        {filtered.map((e) => {
          const mode = getMode(e.modeId)
          const words = countWords(e.output)
          const isCopied = copiedId === e.id

          return (
            <li key={e.id} className="glass-inset space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-highlight text-brand">
                    <ModeGlyph modeId={e.modeId} size={18} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-ink sm:text-base">{e.title}</h3>
                    <p className="text-xs text-ink-soft tabular-nums">
                      لحن {mode.label} · {faDate(e.at)} · {words.toLocaleString('fa-IR')} واژه
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyEntry(e.id, e.output)}
                    className="v-btn-ghost min-h-[38px] px-3 text-xs"
                  >
                    {isCopied ? <CheckGlyph size={14} className="text-success" /> : <CopyGlyph size={14} />}
                    <span>{isCopied ? 'کپی شد' : 'کپی'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => reopen(e)}
                    className="v-btn-primary min-h-[38px] px-3.5 text-xs"
                  >
                    ویرایش مجدد
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(e.id)}
                    className="v-btn-ghost min-h-[38px] px-2.5 text-xs text-brand"
                    aria-label="حذف این نوشته"
                  >
                    <CloseGlyph size={13} />
                  </button>
                </div>
              </div>

              <p className="line-clamp-3 text-sm leading-relaxed text-ink-soft">
                {e.output}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
