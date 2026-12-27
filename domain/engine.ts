// The editor engine facade — Cloudflare Workers AI is the zero-setup #1 default,
// alongside Bring-Your-Own Cloudflare Token (with plain-language setup guide),
// 1-Click Personal Worker, Direct Gemini/Groq, Local Mac (oMLX / Ollama / LM Studio),
// Verified On-Device Offline Models (Gemma 3 1B, Qwen 3 1.7B, Qwen 2.5 1.5B, Qwen 3 4B),
// and instant deterministic Persian rules fallback.

import { hasPersian } from './persian'
import { getMode } from './modes'
import { editOffline, type OfflineResult } from './engines/offline'
import { editOnline } from './engines/online'
import {
  editWithModel,
  isModelReady,
  wasModelInstalled,
  LOCAL_MODELS,
  type LocalModelId,
} from './engines/browser'
import type { DictationEngineId } from './engines/speech'

export type EngineKind = 'offline' | 'online'

export interface CloudflareModelPreset {
  id: string
  label: string
  note: string
}

export const CLOUDFLARE_MODEL_PRESETS: CloudflareModelPreset[] = [
  {
    id: '@cf/google/gemma-4-26b-a4b-it',
    label: 'گوگل جما ۴ (Gemma 4 26B — بهترین نثر فارسی)',
    note: 'کیفیت نگارش و درک لحن فوق‌العاده برای زبان فارسی روی کلودفلر.',
  },
  {
    id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    label: 'لاما ۳.۳ ۷۰B (Llama 3.3 — پایدار و سریع)',
    note: 'پاسخ‌گویی سریع و بسیار پایدار روی تمام گره‌های ابری کلودفلر.',
  },
  {
    id: '@cf/google/gemma-3-12b-it',
    label: 'گوگل جما ۳ (Gemma 3 12B — چابک و روان)',
    note: 'سبک‌تر و سریع‌تر برای مکاتبات روزمره و کیبورد موبایل.',
  },
  {
    id: '@cf/mistralai/mistral-small-3.1-24b-instruct',
    label: 'میسترال اسمال ۳.۱ (Mistral 24B)',
    note: 'گزینهٔ پشتیبان دقیق برای متون رسمی، اداری و دانشگاهی.',
  },
]

export interface EngineSettings {
  engine: EngineKind
  endpoint: string
  /** Active online model id. */
  model: string
  /** Backend route: 'workersai' | 'byo-cloudflare' | 'custom-worker' | 'gemini' | 'direct-gemini' | 'direct-groq' | 'local-ollama' | 'rules'. */
  backend?: string
  /** Chosen in-browser offline ONNX model, or '' for online/rules. */
  localModel?: LocalModelId | ''
  /** User-provided Cloudflare Account ID + Workers AI API Token (free tier). */
  cloudflareAccountId?: string
  cloudflareApiToken?: string
  cloudflareModel?: string
  /** User-provided Google Gemini API key (free tier). */
  geminiApiKey?: string
  /** User-provided Groq API key (free tier). */
  groqApiKey?: string
  /** Custom OpenAI-compatible local server (oMLX, Ollama, LM Studio). */
  customEndpoint?: string
  customModel?: string
  /** Dictation (speech-to-text) preferences. */
  dictationEngine?: DictationEngineId
  dictationLanguage?: 'fa-IR' | 'fa-en'
  dictationAutoNormalize?: boolean
  dictationAutoPolish?: boolean
}

import { HOSTED_ENDPOINT } from './engines/endpoints'
export { HOSTED_ENDPOINT }

export const DEFAULT_SETTINGS: EngineSettings = {
  engine: 'online',
  endpoint: HOSTED_ENDPOINT,
  model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  backend: 'workersai',
  localModel: '',
  cloudflareAccountId: '',
  cloudflareApiToken: '',
  cloudflareModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  geminiApiKey: '',
  groqApiKey: '',
  customEndpoint: 'http://localhost:8000/v1',
  customModel: 'Qwen3.8-27B-4bit',
  dictationEngine: 'auto',
  dictationLanguage: 'fa-IR',
  dictationAutoNormalize: true,
  dictationAutoPolish: false,
}

export interface ModelOption {
  id: string
  kind: 'online' | 'local' | 'rules'
  label: string
  shortLabel: string
  description: string
  badge?: string
  backend?: string
  model?: string
  localModel?: LocalModelId
  sizeMB?: number
}

