// Persian Speech-to-Text (Dictation) engines:
// 1. Cloudflare Workers AI Whisper Large v3 Turbo (via Worker /transcribe — zero key needed!)
// 2. Direct Google Gemini 2.5 Flash Audio (superb colloquial Persian + punctuation)
// 3. Direct Groq Whisper Large v3 Turbo (ultra-fast free tier)
// 4. 100% Offline In-Browser Whisper Small (`onnx-community/whisper-small` via transformers.js)

import { workerURL } from './endpoints'

export type DictationEngineId =
  | 'auto'
  | 'whisper-cloud'
  | 'device'
  | 'whisper-offline'
  | 'gemini-audio'
  | 'groq-whisper'

const workerTranscribeSupportCache = new Map<string, boolean>()

/** Quietly checks whether a Worker endpoint exposes the v2 `/transcribe` route. */
export async function probeWorkerTranscribeSupport(endpoint: string): Promise<boolean> {
  const base = endpoint.replace(/\/+$/, '')
  if (workerTranscribeSupportCache.has(base)) {
    return workerTranscribeSupportCache.get(base)!
  }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 3500)
  try {
    const res = await fetch(`${base}/health`, { signal: controller.signal })
    if (!res.ok) {
      workerTranscribeSupportCache.set(base, false)
      return false
    }
    const data = (await res.json()) as { transcribe?: boolean }
    const ok = Boolean(data?.transcribe)
    workerTranscribeSupportCache.set(base, ok)
    return ok
  } catch {
    workerTranscribeSupportCache.set(base, false)
    return false
  } finally {
    window.clearTimeout(timer)
  }
}

export interface TranscribeOptions {
  engine: DictationEngineId
  workerBackend?: string
  signal?: AbortSignal
  endpoint: string
  language?: 'fa-IR' | 'fa-en'
  cloudflareAccountId?: string
  cloudflareApiToken?: string
  geminiApiKey?: string
  groqApiKey?: string
}

export interface TranscribeResult {
  text: string
  provider: string
  model: string
}

export type WhisperState = 'idle' | 'downloading' | 'ready' | 'error'

export interface WhisperStatus {
  state: WhisperState
  progress: number
  error?: string
}

export const OFFLINE_WHISPER_REPO = 'onnx-community/whisper-small'
export const OFFLINE_WHISPER_SIZE_MB = 250
const WHISPER_INSTALLED_KEY = 'virastar-whisper-installed-v1'

let whisperStatus: WhisperStatus = { state: 'idle', progress: 0 }
const whisperListeners = new Set<() => void>()

export function getWhisperStatus(): WhisperStatus {
  return whisperStatus
}

export function subscribeWhisperStatus(cb: () => void): () => void {
  whisperListeners.add(cb)
  return () => {
    whisperListeners.delete(cb)
  }
}

function setWhisperStatus(next: WhisperStatus): void {
  whisperStatus = next
  whisperListeners.forEach((cb) => cb())
}

export function wasOfflineWhisperInstalled(): boolean {
  if (typeof localStorage === 'undefined') return false
  try {
    return localStorage.getItem(WHISPER_INSTALLED_KEY) === '1'
  } catch {
    return false
  }
}

type AsrPipeline = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{ text?: string } | Array<{ text?: string }>>

let asrPromise: Promise<AsrPipeline> | null = null
const whisperFileProgress = new Map<string, { loaded: number; total: number }>()

function whisperOverallProgress(): number {
  let loaded = 0
  let total = 0
  for (const e of whisperFileProgress.values()) {
    loaded += e.loaded
    total += Math.max(e.total, e.loaded)
  }
  return total === 0 ? 0 : Math.min(99, Math.round((loaded / total) * 100))
}

