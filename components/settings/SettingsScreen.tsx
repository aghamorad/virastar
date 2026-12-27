'use client'

import { useEffect, useState } from 'react'
import { useSettings } from '@/hooks/useSettings'
import {
  CLOUDFLARE_MODEL_PRESETS,
  DEFAULT_SETTINGS,
  HOSTED_ENDPOINT,
  type EngineSettings,
} from '@/domain/engine'
import {
  DEFAULT_WRITING_PREFS,
  readWritingPreferences,
  saveWritingPreferences,
  type WritingPreferences,
} from '@/domain/preferences'
import rawModels from '@/shared/models.json'
import { ThemeSwitcher } from '../ThemeSwitcher'
import { BenignMonsterMark } from '../BenignMonsterMark'
import { CheckGlyph, ChevronDownGlyph, CloseGlyph, CloudGlyph, CopyGlyph, CpuGlyph } from '../Glyphs'

interface LocalPersianModel {
  id: string
  name: string
  persianName: string
  params: string
  sizeApprox: string
  license: string
  recommended: boolean
  gated: boolean
  tagline: string
  hfRepo: string
  hfUrl: string
  ollamaCmd: string
  runnerHint: string
}

const LOCAL_CATALOG = rawModels as LocalPersianModel[]

const MORE_APPS = [
  { name: 'Housekeeper', desc: 'مدیریت فضای مک و پاک‌سازی امن', url: 'https://github.com/aghamorad/Housekeeper' },
  { name: 'Bookbind', desc: 'تبدیل فایل‌های صوتی به کتاب M4B', url: 'https://github.com/aghamorad/bookbind' },
  { name: 'MediaDock9', desc: 'پخش و مدیریت رسانه روی مک', url: 'https://github.com/aghamorad/MediaDock9' },
  { name: 'RouteSweep', desc: 'سنجش و انتخاب سریع‌ترین مسیر شبکه', url: 'https://github.com/aghamorad/routesweep' },
]