// Order matters: Cloudflare Workers AI (hosted, zero-setup) is #1 default.
export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'online-cloudflare',
    kind: 'online',
    label: 'کلودفلر ویراستار (پیش‌فرض — بدون نیاز به کلید و تنظیم)',
    shortLabel: 'کلودفلر ویراستار',
    description:
      'بهترین و پایدارترین حالت برای شروع فوری روی آیفون، اندروید و وب؛ از سرور ابری ویراستار روی Cloudflare Workers AI استفاده می‌کند.',
    badge: 'پیش‌فرض',
    backend: 'workersai',
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  },
  {
    id: 'byo-cloudflare',
    kind: 'online',
    label: 'کلید اختصاصی Cloudflare شما (رایگان — سهمیه شخصی روزانه)',
    shortLabel: 'کلید کلودفلر شما',
    description:
      'با وارد کردن Account ID و API Token رایگان کلودفلر، سهمیه مستقل روزانه (۱۰٬۰۰۰ نورون رایگان برای ویرایش + دیکتهٔ Whisper) فقط برای خودتان دارید.',
    badge: 'پیشنهادی (شخصی)',
    backend: 'byo-cloudflare',
    model: '@cf/google/gemma-4-26b-a4b-it',
  },
  {
    id: 'custom-worker',
    kind: 'online',
    label: 'سرور اختصاصی Cloudflare Worker شما (ساخت با ۱ کلیک)',
    shortLabel: 'Worker اختصاصی',
    description:
      'یک نسخهٔ مستقل از سرور ویراستار روی حساب کلودفلر خودتان بسازید؛ بدون کدنویسی و با آدرس اختصاصی.',
    badge: '۱ کلیک',
    backend: 'custom-worker',
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  },
  {
    id: 'online-gemini',
    kind: 'online',
    label: 'گوگل جمینی از طریق سرور ویراستار',
    shortLabel: 'جمینی سرور',
    description: 'درخواست را ابتدا به گوگل جمینی روی سرور می‌فرستد و در صورت شلوغی به کلودفلر سوییچ می‌کند.',
    backend: 'gemini',
    model: 'gemini-2.5-flash',
  },
  {
    id: 'direct-gemini',
    kind: 'online',
    label: 'کلید اختصاصی Google Gemini (رایگان)',
    shortLabel: 'جمینی مستقیم',
    description: 'اتصال مستقیم به حساب Google AI Studio شما (روزانه ۱۵۰۰ ویرایش + تبدیل گفتار فارسی).',
    backend: 'direct-gemini',
    model: 'gemini-2.5-flash',
  },
  {
    id: 'direct-groq',
    kind: 'online',
    label: 'کلید اختصاصی Groq (فوق‌سریع — رایگان)',
    shortLabel: 'Groq سریع',
    description: 'اجرای Llama 3.3 70B و Whisper Large v3 با سرعت برق‌آسا روی سرورهای Groq.',
    backend: 'direct-groq',
    model: 'llama-3.3-70b-versatile',
  },
  {
    id: 'local-ollama',
    kind: 'online',
    label: 'مدل محلی مک / کامپیوتر (oMLX / Ollama / LM Studio)',
    shortLabel: 'سرور محلی مک',
    description: 'اجرای ۱۰۰٪ آفلاین روی مک‌بوک با oMLX، Ollama (مثلاً gemma3:4b) یا LM Studio.',
    badge: 'آفلاین مک',
    backend: 'local-ollama',
    model: 'Qwen3.8-27B-4bit',
  },
  {
    id: 'local-gemma-3-1b',
    kind: 'local',
    label: 'آفلاین روی دستگاه: گوگل جما ۳ (Gemma 3 1B — ۷۲۰ مگابایت)',
    shortLabel: 'آفلاین Gemma 3',
    description: 'بهترین فارسی در حجم سبک؛ یک‌بار دانلود می‌شود و بعد بدون اینترنت روی گوشی یا لپ‌تاپ کار می‌کند.',
    badge: 'آفلاین پیشنهادی',
    localModel: 'gemma-3-1b',
    sizeMB: LOCAL_MODELS['gemma-3-1b'].sizeMB,
  },
  {
    id: 'local-qwen3-1.7b',
    kind: 'local',
    label: 'آفلاین روی دستگاه: قوِن ۳ استاندارد (Qwen 3 1.7B — ۱.۴ گیگابایت)',
    shortLabel: 'آفلاین Qwen 3',
    description: 'درک قوی دستور زبان و تغییر لحن فارسی؛ مناسب لپ‌تاپ و گوشی‌های جدید.',
    badge: 'آفلاین قوی',
    localModel: 'qwen3-1.7b',
    sizeMB: LOCAL_MODELS['qwen3-1.7b'].sizeMB,
  },
  {
    id: 'local-qwen-1.5b',
    kind: 'local',
    label: 'آفلاین روی دستگاه: قوِن ۲.۵ استاندارد (1.5B — ۱.۲ گیگابایت)',
    shortLabel: 'آفلاین Qwen 2.5',
    description: 'تعادل خوب سرعت و حافظه؛ آفلاین کامل در مرورگر.',
    localModel: 'qwen-1.5b',
    sizeMB: LOCAL_MODELS['qwen-1.5b'].sizeMB,
  },
  {
    id: 'local-qwen3-4b',
    kind: 'local',
    label: 'آفلاین روی دستگاه: قوِن ۳ پیشرفته (Qwen 3 4B — ۲.۵ گیگابایت)',
    shortLabel: 'آفلاین Qwen 4B',
    description: 'بالاترین دقت آفلاین برای متون ادبی، حقوقی و دیوانی (ویژه مک، کامپیوتر و آیپد پرو).',
    badge: 'آفلاین حرفه‌ای',
    localModel: 'qwen3-4b',
    sizeMB: LOCAL_MODELS['qwen3-4b'].sizeMB,
  },
  {
    id: 'local-qwen-0.5b',
    kind: 'local',
    label: 'آفلاین روی دستگاه: قوِن فوق‌سبک (0.5B — ۳۸۰ مگابایت)',
    shortLabel: 'آفلاین سبک',
    description: 'کم‌حجم‌ترین مدل برای گوشی‌های با حافظه محدود؛ مناسب غلط‌گیری و اصلاح پایه.',
    localModel: 'qwen-0.5b',
    sizeMB: LOCAL_MODELS['qwen-0.5b'].sizeMB,
  },
  {
    id: 'rules',
    kind: 'rules',
    label: 'فقط قواعد نگارشی فارسی (بدون هوش مصنوعی — صفر مگابایت)',
    shortLabel: 'قواعد آفلاین',
    description: 'اصلاح فوری نیم‌فاصله‌ها، غلط‌های رایج و نشانه‌گذاری بدون اینترنت و بدون مصرف باتری.',
  },
]

