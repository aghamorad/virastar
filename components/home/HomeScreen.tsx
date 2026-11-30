'use client'

import { useState } from 'react'
import Link from 'next/link'
import { EditGlyph, KeyboardGlyph, MicGlyph, SettingsGlyph, StylesGlyph } from '../Glyphs'
import { ModeGlyph } from '../editor/ModeGlyph'

const SAMPLES: Record<string, { label: string; text: string }> = {
  rasmi: {
    label: 'رسمی',
    text: 'استاد ارجمند، با سلام و احترام؛ تمرین این هفته ارسال شد. خواهشمند است در صورت امکان زمان اعلام نتیجه را مشخص فرمایید. با سپاس فراوان.',
  },
  hoghooghi: {
    label: 'حقوقی',
    text: 'پیرو تکالیف آموزشی محوله، مراتب تحویل مستندات به استحضار عالی می‌رسد؛ مستدعی است در مهلت مقتضی نسبت به بررسی و اعلام نتیجه اقدام فرمایید.',
  },
  khodmani: {
    label: 'خودمانی',
    text: 'سلام استاد جان، خسته نباشی! تمرین‌ها رو فرستادم؛ هر وقت فرصت کردی یه نگاهی بهش بنداز. ممنون از لطفت.',
  },
  divani: {
    label: 'دیوانی قدیم',
    text: 'حضور مهرظهور استاد معظم؛ رقیمهٔ تکالیف بدین‌وسیله به ساحت عالی واصل آمد؛ مستدعی است در اوقات خجسته بذل عنایت و بازبینی فرمایید.',
  },
  lati: {
    label: 'لاتی',
    text: 'سلام مخلص استاد گل، چاکریم. تمرین‌ها رو ردیف و مرتب فرستادم خدمتت؛ هر وقت صفا دادی یه نگاهی بنداز سالار. دمت گرم.',
  },
}

export function HomeScreen() {
  const [activeStyle, setActiveStyle] = useState<string>('rasmi')
  const sample = SAMPLES[activeStyle] ?? SAMPLES.rasmi

  return (
    <div className="mx-auto max-w-5xl space-y-10 py-2">
      {/* Opening Focal Statement */}
      <section className="space-y-5 border-b border-border pb-8">
        <h1 className="text-3xl font-black tracking-tight text-ink sm:text-5xl leading-[1.2]">
          بهتر بنویس،{' '}
          <span className="text-brand">روان‌تر بگو</span>
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-ink-soft sm:text-lg">
          ویراستار غلط‌های املایی و نیم‌فاصله‌ها را اصلاح می‌کند، گفتار فارسی شما را دقیق می‌نویسد و لحن جمله‌ها را به ۱۳ سبک متمایز بازآفرینی می‌کند — روی وب، آیفون، اندروید و مستقیم داخل کیبورد گوشی.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href="/edit" className="v-btn-primary px-6 py-3 text-base">
            <EditGlyph size={18} />
            <span>ورود به میز ویرایش</span>
          </Link>
          <Link href="/styles" className="v-btn-ghost px-5 py-3 text-sm">
            <StylesGlyph size={17} />
            <span>مشاهدهٔ ۱۳ سبک فارسی</span>
          </Link>
          <Link href="/settings#keyboard" className="v-btn-ghost px-5 py-3 text-sm">
            <KeyboardGlyph size={17} />
            <span>راه‌اندازی کیبورد و گفتار</span>
          </Link>
        </div>
      </section>

      {/* Interactive Style Comparison */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-extrabold text-ink sm:text-xl">
            نمونهٔ زندهٔ تغییر لحن
          </h2>
          <span className="text-xs text-ink-soft">
            یک لحن را لمس کنید تا خروجی آن را ببینید
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(SAMPLES).map(([key, item]) => {
            const isActive = activeStyle === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveStyle(key)}
                className={`v-chip text-xs sm:text-sm ${isActive ? 'v-chip-active' : ''}`}
              >
                <ModeGlyph modeId={key} size={15} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass-inset p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-ink-soft">
              <span className="font-bold text-ink">ورودی محاوره‌ای</span>
              <span>پیش از ویرایش</span>
            </div>
            <p className="text-sm leading-loose text-ink-soft sm:text-base">
              «سلام استاد خسته نباشین من تمرین رو فرستادم کی جواب میدین ممنون»
            </p>
          </div>

          <div className="glass-inset border-brand/30 bg-highlight/45 p-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-brand">نسخهٔ پیراسته ({sample.label})</span>
              <span className="text-ink-soft">خروجی ویراستار</span>
            </div>
            <p className="text-sm font-semibold leading-loose text-ink sm:text-base">
              {sample.text}
            </p>
          </div>
        </div>
      </section>

      {/* Three Quiet Core Capabilities */}
      <section className="grid gap-4 border-t border-border pt-7 sm:grid-cols-3">
        <Link
          href="/settings#keyboard"
          className="glass-inset flex flex-col justify-between p-5 transition-colors hover:border-brand/40"
        >
          <div className="space-y-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-highlight text-brand">
              <KeyboardGlyph size={20} />
            </span>
            <h3 className="text-base font-bold text-ink">کیبورد اندروید و آیفون</h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              مستقیم داخل واتس‌اپ، تلگرام و پیامک بنویسید، از جعبهٔ سبک‌ها لحن را عوض کنید و با یک لمس متن را ویرایش کنید.
            </p>
          </div>
          <span className="mt-4 text-xs font-bold text-brand">راهنمای نصب کیبورد ←</span>
        </Link>

        <Link
          href="/settings#dictation"
          className="glass-inset flex flex-col justify-between p-5 transition-colors hover:border-brand/40"
        >
          <div className="space-y-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-highlight text-brand">
              <MicGlyph size={20} />
            </span>
            <h3 className="text-base font-bold text-ink">گفتار به متن دقیق فارسی</h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              پشتیبانی از Whisper Large v3 ابری کلودفلر، گفتار زندهٔ دستگاه و مدل ویسپر آفلاین با اصلاح خودکار نیم‌فاصله.
            </p>
          </div>
          <span className="mt-4 text-xs font-bold text-brand">تنظیمات گفتار ←</span>
        </Link>

        <Link
          href="/settings"
          className="glass-inset flex flex-col justify-between p-5 transition-colors hover:border-brand/40"
        >
          <div className="space-y-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-highlight text-brand">
              <SettingsGlyph size={20} />
            </span>
            <h3 className="text-base font-bold text-ink">کلودفلر و مدل‌های آفلاین</h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              آمادهٔ کار با سرور کلودفلر، امکان ورود کلید شخصی کلودفلر و دانلود مدل‌های واقعی Gemma 3 و Qwen 3 برای کار آفلاین.
            </p>
          </div>
          <span className="mt-4 text-xs font-bold text-brand">مدیریت مدل‌ها ←</span>
        </Link>
      </section>
    </div>
  )
}