export function SettingsScreen() {
  const [settings, saveSettings] = useSettings()
  const [prefs, setPrefs] = useState<WritingPreferences>(DEFAULT_WRITING_PREFS)
  const [newTerm, setNewTerm] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showModels, setShowModels] = useState(false)
  const [mobileTab, setMobileTab] = useState<'engine' | 'glossary' | 'more'>('engine')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    setPrefs(readWritingPreferences())
  }, [])

  function update(patch: Partial<EngineSettings>) {
    saveSettings({ ...settings, ...patch })
    setSavedNotice(true)
    window.setTimeout(() => setSavedNotice(false), 1600)
  }

  function updatePrefs(patch: Partial<WritingPreferences>) {
    setPrefs((prev) => {
      const next = { ...prev, ...patch }
      saveWritingPreferences(next)
      return next
    })
    setSavedNotice(true)
    window.setTimeout(() => setSavedNotice(false), 1600)
  }

  function addGlossaryTerm() {
    const cleaned = newTerm.trim()
    if (!cleaned || prefs.glossary.includes(cleaned)) return
    updatePrefs({ glossary: [...prefs.glossary, cleaned] })
    setNewTerm('')
  }

  async function copyModelCmd(model: LocalPersianModel) {
    try {
      await navigator.clipboard.writeText(model.ollamaCmd)
      setCopiedId(model.id)
      window.setTimeout(() => setCopiedId(null), 1800)
    } catch {
      /* ignore */
    }
  }

  const isCloudAuto =
    settings.engine === 'online' &&
    (settings.backend === 'workersai' || !settings.backend)
  const isOfflineRules =
    settings.engine === 'offline' && settings.backend === 'rules'
  const isCustomOrByo = !isCloudAuto && !isOfflineRules

  const selectedLocal =
    LOCAL_CATALOG.find((m) => m.id === prefs.preferredLocalModelId) ?? LOCAL_CATALOG[0]

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col gap-3 lg:block lg:h-auto lg:space-y-6">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-3 lg:pb-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            تنظیمات
          </h1>
          <p className="mt-0.5 hidden text-xs text-ink-soft sm:text-sm lg:block">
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

      {/* Mobile Sub-Tabs (Zero Scroll) */}
      <div className="grid shrink-0 grid-cols-3 gap-1 rounded-full border border-border bg-paper-deep p-1 lg:hidden">
        {(
          [
            ['engine', 'موتور'],
            ['glossary', 'واژه‌نامه'],
            ['more', 'ظاهر و درباره'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobileTab(id)}
            className={`min-h-[38px] rounded-full text-xs font-bold transition-colors cursor-pointer ${
              mobileTab === id ? 'bg-brand text-on-brand' : 'text-ink-soft'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Primary Simple Choice */}
      <section className={`space-y-2 lg:block lg:space-y-3 ${mobileTab === 'engine' ? 'block' : 'hidden'}`} aria-label="حالت ویرایش">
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

      {/* Personal Glossary */}
      <section className={`space-y-3 border-t border-border pt-4 lg:block lg:pt-5 ${mobileTab === 'glossary' ? 'block border-t-0 pt-0 lg:border-t lg:pt-5' : 'hidden'}`}>
        <div>
          <h2 className="text-sm font-bold text-ink">واژه‌نامهٔ من (واژه‌های قفل‌شده)</h2>
          <p className="mt-0.5 text-xs text-ink-soft">
            نام‌های خاص، اصطلاحات علمی یا املاهایی را که نباید تغییر کنند اضافه کنید.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            className="v-field flex-1 text-sm"
            value={newTerm}
            onChange={(e) => setNewTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addGlossaryTerm()
              }
            }}
            placeholder="مثلاً: حافظ، فردوسی، شیراز…"
          />
          <button type="button" onClick={addGlossaryTerm} className="v-btn-ghost shrink-0">
            افزودن
          </button>
        </div>
        {prefs.glossary.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {prefs.glossary.map((term) => (
              <span
                key={term}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-highlight px-3 py-1 text-xs font-semibold text-ink"
              >
                <span>{term}</span>
                <button
                  type="button"
                  onClick={() => updatePrefs({ glossary: prefs.glossary.filter((t) => t !== term) })}
                  className="text-ink-soft hover:text-ink cursor-pointer"
                  aria-label={`حذف ${term}`}
                >
                  <CloseGlyph size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Local Persian Model Catalog (Base: IbnSina 3B + Downloadable Alternatives) */}
      <section className={`space-y-2 border-t border-border pt-3 lg:block lg:space-y-3 lg:pt-5 ${mobileTab === 'engine' ? 'block' : 'hidden'}`}>
        <button
          type="button"
          onClick={() => setShowModels((v) => !v)}
          aria-expanded={showModels}
          className="flex w-full items-center justify-between rounded-2xl border border-border bg-paper-deep px-4 py-3 text-sm font-bold text-ink transition-colors hover:border-brand/40 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span>مدل‌های محلی فارسی</span>
            <span className="rounded-full bg-highlight px-2.5 py-0.5 text-[11px] font-bold text-brand">
              پایه: {selectedLocal.name}
            </span>
          </span>
          <ChevronDownGlyph
            size={16}
            className={`transition-transform ${showModels ? 'rotate-180' : ''}`}
          />
        </button>

        {showModels && (
          <div className="space-y-2.5">
            {LOCAL_CATALOG.map((model) => {
              const selected = model.id === prefs.preferredLocalModelId
              return (
                <div
                  key={model.id}
                  className={`glass-inset space-y-2 p-4 ${selected ? 'border-brand bg-highlight/45' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-extrabold text-ink">{model.persianName}</span>
                      <span className="mr-2 text-[11px] text-ink-soft tabular-nums">
                        {model.params} · {model.sizeApprox} · {model.license}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        updatePrefs({ preferredLocalModelId: model.id })
                        update({ customModel: model.id })
                      }}
                      className={`v-chip min-h-[32px] px-3 text-xs ${selected ? 'v-chip-active' : ''}`}
                    >
                      {selected ? 'مدل پایهٔ فعال' : 'انتخاب به‌عنوان پایه'}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-soft">{model.tagline}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void copyModelCmd(model)}
                      className="v-btn-ghost min-h-[32px] px-3 py-1 text-xs"
                    >
                      {copiedId === model.id ? <CheckGlyph size={12} /> : <CopyGlyph size={12} />}
                      <span>{copiedId === model.id ? 'دستور کپی شد' : 'کپی دستور دانلود'}</span>
                    </button>
                    <a
                      href={model.hfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-brand hover:underline"
                    >
                      صفحهٔ Hugging Face ←
                    </a>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Appearance */}
      <section className={`space-y-3 border-t border-border pt-4 lg:block lg:pt-5 ${mobileTab === 'more' ? 'block border-t-0 pt-0 lg:border-t lg:pt-5' : 'hidden'}`}>
        <h2 className="text-sm font-bold text-ink">ظاهر</h2>
        <div className="max-w-xs">
          <ThemeSwitcher />
        </div>
      </section>

      {/* Collapsed Advanced Settings */}
      <section className={`space-y-2 border-t border-border pt-3 lg:block lg:space-y-4 lg:pt-5 ${mobileTab === 'engine' ? 'block' : 'hidden'}`}>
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
                    value={settings.customModel ?? prefs.preferredLocalModelId}
                    onChange={(e) => update({ customModel: e.target.value.trim() })}
                  />
                </div>
              </div>
            )}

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
                <option value="auto">خودکار (مطابق موتور نوشتن)</option>
                <option value="device">گفتار زندهٔ سیستم یا مرورگر (ممکن است آنلاین باشد)</option>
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
      <section className={`space-y-3 border-t border-border pt-4 lg:block lg:pt-5 ${mobileTab === 'more' ? 'block' : 'hidden'}`}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">دربارهٔ ویراستار</h2>
          <BenignMonsterMark className="text-ink-soft opacity-45" />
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
