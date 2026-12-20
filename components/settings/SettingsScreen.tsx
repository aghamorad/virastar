'use client'

import { useState } from 'react'
import { useSettings } from '@/hooks/useSettings'
import {
  CLOUDFLARE_MODEL_PRESETS,
  DEFAULT_SETTINGS,
  HOSTED_ENDPOINT,
  type EngineSettings,
} from '@/domain/engine'
import { ThemeSwitcher } from '../ThemeSwitcher'
import { CheckGlyph, ChevronDownGlyph, CloudGlyph, CpuGlyph } from '../Glyphs'

const MORE_APPS = [
  { name: 'Housekeeper', desc: 'مدیریت فضای مک و پاک‌سازی امن', url: 'https://github.com/aghamorad/Housekeeper' },
  { name: 'Bookbind', desc: 'تبدیل فایل‌های صوتی به کتاب M4B', url: 'https://github.com/aghamorad/bookbind' },
  { name: 'MediaDock9', desc: 'پخش و مدیریت رسانه روی مک', url: 'https://github.com/aghamorad/MediaDock9' },
  { name: 'RouteSweep', desc: 'سنجش و انتخاب سریع‌ترین مسیر شبکه', url: 'https://github.com/aghamorad/routesweep' },
]

export function SettingsScreen() {
  const [settings, saveSettings] = useSettings()
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  function update(patch: Partial<EngineSettings>) {
    saveSettings({ ...settings, ...patch })
    setSavedNotice(true)
    window.setTimeout(() => setSavedNotice(false), 1600)
  }

  const isCloudAuto =
    settings.engine === 'online' &&
    (settings.backend === 'workersai' || !settings.backend)
  const isOfflineRules =
    settings.engine === 'offline' && settings.backend === 'rules'
  const isCustomOrByo = !isCloudAuto && !isOfflineRules

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            تنظیمات
          </h1>
          <p className="mt-0.5 text-xs text-ink-soft sm:text-sm">
            ویراستار بدون هیچ تنظیم پیچیده‌ای آمادهٔ کار است.
          </p>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 rounded-full bg-highlight px-3 py-1 text-xs font-bold text-brand">
            <CheckGlyph size={13} />
            ذخیره شد
          </span>
        )}
      </header>

      {/* Primary Simple Choice: Cloud Auto vs Offline Rules */}
      <section className="space-y-3" aria-label="حالت ویرایش">
        <h2 className="text-sm font-bold text-ink">موتور ویرایش</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() =>
              update({
                engine: 'online',
                backend: 'workersai',
                endpoint: HOSTED_ENDPOINT,
                localModel: '',
              })
            }
            className={`glass-inset flex flex-col items-start gap-2 p-4 text-start transition-colors cursor-pointer ${
              isCloudAuto ? 'border-brand bg-highlight/60' : 'hover:border-brand/40'
            }`}
          >
            <span className="flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-extrabold text-ink">
                <CloudGlyph size={17} className="text-brand" />
                ابری هوشمند (پیشنهادی)
              </span>
              {isCloudAuto && <CheckGlyph size={16} className="text-brand" />}
            </span>
            <span className="text-xs leading-relaxed text-ink-soft">
              بهترین کیفیت بازنویسی و تشخیص لحن؛ بدون نیاز به حساب یا کلید.
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              update({
                engine: 'offline',
                backend: 'rules',
                localModel: '',
              })
            }
            className={`glass-inset flex flex-col items-start gap-2 p-4 text-start transition-colors cursor-pointer ${
              isOfflineRules ? 'border-brand bg-highlight/60' : 'hover:border-brand/40'
            }`}
          >
            <span className="flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-extrabold text-ink">
                <CpuGlyph size={17} className="text-brand" />
                آفلاین سریع (قواعد فارسی)
              </span>
              {isOfflineRules && <CheckGlyph size={16} className="text-brand" />}
            </span>
            <span className="text-xs leading-relaxed text-ink-soft">
              اصلاح فوری نیم‌فاصله، حروف عربی، نشانه‌گذاری و ارقام بدون اینترنت.
            </span>
          </button>
        </div>
      </section>

      {/* Appearance */}
      <section className="space-y-3 border-t border-border pt-5">
        <h2 className="text-sm font-bold text-ink">ظاهر</h2>
        <div className="max-w-xs">
          <ThemeSwitcher />
        </div>
      </section>

      {/* Collapsed Advanced Settings (Keeps Power Features Out of the Way) */}
      <section className="space-y-4 border-t border-border pt-5">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between rounded-2xl border border-border bg-paper-deep px-4 py-3 text-sm font-bold text-ink transition-colors hover:border-brand/40 cursor-pointer"
        >
          <span>
            تنظیمات پیشرفته
            {isCustomOrByo && (
              <span className="mr-2 rounded-full bg-highlight px-2 py-0.5 text-[11px] font-bold text-brand">
                فعال
              </span>
            )}
          </span>
          <ChevronDownGlyph
            size={16}
            className={`transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
          />
        </button>

        {showAdvanced && (
          <div className="glass-inset space-y-5 p-4 sm:p-5">
            {/* Cloud Model Selector */}
            <div className="space-y-1.5">
              <label htmlFor="cf-model" className="block text-xs font-bold text-ink">
                مدل کلودفلر
              </label>
              <select
                id="cf-model"
                className="v-field text-sm"
                value={settings.model}
                onChange={(e) => update({ model: e.target.value, cloudflareModel: e.target.value })}
              >
                {CLOUDFLARE_MODEL_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Backend Mode */}
            <div className="space-y-1.5">
              <label htmlFor="backend-mode" className="block text-xs font-bold text-ink">
                مسیر اتصال
              </label>
              <select
                id="backend-mode"
                className="v-field text-sm"
                value={settings.backend ?? 'workersai'}
                onChange={(e) => {
                  const next = e.target.value
                  update({
                    backend: next,
                    engine: next === 'rules' ? 'offline' : 'online',
                  })
                }}
              >
                <option value="workersai">سرور پیش‌فرض ویراستار (کلودفلر)</option>
                <option value="byo-cloudflare">کلید شخصی کلودفلر</option>
                <option value="direct-gemini">کلید مستقیم Google Gemini</option>
                <option value="direct-groq">کلید مستقیم Groq</option>
                <option value="local-ollama">سرور محلی مک (oMLX / Ollama / LM Studio)</option>
                <option value="rules">فقط قواعد آفلاین</option>
              </select>
            </div>

            {settings.backend === 'byo-cloudflare' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="cf-account" className="block text-xs font-bold text-ink-soft">
                    Cloudflare Account ID
                  </label>
                  <input
                    id="cf-account"
                    dir="ltr"
                    className="v-field text-xs"
                    value={settings.cloudflareAccountId ?? ''}
                    onChange={(e) => update({ cloudflareAccountId: e.target.value.trim() })}
                    placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cf-token" className="block text-xs font-bold text-ink-soft">
                    API Token
                  </label>
                  <input
                    id="cf-token"
                    type="password"
                    dir="ltr"
                    className="v-field text-xs"
                    value={settings.cloudflareApiToken ?? ''}
                    onChange={(e) => update({ cloudflareApiToken: e.target.value.trim() })}
                    placeholder="cf_..."
                  />
                </div>
              </div>
            )}

            {settings.backend === 'direct-gemini' && (
              <div className="space-y-1">
                <label htmlFor="gemini-key" className="block text-xs font-bold text-ink-soft">
                  Gemini API Key
                </label>
                <input
                  id="gemini-key"
                  type="password"
                  dir="ltr"
                  className="v-field text-xs"
                  value={settings.geminiApiKey ?? ''}
                  onChange={(e) => update({ geminiApiKey: e.target.value.trim() })}
                  placeholder="AIza..."
                />
              </div>
            )}

            {settings.backend === 'direct-groq' && (
              <div className="space-y-1">
                <label htmlFor="groq-key" className="block text-xs font-bold text-ink-soft">
                  Groq API Key
                </label>
                <input
                  id="groq-key"
                  type="password"
                  dir="ltr"
                  className="v-field text-xs"
                  value={settings.groqApiKey ?? ''}
                  onChange={(e) => update({ groqApiKey: e.target.value.trim() })}
                  placeholder="gsk_..."
                />
              </div>
            )}

            {settings.backend === 'local-ollama' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="local-url" className="block text-xs font-bold text-ink-soft">
                    آدرس سرور محلی
                  </label>
                  <input
                    id="local-url"
                    dir="ltr"
                    className="v-field text-xs"
                    value={settings.customEndpoint ?? 'http://localhost:8000/v1'}
                    onChange={(e) => update({ customEndpoint: e.target.value.trim() })}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="local-model" className="block text-xs font-bold text-ink-soft">
                    نام مدل محلی
                  </label>
                  <input
                    id="local-model"
                    dir="ltr"
                    className="v-field text-xs"
                    value={settings.customModel ?? ''}
                    onChange={(e) => update({ customModel: e.target.value.trim() })}
                  />
                </div>
              </div>
            )}

            {/* Dictation Engine */}
            <div className="space-y-1.5 border-t border-border pt-4">
              <label htmlFor="dict-engine" className="block text-xs font-bold text-ink">
                موتور گفتار به متن (دیکته)
              </label>
              <select
                id="dict-engine"
                className="v-field text-sm"
                value={settings.dictationEngine ?? 'auto'}
                onChange={(e) =>
                  update({ dictationEngine: e.target.value as EngineSettings['dictationEngine'] })
                }
              >
                <option value="auto">خودکار هوشمند (ویسپر ابری / دستگاه)</option>
                <option value="device">گفتار زندهٔ دستگاه (fa-IR)</option>
                <option value="cloudflare-whisper">Cloudflare Whisper Large v3</option>
                <option value="whisper-offline">ویسپر آفلاین روی مرورگر</option>
              </select>
              <label className="mt-2 flex items-center gap-2 text-xs text-ink-soft cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.dictationAutoPolish)}
                  onChange={(e) => update({ dictationAutoPolish: e.target.checked })}
                />
                <span>پس از پایان صحبت، متن به‌طور خودکار ویرایش شود</span>
              </label>
            </div>

            <div className="border-t border-border pt-3">
              <button
                type="button"
                onClick={() => saveSettings(DEFAULT_SETTINGS)}
                className="text-xs font-semibold text-ink-soft hover:text-brand hover:underline cursor-pointer"
              >
                بازگرداندن به تنظیمات پیش‌فرض
              </button>
            </div>
          </div>
        )}
      </section>

      {/* About & More Apps by Morad */}
      <section className="space-y-3 border-t border-border pt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">دربارهٔ ویراستار</h2>
          <span className="text-xs text-ink-soft tabular-nums">Made by Morad</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {MORE_APPS.map((app) => (
            <a
              key={app.name}
              href={app.url}
              target="_blank"
              rel="noreferrer"
              className="glass-inset flex flex-col gap-0.5 px-3.5 py-2.5 transition-colors hover:border-brand/40"
            >
              <span className="text-xs font-bold text-ink">{app.name}</span>
              <span className="text-[11px] text-ink-soft">{app.desc}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  )
}
