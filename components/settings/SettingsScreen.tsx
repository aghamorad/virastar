'use client'

import { useEffect, useState } from 'react'
import { THEMES } from '@/domain/themes'
import {
  playTactileSound,
  isAudioFeedbackEnabled,
  setAudioFeedbackEnabled,
} from '@/domain/audioFeedback'
import {
  CLOUDFLARE_MODEL_PRESETS,
  HOSTED_ENDPOINT,
  MODEL_OPTIONS,
  modelChoiceFromSettings,
  settingsForModelChoice,
  type EngineSettings,
} from '@/domain/engine'
import {
  downloadModel,
  removeModel,
  restoreModel,
  wasModelInstalled,
  type LocalModelId,
  type ModelStatus,
} from '@/domain/engines/browser'
import {
  OFFLINE_WHISPER_SIZE_MB,
  downloadOfflineWhisper,
  removeOfflineWhisper,
  wasOfflineWhisperInstalled,
  type DictationEngineId,
} from '@/domain/engines/speech'
import { useModelStatus } from '@/hooks/useModelStatus'
import { useWhisperStatus } from '@/hooks/useWhisperStatus'
import { useSettings } from '@/hooks/useSettings'
import { applyTheme, useActiveTheme } from '@/hooks/useActiveTheme'
import { useUpdate } from '@/hooks/useUpdate'
import { APP_VERSION, DOWNLOAD, faVersion } from '@/domain/updates'
import {
  getNativeKeyboardStatus,
  openNativeKeyboardSettings,
  showAndroidKeyboardPicker,
} from '@/services/nativeBridge'
import { Star } from '../Star'
import {
  CheckGlyph,
  CloudGlyph,
  CpuGlyph,
  DownloadGlyph,
  ExternalLinkGlyph,
  KeyboardGlyph,
  MicGlyph,
  PasteGlyph,
  PhoneGlyph,
  SpeakerGlyph,
} from '../Glyphs'

function faNum(n: number): string {
  return n.toLocaleString('fa-IR')
}