async function ensureOfflineWhisper(allowDownload = false): Promise<AsrPipeline> {
  if (asrPromise) return asrPromise
  whisperFileProgress.clear()
  asrPromise = (async () => {
    const transformers = await import('@huggingface/transformers')
    transformers.env.allowLocalModels = true
    transformers.env.useBrowserCache = true

    const progress_callback = (info: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (!info.file) return
      if (info.status === 'download') {
        whisperFileProgress.set(info.file, { loaded: 0, total: 0 })
      } else if (info.status === 'progress' && typeof info.loaded === 'number') {
        whisperFileProgress.set(info.file, { loaded: info.loaded, total: info.total ?? info.loaded })
        setWhisperStatus({ state: 'downloading', progress: whisperOverallProgress() })
      } else if (info.status === 'done' || info.status === 'ready') {
        const entry = whisperFileProgress.get(info.file)
        if (entry) entry.loaded = entry.total
        setWhisperStatus({ state: 'downloading', progress: whisperOverallProgress() })
      }
    }

    let lastErr: unknown = null
    for (const device of ['webgpu', 'wasm'] as const) {
      try {
        const pipe = (await transformers.pipeline('automatic-speech-recognition', OFFLINE_WHISPER_REPO, {
          local_files_only: !allowDownload,
          dtype: {
            encoder_model: device === 'webgpu' ? 'fp16' : 'q8',
            decoder_model_merged: 'q4',
          },
          device,
          progress_callback,
        })) as unknown as AsrPipeline
        setWhisperStatus({ state: 'ready', progress: 100 })
        try {
          localStorage.setItem(WHISPER_INSTALLED_KEY, '1')
        } catch {
          /* ignore */
        }
        return pipe
      } catch (err) {
        lastErr = err
      }
    }
    setWhisperStatus({
      state: 'error',
      progress: 0,
      error: lastErr instanceof Error ? lastErr.message : String(lastErr),
    })
    throw new Error('بارگذاری مدل آفلاین گفتار (Whisper) ممکن نشد.')
  })().catch((err) => {
    asrPromise = null
    throw err
  })
  return asrPromise
}

export async function downloadOfflineWhisper(): Promise<void> {
  if (whisperStatus.state === 'downloading') return
  setWhisperStatus({ state: 'downloading', progress: 0 })
  try {
    await ensureOfflineWhisper(true)
  } catch {
    /* status has error */
  }
}

export async function removeOfflineWhisper(): Promise<void> {
  asrPromise = null
  whisperFileProgress.clear()
  setWhisperStatus({ state: 'idle', progress: 0 })
  try {
    localStorage.removeItem(WHISPER_INSTALLED_KEY)
  } catch {
    /* ignore */
  }
  if (typeof caches === 'undefined') return
  try {
    const keys = await caches.keys()
    await Promise.all(
      keys.map(async (key) => {
        const cache = await caches.open(key)
        const requests = await cache.keys()
        const doomed = requests.filter((r) => r.url.includes(OFFLINE_WHISPER_REPO))
        await Promise.all(doomed.map((r) => cache.delete(r)))
      }),
    )
  } catch {
    /* best effort */
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer()
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** Decode any browser-recorded audio Blob into 16 kHz mono Float32Array for Whisper ONNX. */
async function decodeBlobTo16kMono(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer()
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AudioCtx({ sampleRate: 16000 })
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0))
    if (decoded.sampleRate === 16000 && decoded.numberOfChannels === 1) {
      return decoded.getChannelData(0)
    }
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000)
    const src = offline.createBufferSource()
    src.buffer = decoded
    src.connect(offline.destination)
    src.start(0)
    const rendered = await offline.startRendering()
    return rendered.getChannelData(0)
  } finally {
    await ctx.close().catch(() => {})
  }
}

async function transcribeWithWorker(blob: Blob, opts: TranscribeOptions): Promise<TranscribeResult> {
  const backend = opts.workerBackend === 'custom-worker' || opts.workerBackend === 'byo-cloudflare'
    ? opts.workerBackend : 'workersai'
  const url = workerURL(opts.endpoint, backend) + '/transcribe'
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (backend === 'byo-cloudflare') {
    if (!opts.cloudflareAccountId?.trim() || !opts.cloudflareApiToken?.trim())
      throw new Error('مشخصات حساب کلودفلر کامل نیست.')
    headers['X-CF-Account-Id'] = opts.cloudflareAccountId.trim()
    headers['X-CF-Api-Token'] = opts.cloudflareApiToken.trim()
  }
  const audioBase64 = await blobToBase64(blob)
  opts.signal?.throwIfAborted()
  const res = await fetch(url, {
    method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: opts.signal,
    headers,
    body: JSON.stringify({
      audioBase64,
      mimeType: blob.type || 'audio/webm',
      language: 'fa',
      provider: 'whisper',
      prompt: 'متن فارسی استاندارد با املای صحیح، نیم‌فاصله و نشانه‌گذاری دقیق.',
    }),
  })
  if (!res.ok) {
    throw new Error(`خطای سرور گفتار (${res.status})`)
  }
  const data = (await res.json()) as { text?: string; provider?: string; model?: string; error?: string }
  if (data.error || typeof data.text !== 'string') throw new Error('پاسخ سرور گفتار معتبر نیست.')
  return {
    text: (data.text ?? '').trim(),
    provider: data.provider || 'workersai-whisper',
    model: data.model || '@cf/openai/whisper-large-v3-turbo',
  }
}

