import Link from 'next/link'
import { MODES, type WritingMode } from '@/domain/modes'
import { ModeGlyph } from '../editor/ModeGlyph'

const SECTIONS = [
  {
    title: 'دیوان و مکاتبات رسمی',
    tagline: 'برای ایمیل کاری، نامه‌های اداری، لوایح حقوقی و نثر دیوانی قدیم',
    modeIds: ['tashih', 'rasmi', 'edari', 'hoghooghi', 'divani'],
  },
  {
    title: 'ادبستان و اندیشه',
    tagline: 'برای پژوهش دانشگاهی، نثر ادبی خوش‌ساخت و نگارش آهنگین و شاعرانه',
    modeIds: ['adabi', 'daneshgahi', 'shaeraneh'],
  },
  {
    title: 'کوچه، بازار و لحن صمیمانه',
    tagline: 'برای گفت‌وگوی روزمره، تعارف ایرانی، مرام تهرانی، پاچه‌خواری و زبان نسل زد',
    modeIds: ['khodmani', 'lati', 'taaroofi', 'pachelhkhor', 'naslezed'],
  },
]

export function StylesScreen() {
  return (
    <div className="mx-auto max-w-5xl space-y-10 pb-8">
      <header className="space-y-2 border-b border-border pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          سیزده سبک نگارش ویراستار
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-soft">
          هر سبک در ویراستار لحن، واژگان و ساختار جمله را متناسب با مخاطب شما بازآفرینی می‌کند و معنای اصلی، اعداد و نام‌ها را دست‌نخورده نگه می‌دارد.
        </p>
      </header>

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
  )
}

function ModeCard({ mode }: { mode: WritingMode }) {
  return (
    <Link
      href={`/edit?mode=${mode.id}`}
      prefetch={false}
      className="glass-inset group flex flex-col justify-between p-5 transition-colors hover:border-brand/45"
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-highlight text-brand">
            <ModeGlyph modeId={mode.id} size={20} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-ink">{mode.label}</h3>
            <p className="truncate text-xs text-ink-soft">{mode.tagline}</p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-ink-soft">{mode.description}</p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs font-bold text-brand">
        <span>نوشتن با این لحن</span>
        <span>←</span>
      </div>
    </Link>
  )
}