export function modelChoiceFromSettings(s: EngineSettings): string {
  if (s.localModel) return Object.hasOwn(LOCAL_MODELS, s.localModel) ? `local-${s.localModel}` : 'rules'
  if (s.engine === 'offline' || s.backend === 'rules') return 'rules'
  if (s.backend === 'byo-cloudflare') return 'byo-cloudflare'
  if (s.backend === 'custom-worker') return 'custom-worker'
  if (s.backend === 'direct-gemini') return 'direct-gemini'
  if (s.backend === 'direct-groq') return 'direct-groq'
  if (s.backend === 'local-ollama') return 'local-ollama'
  if (s.backend === 'gemini') return 'online-gemini'
  return !s.backend || s.backend === 'workersai' ? 'online-cloudflare' : 'rules'
}

export function settingsForModelChoice(id: string, current: EngineSettings): EngineSettings {
  const option = MODEL_OPTIONS.find((o) => o.id === id) ?? MODEL_OPTIONS.find((o) => o.kind === 'rules')!
  const base: EngineSettings = {
    ...current,
    engine: 'online',
  }
  if (option.kind === 'rules') {
    return { ...base, engine: 'offline', model: '', backend: 'rules', localModel: '' }
  }
  if (option.kind === 'local') {
    return { ...base, engine: 'offline', model: '', backend: 'rules', localModel: option.localModel }
  }
  const chosenModel =
    option.id === 'byo-cloudflare' || option.id === 'online-cloudflare'
      ? current.cloudflareModel || option.model || '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
      : option.model ?? ''
  return { ...base, model: chosenModel, backend: option.backend ?? 'workersai', localModel: '' }
}

export interface EditResult {
  output: string
  changed: number
  engine: EngineKind
  notes: string[]
}