async function transcribeWithGeminiDirect(
  blob: Blob,
  apiKey: string,
  language: 'fa-IR' | 'fa-en',
  signal?: AbortSignal,
): Promise<TranscribeResult> {
  const audioBase64 = await blobToBase64(blob)
  const mimeType = (blob.type || 'audio/webm').split(';')[0]
  const langHint = language === 'fa-en' ? 'فارسی (و اصطلاحات انگلیسی گفته‌شده)' : 'فارسی استاندارد'
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`
  signal?.throwIfAborted()
  const res = await fetch(url, {
    method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey.trim() },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `این صدای ضبط‌شده را با دقت کامل به خط ${langHint} بنویس. نیم‌فاصله و نشانه‌گذاری را رعایت کن. فقط متن گفته‌شده را برگردان و هیچ توضیحی ننویس.`,
            },
            { inlineData: { mimeType, data: audioBase64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0.0, maxOutputTokens: 2048 },
    }),
  })
  if (!res.ok) {
    throw new Error(`خطای تبدیل گفتار گوگل جمینی (${res.status})`)
  }
  const data = (await res.json()) as {
    candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
  }
  const candidate = data.candidates?.[0]
  const parts = candidate?.content?.parts?.filter(p => !p.thought && typeof p.text === 'string')
  if (!parts?.length || (candidate?.finishReason && candidate.finishReason !== 'STOP')) throw new Error('پاسخ گفتار جمینی کامل نیست.')
  const text = parts.map(p => p.text).join('').trim()
  return { text, provider: 'gemini-audio', model: 'gemini-2.5-flash' }
}

async function transcribeWithGroqWhisper(blob: Blob, apiKey: string, signal?: AbortSignal): Promise<TranscribeResult> {
  const form = new FormData()
  const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'
  form.append('file', blob, `voice.${ext}`)
  form.append('model', 'whisper-large-v3-turbo')
  form.append('language', 'fa')
  form.append('prompt', 'متن فارسی با املای استاندارد، نیم‌فاصله و نشانه‌گذاری.')

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    headers: { Authorization: `Bearer ${apiKey.trim()}` },
    body: form,
  })
  if (!res.ok) {
    throw new Error(`خطای Groq Whisper (${res.status})`)
  }
  const data = (await res.json()) as { text?: string }
  if (typeof data.text !== 'string') throw new Error('پاسخ گفتار Groq معتبر نیست.')
  return {
    text: (data.text ?? '').trim(),
    provider: 'groq-whisper',
    model: 'whisper-large-v3-turbo',
  }
}

export async function transcribeAudioBlob(
  blob: Blob,
  opts: TranscribeOptions,
): Promise<TranscribeResult> {
  opts.signal?.throwIfAborted()
  if (opts.engine === 'whisper-offline') {
    if (!wasOfflineWhisperInstalled() && whisperStatus.state !== 'ready') throw new Error('ابتدا مدل ویسپر را دانلود کنید.')
    const pipe = await ensureOfflineWhisper()
    const samples = await decodeBlobTo16kMono(blob)
    const out = await pipe(samples, {
      language: 'persian',
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
    })
    const text = (Array.isArray(out) ? out[0]?.text : out?.text) ?? ''
    opts.signal?.throwIfAborted()
    return { text: text.trim(), provider: 'whisper-offline', model: OFFLINE_WHISPER_REPO }
  }

  let result: TranscribeResult
  const deadline = AbortSignal.timeout(90_000)
  const signal = opts.signal ? AbortSignal.any([opts.signal,deadline]) : deadline
  if (opts.engine === 'groq-whisper') {
    if (!opts.groqApiKey?.trim()) throw new Error('کلید Groq وارد نشده است.')
    result = await transcribeWithGroqWhisper(blob,opts.groqApiKey,signal)
  } else if (opts.engine === 'gemini-audio') {
    if (!opts.geminiApiKey?.trim()) throw new Error('کلید جمینی وارد نشده است.')
    result = await transcribeWithGeminiDirect(blob,opts.geminiApiKey,opts.language ?? 'fa-IR',signal)
  } else if (opts.engine === 'whisper-cloud') {
    result = await transcribeWithWorker(blob,{...opts,signal})
  } else throw new Error('موتور گفتار انتخاب‌شده برای بارگذاری فایل صوتی نیست.')
  signal.throwIfAborted()
  return result
}