export function SettingsScreen() {
  const active = useActiveTheme()
  const model = useModelStatus()
  const whisper = useWhisperStatus()
  const { newer, checked } = useUpdate()
  const [settings, saveSettings] = useSettings()
  const option = MODEL_OPTIONS.find((o) => o.id === modelChoiceFromSettings(settings)) ?? MODEL_OPTIONS[0]
  const localId = option.localModel

  const [audioEnabled, setAudioEnabled] = useState(false)
  const [keyboardTab, setKeyboardTab] = useState<'android' | 'ios'>('android')
  const [nativeKbd, setNativeKbd] = useState<{
    platform: 'ios' | 'android' | 'web'
    keyboardEnabled: boolean
    keyboardSelected: boolean
  }>({ platform: 'web', keyboardEnabled: false, keyboardSelected: false })

  const [testStatus, setTestStatus] = useState<{
    type: 'cloudflare' | 'gemini' | 'groq' | 'worker' | 'local'
    state: 'testing' | 'success' | 'error'
    message: string
  } | null>(null)

  useEffect(() => {
    if (localId) restoreModel(localId)
  }, [localId])

  useEffect(() => {
    setAudioEnabled(isAudioFeedbackEnabled())
    void getNativeKeyboardStatus().then((info) => {
      setNativeKbd(info)
      if (info.platform === 'ios') setKeyboardTab('ios')
      if (info.platform === 'android') setKeyboardTab('android')
    })
  }, [])

  function handleChoiceChange(value: string) {
    saveSettings(settingsForModelChoice(value, settings))
    setTestStatus(null)
  }

  function toggleAudio() {
    const next = !audioEnabled
    setAudioEnabled(next)
    setAudioFeedbackEnabled(next)
    if (next) playTactileSound(active, 'special')
  }

  async function pasteFromClipboard(onPaste: (text: string) => void) {
    try {
      const text = await navigator.clipboard.readText()
      if (text && text.trim()) onPaste(text.trim())
    } catch {
      /* clipboard denied */
    }
  }

  async function testCloudflareCredentials(accountId: string, apiToken: string) {
    if (!accountId.trim() || !apiToken.trim()) return
    setTestStatus({
      type: 'cloudflare',
      state: 'testing',
      message: 'در حال آزمایش اتصال با کلید اختصاصی کلودفلر…',
    })
    try {
      const res = await fetch(HOSTED_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CF-Account-Id': accountId.trim(),
          'X-CF-Api-Token': apiToken.trim(),
        },
        body: JSON.stringify({
          model: settings.cloudflareModel || '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
          stream: false,
          messages: [
            { role: 'system', content: 'فقط بنویس: متصل شد.' },
            { role: 'user', content: 'تست' },
          ],
        }),
      })
      if (res.ok) {
        setTestStatus({
          type: 'cloudflare',
          state: 'success',
          message: 'اتصال با حساب کلودفلر شما برقرار شد! ویرایش و دیکتهٔ فارسی با سهمیهٔ شخصی شما فعال است.',
        })
      } else {
        setTestStatus({
          type: 'cloudflare',
          state: 'error',
          message: `کلودفلر این کلید یا شناسهٔ حساب را نپذیرفت (کد ${faNum(res.status)}). لطفاً مطمئن شوید مجوز Workers AI روی توکن فعال باشد.`,
        })
      }
    } catch {
      setTestStatus({
        type: 'cloudflare',
        state: 'error',
        message: 'اتصال به سرور ممکن نشد؛ اینترنت خود را بررسی کنید.',
      })
    }
  }

  async function testGeminiKey(key: string) {
    if (!key.trim()) return
    setTestStatus({ type: 'gemini', state: 'testing', message: 'در حال بررسی کلید گوگل جمینی…' })
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key.trim())}`,
      )
      if (res.ok) {
        setTestStatus({
          type: 'gemini',
          state: 'success',
          message: 'کلید گوگل جمینی معتبر است و آمادهٔ ویرایش و تبدیل گفتار فارسی می‌باشد.',
        })
      } else {
        setTestStatus({
          type: 'gemini',
          state: 'error',
          message: `کلید گوگل پذیرفته نشد (کد ${faNum(res.status)}). لطفاً کد کلید را دوباره بررسی کنید.`,
        })
      }
    } catch {
      setTestStatus({
        type: 'gemini',
        state: 'error',
        message: 'دسترسی به سرور گوگل برقرار نشد؛ اتصال اینترنت را بررسی کنید.',
      })
    }
  }

  async function testGroqKey(key: string) {
    if (!key.trim()) return
    setTestStatus({ type: 'groq', state: 'testing', message: 'در حال بررسی کلید Groq…' })
    try {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${key.trim()}` },
      })
      if (res.ok) {
        setTestStatus({
          type: 'groq',
          state: 'success',
          message: 'کلید Groq معتبر است! ویرایش سریع و گفتار به متن Whisper فعال شد.',
        })
      } else {
        setTestStatus({
          type: 'groq',
          state: 'error',
          message: `کلید Groq پذیرفته نشد (کد ${faNum(res.status)}).`,
        })
      }
    } catch {
      setTestStatus({
        type: 'groq',
        state: 'error',
        message: 'دسترسی به سرور Groq ممکن نشد؛ اتصال اینترنت را بررسی کنید.',
      })
    }
  }

  async function testWorkerUrl(url: string) {
    const ep = url.trim().replace(/\/+$/, '')
    if (!ep) return
    setTestStatus({ type: 'worker', state: 'testing', message: 'در حال بررسی سرور اختصاصی کلودفلر…' })
    try {
      const res = await fetch(`${ep}/health`).catch(() => null)
      if (res && res.ok) {
        setTestStatus({
          type: 'worker',
          state: 'success',
          message: 'سرور اختصاصی کلودفلر شما سالم و آمادهٔ ویرایش و گفتار به متن است.',
        })
        return
      }
      const opt = await fetch(ep, { method: 'OPTIONS' }).catch(() => null)
      if (opt && opt.status < 500) {
        setTestStatus({
          type: 'worker',
          state: 'success',
          message: 'اتصال به سرور کلودفلر برقرار شد و آمادهٔ کار است.',
        })
      } else {
        setTestStatus({
          type: 'worker',
          state: 'error',
          message: 'پاسخی از این آدرس دریافت نشد؛ لطفاً نشانی سرور را بررسی کنید.',
        })
      }
    } catch {
      setTestStatus({
        type: 'worker',
        state: 'error',
        message: 'خطا در برقراری ارتباط با آدرس واردشده.',
      })
    }
  }

  async function testLocalServer(endpoint: string) {
    const ep = endpoint.trim().replace(/\/+$/, '')
    if (!ep) return
    setTestStatus({ type: 'local', state: 'testing', message: 'در حال بررسی سرور محلی روی دستگاه…' })
    try {
      const res = await fetch(`${ep}/models`)
      if (res.ok) {
        setTestStatus({
          type: 'local',
          state: 'success',
          message: 'سرور محلی (oMLX / Ollama / LM Studio) در دسترس و آماده است.',
        })
      } else {
        setTestStatus({
          type: 'local',
          state: 'error',
          message: `سرور محلی پاسخ ${faNum(res.status)} داد.`,
        })
      }
    } catch {
      setTestStatus({
        type: 'local',
        state: 'error',
        message: 'سرور محلی روی این پورت پاسخ نداد؛ مطمئن شوید برنامهٔ oMLX یا Ollama روشن باشد.',
      })
    }
  }

  const whisperInstalled = wasOfflineWhisperInstalled()

  return (
    <div className="mx-auto max-w-4xl space-y-10 pb-10">
      <header className="space-y-1.5 border-b border-border pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          تنظیمات ویراستار
        </h1>
        <p className="max-w-2xl text-sm text-ink-soft">
          انتخاب موتور کلودفلر یا کلید شخصی، تنظیمات گفتار به متن فارسی، راه‌اندازی کیبورد اندروید و آیفون، مدل‌های آفلاین و پوسته‌های شیشه‌ای.
        </p>
      </header>

      {/* 1. AI Engine & Cloudflare Setup */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <CloudGlyph size={20} className="text-brand" />
          <h2 className="text-lg font-extrabold text-ink">موتور هوش مصنوعی و کلودفلر</h2>
        </div>

        <div className="glass-inset space-y-4 p-5">
          <div className="space-y-2">
            <label htmlFor="model-choice" className="block text-sm font-bold text-ink">
              شیوهٔ پردازش متن
            </label>
            <select
              id="model-choice"
              value={option.id}
              onChange={(e) => handleChoiceChange(e.target.value)}
              className="v-field cursor-pointer text-sm font-semibold"
            >
              {MODEL_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="text-xs leading-relaxed text-ink-soft">{option.description}</p>
          </div>

          {/* Cloudflare Model Sub-Picker (for Hosted Cloudflare & BYO Cloudflare) */}
          {(option.id === 'online-cloudflare' ||
            option.id === 'byo-cloudflare' ||
            option.id === 'custom-worker') && (
            <div className="space-y-2 border-t border-border pt-4">
              <label htmlFor="cf-model-choice" className="block text-xs font-bold text-ink">
                مدل انتخابی روی Cloudflare Workers AI
              </label>
              <select
                id="cf-model-choice"
                value={settings.cloudflareModel || '@cf/meta/llama-3.3-70b-instruct-fp8-fast'}
                onChange={(e) =>
                  saveSettings({
                    ...settings,
                    cloudflareModel: e.target.value,
                    model: e.target.value,
                  })
                }
                className="v-field cursor-pointer text-sm font-semibold"
              >
                {CLOUDFLARE_MODEL_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-ink-soft">
                {CLOUDFLARE_MODEL_PRESETS.find(
                  (m) => m.id === (settings.cloudflareModel || '@cf/meta/llama-3.3-70b-instruct-fp8-fast'),
                )?.note}
              </p>
            </div>
          )}
        </div>

        {/* BYO Cloudflare Account ID + API Token (75-Year-Old Rule Guide) */}
        {option.id === 'byo-cloudflare' && (
          <div className="glass-inset space-y-4 border-brand/30 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-ink">
                ورود کلید رایگان Cloudflare شما (مثل کارت کتابخانهٔ شخصی)
              </h3>
              <span className="rounded-full bg-highlight px-3 py-1 text-xs font-bold text-brand">
                ۱۰٬۰۰۰ واحد رایگان در روز
              </span>
            </div>

            <p className="text-xs leading-relaxed text-ink-soft">
              حساب رایگان کلودفلر به هر کاربر سهمیهٔ روزانهٔ مستقل برای هوش مصنوعی (Gemma 4 / Llama 3.3 و تبدیل گفتار فارسی Whisper) می‌دهد. کلید شما فقط در حافظهٔ همین دستگاه نگه داشته می‌شود.
            </p>

            <a
              href="https://dash.cloudflare.com/profile/api-tokens"
              target="_blank"
              rel="noreferrer"
              className="v-btn-primary w-full text-sm"
            >
              <ExternalLinkGlyph size={16} />
              <span>۱. باز کردن صفحهٔ ساخت کلید رایگان کلودفلر</span>
            </a>

            <ol className="space-y-1.5 rounded-2xl bg-surface p-4 text-xs leading-relaxed text-ink-soft">
              <li>
                <strong className="text-ink">گام ۱:</strong> با ایمیل وارد حساب رایگان کلودفلر شوید و روی دکمهٔ <strong className="text-ink">Create Token</strong> بزنید.
              </li>
              <li>
                <strong className="text-ink">گام ۲:</strong> از پایین صفحه <strong className="text-ink">Create Custom Token</strong> را بزنید، در بخش Permissions گزینهٔ <strong className="text-ink">Account → Workers AI → Read</strong> را انتخاب کنید و کلید ساخته‌شده را کپی کنید.
              </li>
              <li>
                <strong className="text-ink">گام ۳:</strong> شناسهٔ حساب (<strong className="text-ink">Account ID</strong> — کد ۳۲ رقمی در نوار کناری داشبورد کلودفلر یا آدرس مرورگر) را هم کپی کنید.
              </li>
              <li>
                <strong className="text-ink">گام ۴:</strong> هر دو را با دکمهٔ «چسباندن» در کادرهای زیر بگذارید و «آزمایش اتصال» را بزنید.
              </li>
            </ol>

            <div className="space-y-3">
              <div>
                <label htmlFor="cf-account-id" className="mb-1.5 block text-xs font-bold text-ink">
                  شناسهٔ حساب کلودفلر (Account ID)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="cf-account-id"
                    type="text"
                    dir="ltr"
                    placeholder="e.g. 9f3c...a1b2"
                    value={settings.cloudflareAccountId ?? ''}
                    onChange={(e) => {
                      saveSettings({ ...settings, cloudflareAccountId: e.target.value.trim() })
                      setTestStatus(null)
                    }}
                    className="v-field flex-1 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void pasteFromClipboard((val) =>
                        saveSettings({ ...settings, cloudflareAccountId: val }),
                      )
                    }
                    className="v-btn-ghost px-4 text-xs whitespace-nowrap"
                  >
                    <PasteGlyph size={14} />
                    <span>چسباندن</span>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="cf-api-token" className="mb-1.5 block text-xs font-bold text-ink">
                  توکن Workers AI کلودفلر (API Token)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="cf-api-token"
                    type="password"
                    dir="ltr"
                    placeholder="کلید کپی‌شده از کلودفلر…"
                    value={settings.cloudflareApiToken ?? ''}
                    onChange={(e) => {
                      saveSettings({ ...settings, cloudflareApiToken: e.target.value.trim() })
                      setTestStatus(null)
                    }}
                    className="v-field flex-1 font-mono text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void pasteFromClipboard((val) => {
                          saveSettings({ ...settings, cloudflareApiToken: val })
                          if (settings.cloudflareAccountId) {
                            void testCloudflareCredentials(settings.cloudflareAccountId, val)
                          }
                        })
                      }
                      className="v-btn-ghost px-4 text-xs whitespace-nowrap"
                    >
                      <PasteGlyph size={14} />
                      <span>چسباندن</span>
                    </button>
                    <button
                      type="button"
                      disabled={!settings.cloudflareAccountId || !settings.cloudflareApiToken}
                      onClick={() =>
                        void testCloudflareCredentials(
                          settings.cloudflareAccountId ?? '',
                          settings.cloudflareApiToken ?? '',
                        )
                      }
                      className="v-btn-primary px-4 text-xs whitespace-nowrap"
                    >
                      آزمایش اتصال
                    </button>
                  </div>
                </div>
              </div>

              {testStatus?.type === 'cloudflare' && <StatusBanner status={testStatus} />}
            </div>
          </div>
        )}

        {/* 1-Click Custom Cloudflare Worker */}
        {option.id === 'custom-worker' && (
          <div className="glass-inset space-y-4 p-5">
            <h3 className="text-base font-bold text-ink">
              سرور اختصاصی Cloudflare Worker شما (ساخت با ۱ کلیک)
            </h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              یک شعبهٔ شخصی و رایگان از سرور ویراستار روی حساب کلودفلر خودتان بسازید و نشانی آن را اینجا وارد کنید.
            </p>
            <a
              href="https://deploy.workers.cloudflare.com/?url=https://github.com/aghamorad/virastar/tree/main/worker"
              target="_blank"
              rel="noreferrer"
              className="v-btn-primary w-full text-sm"
            >
              <ExternalLinkGlyph size={16} />
              <span>ساخت خودکار سرور در Cloudflare</span>
            </a>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="custom-worker-url" className="text-xs font-bold text-ink">
                  آدرس سرور اختصاصی شما
                </label>
                {settings.endpoint !== HOSTED_ENDPOINT && (
                  <button
                    type="button"
                    onClick={() => {
                      saveSettings({ ...settings, endpoint: HOSTED_ENDPOINT })
                      setTestStatus(null)
                    }}
                    className="text-xs font-bold text-brand hover:underline cursor-pointer"
                  >
                    بازگشت به سرور پیش‌فرض
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="custom-worker-url"
                  type="url"
                  dir="ltr"
                  placeholder="https://virastar-edit.yourname.workers.dev"
                  value={settings.endpoint}
                  onChange={(e) => {
                    saveSettings({ ...settings, endpoint: e.target.value.trim() })
                    setTestStatus(null)
                  }}
                  className="v-field flex-1 font-mono text-xs"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void pasteFromClipboard((val) => {
                        saveSettings({ ...settings, endpoint: val })
                        void testWorkerUrl(val)
                      })
                    }
                    className="v-btn-ghost px-3.5 text-xs"
                  >
                    <PasteGlyph size={14} />
                    <span>چسباندن</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void testWorkerUrl(settings.endpoint)}
                    className="v-btn-primary px-4 text-xs"
                  >
                    آزمایش
                  </button>
                </div>
              </div>
              {testStatus?.type === 'worker' && <StatusBanner status={testStatus} />}
            </div>
          </div>
        )}

        {/* Direct Gemini API Key */}
        {option.id === 'direct-gemini' && (
          <div className="glass-inset space-y-4 p-5">
            <h3 className="text-base font-bold text-ink">کلید رایگان Google Gemini API</h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              با کلید رایگان Google AI Studio می‌توانید روزانه تا ۱۵۰۰ ویرایش و تبدیل گفتار فارسی انجام دهید.
            </p>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="v-btn-primary w-full text-sm"
            >
              <ExternalLinkGlyph size={16} />
              <span>باز کردن صفحهٔ دریافت کلید گوگل</span>
            </a>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="gemini-key"
                type="password"
                dir="ltr"
                placeholder="AIzaSy..."
                value={settings.geminiApiKey ?? ''}
                onChange={(e) => {
                  saveSettings({ ...settings, geminiApiKey: e.target.value.trim() })
                  setTestStatus(null)
                }}
                className="v-field flex-1 font-mono text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void pasteFromClipboard((val) => {
                      saveSettings({ ...settings, geminiApiKey: val })
                      void testGeminiKey(val)
                    })
                  }
                  className="v-btn-ghost px-3.5 text-xs"
                >
                  <PasteGlyph size={14} />
                  <span>چسباندن</span>
                </button>
                <button
                  type="button"
                  disabled={!settings.geminiApiKey}
                  onClick={() => void testGeminiKey(settings.geminiApiKey ?? '')}
                  className="v-btn-primary px-4 text-xs"
                >
                  آزمایش
                </button>
              </div>
            </div>
            {testStatus?.type === 'gemini' && <StatusBanner status={testStatus} />}
          </div>
        )}

        {/* Direct Groq API Key */}
        {option.id === 'direct-groq' && (
          <div className="glass-inset space-y-4 p-5">
            <h3 className="text-base font-bold text-ink">کلید رایگان Groq (فوق‌سریع)</h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              Groq مدل‌های Llama 3.3 70B و Whisper Large v3 Turbo را با سرعت بسیار بالا اجرا می‌کند.
            </p>
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noreferrer"
              className="v-btn-primary w-full text-sm"
            >
              <ExternalLinkGlyph size={16} />
              <span>دریافت کلید رایگان Groq</span>
            </a>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="groq-key"
                type="password"
                dir="ltr"
                placeholder="gsk_..."
                value={settings.groqApiKey ?? ''}
                onChange={(e) => {
                  saveSettings({ ...settings, groqApiKey: e.target.value.trim() })
                  setTestStatus(null)
                }}
                className="v-field flex-1 font-mono text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void pasteFromClipboard((val) => {
                      saveSettings({ ...settings, groqApiKey: val })
                      void testGroqKey(val)
                    })
                  }
                  className="v-btn-ghost px-3.5 text-xs"
                >
                  <PasteGlyph size={14} />
                  <span>چسباندن</span>
                </button>
                <button
                  type="button"
                  disabled={!settings.groqApiKey}
                  onClick={() => void testGroqKey(settings.groqApiKey ?? '')}
                  className="v-btn-primary px-4 text-xs"
                >
                  آزمایش
                </button>
              </div>
            </div>
            {testStatus?.type === 'groq' && <StatusBanner status={testStatus} />}
          </div>
        )}

        {/* Local Mac / Desktop Server (oMLX / Ollama / LM Studio) */}
        {option.id === 'local-ollama' && (
          <div className="glass-inset space-y-4 p-5">
            <h3 className="text-base font-bold text-ink">
              اتصال به مدل محلی روی مک یا کامپیوتر
            </h3>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'oMLX (مک Apple Silicon)', ep: 'http://localhost:8000/v1', model: 'Qwen3.8-27B-4bit' },
                { label: 'Ollama (gemma3:4b)', ep: 'http://localhost:11434/v1', model: 'gemma3:4b' },
                { label: 'LM Studio', ep: 'http://localhost:1234/v1', model: 'gemma-3-4b-it' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    saveSettings({
                      ...settings,
                      customEndpoint: preset.ep,
                      customModel: preset.model,
                    })
                  }
                  className="v-chip text-xs"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="local-ep" className="mb-1 block text-xs font-bold text-ink">
                  آدرس سرور محلی
                </label>
                <input
                  id="local-ep"
                  type="text"
                  dir="ltr"
                  value={settings.customEndpoint ?? 'http://localhost:8000/v1'}
                  onChange={(e) => saveSettings({ ...settings, customEndpoint: e.target.value.trim() })}
                  className="v-field font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="local-model-name" className="mb-1 block text-xs font-bold text-ink">
                  نام مدل
                </label>
                <input
                  id="local-model-name"
                  type="text"
                  dir="ltr"
                  value={settings.customModel ?? 'Qwen3.8-27B-4bit'}
                  onChange={(e) => saveSettings({ ...settings, customModel: e.target.value.trim() })}
                  className="v-field font-mono text-xs"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => void testLocalServer(settings.customEndpoint ?? '')}
              className="v-btn-primary text-xs"
            >
              آزمایش اتصال سرور محلی
            </button>
            {testStatus?.type === 'local' && <StatusBanner status={testStatus} />}
          </div>
        )}
      </section>

      {/* 2. Persian Dictation Settings */}
      <section id="dictation" className="space-y-4 scroll-mt-6">
        <div className="flex items-center gap-2.5">
          <MicGlyph size={20} className="text-brand" />
          <h2 className="text-lg font-extrabold text-ink">تنظیمات گفتار به متن فارسی (دیکته)</h2>
        </div>

        <div className="glass-inset space-y-5 p-5">
          <div className="space-y-2">
            <label htmlFor="dictation-engine" className="block text-sm font-bold text-ink">
              مدل تشخیص گفتار فارسی
            </label>
            <select
              id="dictation-engine"
              value={settings.dictationEngine ?? 'auto'}
              onChange={(e) =>
                saveSettings({
                  ...settings,
                  dictationEngine: e.target.value as DictationEngineId,
                })
              }
              className="v-field cursor-pointer text-sm font-semibold"
            >
              <option value="auto">
                خودکار هوشمند (پیشنهادی — ویسپر کلودفلر یا گفتار زندهٔ دستگاه)
              </option>
              <option value="whisper-cloud">
                ویسپر ابری کلودفلر — Whisper Large v3 Turbo (دقیق‌ترین فارسی)
              </option>
              <option value="device">
                گفتار زندهٔ دستگاه — آیفون، اندروید و مرورگر (نمایش هم‌زمان کلمه‌ها)
              </option>
              <option value="whisper-offline">
                ویسپر آفلاین روی دستگاه — Whisper Small ({faNum(OFFLINE_WHISPER_SIZE_MB)} مگابایت، بدون اینترنت)
              </option>
              <option value="gemini-audio">
                گوگل جمینی صوتی (عالی برای فارسی محاوره‌ای — با کلید جمینی یا سرور)
              </option>
              <option value="groq-whisper">
                Groq Whisper Large v3 Turbo (بسیار سریع — با کلید Groq)
              </option>
            </select>
            <p className="text-xs leading-relaxed text-ink-soft">
              «ویسپر ابری کلودفلر» روی همهٔ گوشی‌ها و مرورگرها بدون نیاز به تنظیم کار می‌کند و فارسی محاوره‌ای و رسمی را بسیار دقیق می‌فهمد. اگر می‌خواهید بدون اینترنت دیکته بگویید، «ویسپر آفلاین» یا «گفتار زندهٔ دستگاه» را برگزینید.
            </p>
          </div>

          {/* Offline Whisper Download Control */}
          {(settings.dictationEngine === 'whisper-offline' || whisperInstalled) && (
            <div className="space-y-2.5 rounded-2xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink">
                    مدل آفلاین گفتار فارسی (Whisper Small)
                  </p>
                  <p className="text-xs text-ink-soft">
                    حدود {faNum(OFFLINE_WHISPER_SIZE_MB)} مگابایت یک‌بار در حافظهٔ دستگاه ذخیره می‌شود؛ پس از آن گفتار به متن بدون اینترنت کار می‌کند.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {whisperInstalled && (
                    <button
                      type="button"
                      onClick={() => void removeOfflineWhisper()}
                      className="v-btn-ghost min-h-[38px] px-3 text-xs text-brand"
                    >
                      حذف مدل
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={whisper.state === 'downloading'}
                    onClick={() => void downloadOfflineWhisper()}
                    className="v-btn-primary min-h-[38px] px-4 text-xs"
                  >
                    <DownloadGlyph size={14} />
                    <span>
                      {whisper.state === 'downloading'
                        ? `در حال دانلود (${faNum(whisper.progress)}٪)`
                        : whisperInstalled
                        ? 'آمادهٔ استفاده'
                        : 'دانلود مدل گفتار آفلاین'}
                    </span>
                  </button>
                </div>
              </div>

              {whisper.state === 'downloading' && (
                <div className="h-2 overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className="h-full bg-brand transition-[width] duration-200"
                    style={{ width: `${whisper.progress}%` }}
                  />
                </div>
              )}
              {whisper.state === 'error' && whisper.error && (
                <p className="text-xs text-brand">{whisper.error}</p>
              )}
            </div>
          )}

          {/* Language & Dictation Behavior Toggles */}
          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
            <label className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-xs font-bold text-ink">اصلاح خودکار نیم‌فاصله و نقطه‌گذاری</span>
                <span className="block text-[11px] text-ink-soft">متن گفته‌شده بلافاصله مرتب و خوانا می‌شود</span>
              </div>
              <input
                type="checkbox"
                checked={settings.dictationAutoNormalize !== false}
                onChange={(e) =>
                  saveSettings({ ...settings, dictationAutoNormalize: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-brand"
              />
            </label>

            <label className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-xs font-bold text-ink">ویرایش خودکار پس از پایان گفتار</span>
                <span className="block text-[11px] text-ink-soft">بلافاصله به سبک انتخابی بازنویسی می‌کند</span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(settings.dictationAutoPolish)}
                onChange={(e) =>
                  saveSettings({ ...settings, dictationAutoPolish: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-brand"
              />
            </label>
          </div>
        </div>
      </section>

      {/* 3. Mobile System Keyboard (Android IME + iOS Extension) */}
      <section id="keyboard" className="space-y-4 scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KeyboardGlyph size={20} className="text-brand" />
            <h2 className="text-lg font-extrabold text-ink">کیبورد هوشمند موبایل (اندروید و آیفون)</h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setKeyboardTab('android')}
              className={`v-chip min-h-[38px] text-xs ${keyboardTab === 'android' ? 'v-chip-active' : ''}`}
            >
              <PhoneGlyph size={14} />
              <span>اندروید</span>
            </button>
            <button
              type="button"
              onClick={() => setKeyboardTab('ios')}
              className={`v-chip min-h-[38px] text-xs ${keyboardTab === 'ios' ? 'v-chip-active' : ''}`}
            >
              <PhoneGlyph size={14} />
              <span>آیفون و آیپد</span>
            </button>
          </div>
        </div>

        <div className="glass-inset space-y-4 p-5">
          <p className="text-xs leading-relaxed text-ink-soft sm:text-sm">
            با کیبورد سیستم‌عامل ویراستار می‌توانید مستقیم داخل <strong className="text-ink">واتس‌اپ، تلگرام، اینستاگرام، ایمیل و یادداشت‌ها</strong> بنویسید. روی دکمهٔ <strong className="text-brand">«لحن ▾»</strong> بالای کیبورد بزنید تا جعبهٔ انتخاب ۱۳ سبک باز شود، سپس با یک لمس روی <strong className="text-brand">«ویرایش»</strong> متن همان‌جا بازنویسی می‌شود (و با دکمهٔ «بازگردانی» همیشه می‌توانید متن قبلی را برگردانید).
          </p>

          {keyboardTab === 'android' ? (
            <div className="space-y-3">
              {nativeKbd.platform === 'android' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openNativeKeyboardSettings()}
                    className="v-btn-primary text-xs"
                  >
                    ۱. فعال‌سازی کیبورد ویراستار در تنظیمات اندروید
                  </button>
                  <button
                    type="button"
                    onClick={() => void showAndroidKeyboardPicker()}
                    className="v-btn-ghost text-xs"
                  >
                    ۲. انتخاب کیبورد ویراستار به عنوان کیبورد فعلی
                  </button>
                  {nativeKbd.keyboardEnabled && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-highlight px-3 py-1 text-xs font-bold text-success">
                      <CheckGlyph size={13} />
                      <span>کیبورد فعال است</span>
                    </span>
                  )}
                </div>
              )}

              <ol className="space-y-1.5 rounded-2xl bg-surface p-4 text-xs leading-relaxed text-ink-soft">
                <li><strong className="text-ink">۱.</strong> وارد <strong className="text-ink">Settings → System → Keyboard → On-screen keyboard</strong> (یا <strong className="text-ink">General Management → Keyboard list</strong> در سامسونگ) شوید.</li>
                <li><strong className="text-ink">۲.</strong> کلید <strong className="text-ink">صفحه‌کلید ویراستار (Virastar)</strong> را روشن کنید.</li>
                <li><strong className="text-ink">۳.</strong> هنگام تایپ در هر برنامه، آیکون کیبورد گوشهٔ پایین صفحه را بزنید و <strong className="text-ink">ویراستار</strong> را انتخاب کنید.</li>
                <li><strong className="text-ink">۴.</strong> تنظیمات کلودفلر و کلیدهای شما به‌طور خودکار با کیبورد همگام می‌شوند؛ گفتار به متن فارسی هم مستقیم روی خود کیبورد کار می‌کند.</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3">
              {nativeKbd.platform === 'ios' && (
                <button
                  type="button"
                  onClick={() => void openNativeKeyboardSettings()}
                  className="v-btn-primary text-xs"
                >
                  باز کردن تنظیمات آیفون برای افزودن کیبورد
                </button>
              )}

              <ol className="space-y-1.5 rounded-2xl bg-surface p-4 text-xs leading-relaxed text-ink-soft">
                <li><strong className="text-ink">۱.</strong> وارد <strong className="text-ink">Settings → General → Keyboard → Keyboards</strong> شوید.</li>
                <li><strong className="text-ink">۲.</strong> گزینهٔ <strong className="text-ink">Add New Keyboard…</strong> را بزنید و <strong className="text-ink">ویراستار (Virastar)</strong> را انتخاب کنید.</li>
                <li><strong className="text-ink">۳.</strong> دوباره روی <strong className="text-ink">ویراستار</strong> بزنید و <strong className="text-ink">Allow Full Access</strong> را روشن کنید تا ویرایش هوشمند هوش مصنوعی فعال شود.</li>
                <li><strong className="text-ink">۴.</strong> در هر برنامه دکمهٔ کرهٔ زمین پایین کیبورد را نگه دارید و <strong className="text-ink">ویراستار</strong> را برگزینید.</li>
              </ol>
            </div>
          )}
        </div>
      </section>

      {/* 4. Verified On-Device Offline Models Hub */}
      <OfflineModelsSection
        settings={settings}
        saveSettings={saveSettings}
        modelStatus={model}
      />

      {/* 5. 8 Liquid Glass Themes & Sound */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-ink">پوسته‌های شیشه‌ای</h2>
            <p className="text-xs text-ink-soft">
              ۸ پالت روشن و شبانه با برگه‌های شیشه‌ای شناور
            </p>
          </div>

          <button
            type="button"
            onClick={toggleAudio}
            className={`v-chip text-xs ${audioEnabled ? 'v-chip-active' : ''}`}
          >
            <SpeakerGlyph size={14} />
            <span>{audioEnabled ? 'صدای لمس: روشن' : 'صدای لمس: خاموش'}</span>
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {THEMES.map((t) => {
            const isActive = t.id === active
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  applyTheme(t.id)
                  playTactileSound(t.id, 'special')
                }}
                aria-pressed={isActive}
                className={`glass-inset flex items-start justify-between gap-3 p-4 text-start transition-colors cursor-pointer ${
                  isActive ? 'border-brand bg-highlight/50' : 'hover:border-brand/40'
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-ink">{t.label}</span>
                    <span className="text-[11px] text-ink-soft">{t.taste}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-soft">{t.blurb}</p>
                  <div className="flex items-center gap-1.5 pt-1">
                    {[t.palette.paper, t.palette.surface, t.palette.brand, t.palette.ink, t.palette.accent].map(
                      (hex, idx) => (
                        <span
                          key={idx}
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ),
                    )}
                  </div>
                </div>
                {isActive && <CheckGlyph size={17} className="mt-0.5 shrink-0 text-brand" />}
              </button>
            )
          })}
        </div>
      </section>

      {/* 6. About, Updates, Made by Morad & More Apps */}
      <section className="space-y-4 border-t border-border pt-6">
        <div className="glass-inset space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-base font-extrabold text-ink">ویراستار فارسی (Virastar)</p>
              <p className="mt-0.5 text-xs text-ink-soft tabular-nums">
                نسخهٔ {faVersion(APP_VERSION)}
                {newer && <> — نسخهٔ {faVersion(newer)} منتشر شده است.</>}
                {!newer && checked && <> — آخرین نسخه روی دستگاه شماست.</>}
              </p>
            </div>
            {newer && (
              <a
                href={DOWNLOAD}
                target="_blank"
                rel="noreferrer"
                className="v-btn-primary px-4 py-2 text-xs"
              >
                <DownloadGlyph size={14} />
                <span>دریافت نسخهٔ {faVersion(newer)}</span>
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-ink-soft">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Star size={12} className="text-brand" />
              Made by Morad
            </span>
            <span>ابزار نگارش، گفتار و کیبورد هوشمند فارسی</span>
          </div>
        </div>

        <div className="glass-inset space-y-3 p-5">
          <p className="text-sm font-bold text-ink">سایر برنامه‌های مراد (More Apps by Morad)</p>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              ['Housekeeper (macOS)', 'https://github.com/aghamorad/Housekeeper'],
              ['Housekeeper Mini (Android & Quest)', 'https://github.com/aghamorad/Housekeeper-Mini'],
              ['Bookbind (macOS & Web)', 'https://github.com/aghamorad/bookbind'],
              ['RouteSweep (macOS)', 'https://github.com/aghamorad/routesweep'],
              ['MediaDock9 (macOS)', 'https://github.com/aghamorad/MediaDock9'],
              ['Genius! (Web, macOS, iOS & Android)', 'https://github.com/aghamorad/jeopardy-iranian-edition'],
            ].map(([name, url]) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="v-chip min-h-[36px] text-xs text-ink"
              >
                {name}
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

function StatusBanner({
  status,
}: {
  status: { state: 'testing' | 'success' | 'error'; message: string }
}) {
  return (
    <div
      className={`rounded-2xl border px-4 py-2.5 text-xs font-semibold leading-relaxed ${
        status.state === 'success'
          ? 'border-success/30 bg-success/10 text-success'
          : status.state === 'testing'
          ? 'border-border bg-surface text-ink-soft'
          : 'border-brand/30 bg-highlight text-brand'
      }`}
    >
      {status.message}
    </div>
  )
}

function OfflineModelsSection({
  settings,
  saveSettings,
  modelStatus,
}: {
  settings: EngineSettings
  saveSettings: (next: EngineSettings) => void
  modelStatus: ModelStatus
}) {
  const localModelsList: Array<{
    id: LocalModelId
    name: string
    size: string
    badge: string
    recommendation: string
    bestFor: string
    ram: string
  }> = [
    {
      id: 'gemma-3-1b',
      name: 'گوگل جما ۳ سبک (Gemma 3 1B)',
      size: '۷۲۰ مگابایت',
      badge: 'پیشنهادی موبایل',
      recommendation:
        'بهترین توازن کیفیت فارسی و حجم سبک برای آیفون، اندروید و لپ‌تاپ بدون نیاز به اینترنت.',
      bestFor: 'غلط‌گیری، رسمی، خودمانی، اداری و مکاتبات روزمره',
      ram: 'حداقل ۴ گیگابایت رم',
    },
    {
      id: 'qwen3-1.7b',
      name: 'قوِن ۳ استاندارد (Qwen 3 1.7B)',
      size: '۱.۴ گیگابایت',
      badge: 'آفلاین قوی',
      recommendation:
        'نسل جدید Qwen 3 با درک بهتر گرامر و بازنویسی دقیق‌تر لحن‌های فارسی.',
      bestFor: 'بازنویسی رسمی، دانشگاهی، حقوقی و ادبی',
      ram: 'حداقل ۶ گیگابایت رم',
    },
    {
      id: 'qwen-1.5b',
      name: 'قوِن ۲.۵ استاندارد (Qwen 2.5 1.5B)',
      size: '۱.۲ گیگابایت',
      badge: 'متعادل',
      recommendation: 'پایدار و سریع روی مرورگرهای کروم و سافاری با پشتیبانی WebGPU.',
      bestFor: 'نامه‌های کاری، اصلاح و نیم‌فاصله',
      ram: 'حداقل ۴ تا ۶ گیگابایت رم',
    },
    {
      id: 'qwen3-4b',
      name: 'قوِن ۳ پیشرفته (Qwen 3 4B)',
      size: '۲.۵ گیگابایت',
      badge: 'مک و آیپد پرو',
      recommendation:
        'بالاترین کیفیت آفلاین درون مرورگر برای سبک‌های پیچیده مثل دیوانی، حقوقی، لاتی و شاعرانه.',
      bestFor: 'تمام ۱۳ سبک فارسی با بیشترین دقت',
      ram: 'حداقل ۸ گیگابایت رم (لپ‌تاپ، مک و آیپد پرو)',
    },
    {
      id: 'qwen-0.5b',
      name: 'قوِن فوق‌سبک (Qwen 2.5 0.5B)',
      size: '۳۸۰ مگابایت',
      badge: 'گوشی‌های سبک',
      recommendation: 'کم‌حجم‌ترین مدل آفلاین برای گوشی‌های قدیمی‌تر یا اینترنت کند.',
      bestFor: 'اصلاح پایه و ویرایش جمله‌های کوتاه',
      ram: 'حداقل ۲ گیگابایت رم',
    },
  ]

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2.5">
        <CpuGlyph size={20} className="text-brand" />
        <div>
          <h2 className="text-lg font-extrabold text-ink">مدل‌های آفلاین روی دستگاه</h2>
          <p className="text-xs text-ink-soft">
            یک‌بار دانلود می‌شوند و بعد ۱۰۰٪ بدون اینترنت روی همین دستگاه کار می‌کنند.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {localModelsList.map((m) => {
          const isSelected = settings.localModel === m.id
          const isInstalled = wasModelInstalled(m.id)
          const isDownloadingThis =
            modelStatus.state === 'downloading' && modelStatus.modelId === m.id
          const isReadyThis = modelStatus.state === 'ready' && modelStatus.modelId === m.id

          return (
            <div
              key={m.id}
              className={`glass-inset space-y-3 p-5 ${
                isSelected ? 'border-brand bg-highlight/40' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-ink sm:text-base">{m.name}</span>
                    <span className="rounded-full bg-highlight px-2.5 py-0.5 text-[11px] font-bold text-brand">
                      {m.badge}
                    </span>
                    <span className="text-xs text-ink-soft tabular-nums">{m.size}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-soft">{m.recommendation}</p>
                  <p className="text-xs text-ink-soft">
                    <strong className="text-ink">مناسب برای:</strong> {m.bestFor} ·{' '}
                    <span>{m.ram}</span>
                  </p>
                </div>
              </div>

              {isDownloadingThis && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-ink">
                    <span>در حال دریافت مدل در حافظهٔ دستگاه…</span>
                    <span className="tabular-nums">{faNum(modelStatus.progress)}٪</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full bg-brand transition-[width] duration-200"
                      style={{ width: `${modelStatus.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {modelStatus.state === 'error' && modelStatus.modelId === m.id && modelStatus.error && (
                <p className="text-xs text-brand">{modelStatus.error}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-xs font-semibold text-ink-soft">
                  {isSelected
                    ? 'مدل فعال کنونی'
                    : isInstalled
                    ? 'دانلود شده در حافظهٔ دستگاه'
                    : 'آماده برای دانلود'}
                </span>

                <div className="flex items-center gap-2">
                  {isInstalled && (
                    <button
                      type="button"
                      onClick={() => void removeModel(m.id)}
                      className="v-btn-ghost min-h-[38px] px-3 text-xs text-brand"
                    >
                      حذف
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      saveSettings(settingsForModelChoice(`local-${m.id}`, settings))
                      if (!isInstalled && !isReadyThis) {
                        void downloadModel(m.id)
                      }
                    }}
                    disabled={isDownloadingThis}
                    className="v-btn-primary min-h-[38px] px-4 text-xs"
                  >
                    <DownloadGlyph size={14} />
                    <span>
                      {isSelected
                        ? 'انتخاب شده'
                        : isInstalled
                        ? 'فعال‌سازی'
                        : `دانلود (${m.size})`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