export async function runEdit(
  input: string,
  modeId: string,
  settings: EngineSettings,
  onPartial?: (fullText: string) => void,
  signal?: AbortSignal,
): Promise<EditResult> {
  signal?.throwIfAborted()
  if (!hasPersian(input)) return { output: input, changed: 0, engine: 'offline', notes: ['متن فارسی پیدا نشد؛ تغییری نکرد.'] }
  const mode = getMode(modeId)
  const localId =
    settings.localModel && Object.hasOwn(LOCAL_MODELS, settings.localModel) ? settings.localModel : undefined
  let lastError: string | null = settings.localModel ? 'مدل روی دستگاه آماده نیست' : null

  // 1. In-browser offline ONNX model
  if (localId && (isModelReady(localId) || wasModelInstalled(localId))) {
    try {
      const output = await editWithModel(input, mode, localId)
      signal?.throwIfAborted()
      return {
        output,
        changed: countWordDiffs(input, output),
        engine: 'offline',
        notes: [
          `«${mode.label}» با مدل آفلاین ${LOCAL_MODELS[localId].label} روی همین دستگاه انجام شد.`,
          'کاملاً آفلاین و خصوصی — هیچ متنی از دستگاه خارج نشد.',
        ],
      }
    } catch (err) {
      signal?.throwIfAborted()
      lastError = err instanceof Error ? err.message : String(err)
    }
  }

  // 2. Online / Local-server AI engine
  const endpoint = settings.backend === 'custom-worker' ? settings.endpoint || '' : HOSTED_ENDPOINT

  if (settings.engine === 'online' && !settings.localModel && settings.backend !== 'rules') {
    try {
      const activeModel =
        settings.backend === 'workersai' || settings.backend === 'byo-cloudflare'
          ? settings.cloudflareModel || settings.model || '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
          : settings.model

      const output = await editOnline(input, mode, {
        endpoint,
        model: activeModel,
        backend: settings.backend,
        cloudflareAccountId: settings.cloudflareAccountId,
        cloudflareApiToken: settings.cloudflareApiToken,
        geminiApiKey: settings.geminiApiKey,
        groqApiKey: settings.groqApiKey,
        customEndpoint: settings.backend === 'local-ollama' ? settings.customEndpoint : undefined,
        customModel: settings.customModel,
        signal,
        onPartial: onPartial ? text => { if (!signal?.aborted) onPartial(text) } : undefined,
      })

      signal?.throwIfAborted()
      let engineDescription = 'کلودفلر ویراستار (Workers AI)'
      if (settings.backend === 'byo-cloudflare') engineDescription = 'کلید اختصاصی کلودفلر شما'
      else if (settings.backend === 'custom-worker') engineDescription = 'سرور اختصاصی Cloudflare شما'
      else if (settings.backend === 'direct-gemini') engineDescription = 'گوگل جمینی مستقیم'
      else if (settings.backend === 'direct-groq') engineDescription = 'Groq فوق‌سریع'
      else if (settings.backend === 'local-ollama') engineDescription = 'سرور محلی کامپیوتر شما'
      else if (settings.backend === 'gemini') engineDescription = 'گوگل جمینی (سرور ویراستار)'

      return {
        output,
        changed: countWordDiffs(input, output),
        engine: 'online',
        notes: [
          `«${mode.label}» با ${engineDescription} انجام شد.`,
          'ساختار، لحن و نشانه‌گذاری متن بازآفرینی شد.',
        ],
      }
    } catch (err) {
      signal?.throwIfAborted()
      lastError = err instanceof Error ? err.message : String(err)
    }
  }

  // 3. Always-works offline deterministic rules fallback
  const offline: OfflineResult = editOffline(input, mode)
  return {
    ...offline,
    engine: 'offline',
    notes: [
      lastError
        ? `دسترسی به هوش مصنوعی ممکن نشد (${lastError})؛ ویرایش با قواعد نگارشی آفلاین انجام شد.`
        : 'ویرایش با قواعد نگارشی و اصلاح نیم‌فاصله انجام شد.',
      ...offline.notes,
    ],
  }
}

function countWordDiffs(a: string, b: string): number {
  const aw = a.split(/\s+/)
  const bw = b.split(/\s+/)
  let n = 0
  const len = Math.max(aw.length, bw.length)
  for (let i = 0; i < len; i++) if (aw[i] !== bw[i]) n++
  return n
}
