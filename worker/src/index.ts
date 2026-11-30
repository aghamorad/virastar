// Virastar AI Proxy — Cloudflare Worker v2.0.0
// Fronts Cloudflare Workers AI (Gemma 4 / Llama 3.3 / Gemma 3 / Mistral Small)
// for Persian rewriting AND Whisper Large v3 Turbo (+ Gemini Audio fallback)
// for Persian speech-to-text dictation (`/transcribe`).
//
// Also supports optional pass-through BYO Cloudflare credentials via
// `X-CF-Account-Id` + `X-CF-Api-Token` headers (forwarded in memory only,
// never logged or stored) so users on web browsers can use their own free
// Cloudflare Workers AI token with zero CORS errors.

export interface Env {
  /** Cloudflare Workers AI binding (default, zero-key backend). */
  AI?: { run: (model: string, options: Record<string, unknown>) => Promise<unknown> }
  /** Optional default Workers AI model override. */
  WORKERS_AI_MODEL?: string
  /** Optional Google Gemini API key (secondary backend + optional audio STT). */
  GEMINI_API_KEY?: string
  /** Gemini model id, default gemini-2.5-flash. */
  GEMINI_MODEL?: string
  /** Optional HuggingFace token fallback. */
  HF_TOKEN?: string
  HF_MODEL?: string
  /** Comma-separated list of origins allowed to call this worker. */
  ALLOWED_ORIGINS?: string
}

const WORKER_VERSION = '2.0.0'

const DEFAULT_ALLOWED_ORIGINS = [
  'https://aghamorad.github.io',
  'https://virastar.ir',
]

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' }
const SSE_HEADERS = { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' }
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-CF-Account-Id, X-CF-Api-Token, X-Gemini-Key',
}

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const HF_CHAT_URL = 'https://api-inference.huggingface.co/v1/chat/completions'

// Proven high-quality Persian models on Cloudflare Workers AI:
const DEFAULT_WORKERS_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
const WORKERS_AI_FALLBACK_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct'
const DEFAULT_WHISPER_MODEL = '@cf/openai/whisper-large-v3-turbo'
const FALLBACK_WHISPER_MODEL = '@cf/openai/whisper'
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'
const DEFAULT_HF_MODEL = 'Qwen/Qwen2.5-14B-Instruct'

const ALLOWED_CF_MODELS = new Set([
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/google/gemma-3-12b-it',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/qwen/qwen3-30b-a3b-fp8',
])

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, ...JSON_HEADERS },
  })
}

function sseLine(obj: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(obj)}\n\n`)
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function originAllowed(origin: string, allowed: string[]): boolean {
  if (allowed.includes(origin) || allowed.includes('*')) return true
  try {
    const url = new URL(origin)
    if (url.protocol === 'capacitor:' || url.protocol === 'ionic:') return true
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true
  } catch {
    return false
  }
  return false
}

interface ChatMessage {
  role?: string
  content?: unknown
}

const CORRUPT_SCRIPT =
  /[\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Devanagari}]/u
const CORRUPT_STRIP =
  /[\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Devanagari}]/gu

function hasCorruptScript(value: string): boolean {
  return CORRUPT_SCRIPT.test(value)
}

function stripThinking(value: string): string {
  return value.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
}

// Extract text from any Workers AI response shape:
// - legacy `{ response: "..." }`
// - OpenAI-compatible `{ choices: [{ delta: { content } }] }` or `{ choices: [{ message: { content } }] }`
// - `{ result: { response: "..." } }` or `{ result: { choices: [...] } }`
function extractTextFromAnyShape(obj: any): string {
  if (!obj) return ''
  if (typeof obj === 'string') return obj
  if (typeof obj.response === 'string') return obj.response
  const choice = obj?.choices?.[0]
  if (choice) {
    if (typeof choice?.delta?.content === 'string') return choice.delta.content
    if (typeof choice?.message?.content === 'string') return choice.message.content
    if (typeof choice?.text === 'string') return choice.text
  }
  if (obj.result) return extractTextFromAnyShape(obj.result)
  return ''
}

function resolveWorkersAiModel(env: Env, requestedModel: unknown, honorRequested: boolean): string {
  if (honorRequested && typeof requestedModel === 'string' && requestedModel.startsWith('@cf/')) {
    if (ALLOWED_CF_MODELS.has(requestedModel)) return requestedModel
  }
  return env.WORKERS_AI_MODEL || DEFAULT_WORKERS_AI_MODEL
}

// =========================================================================
// 1. BYO Cloudflare Account ID + API Token (Direct Pass-Through)
// =========================================================================

async function runByoCloudflareEdit(
  accountId: string,
  apiToken: string,
  model: string,
  messages: ChatMessage[],
  maxTokens: number,
  temperature: number,
): Promise<string> {
  const safeAccount = accountId.trim().replace(/[^a-zA-Z0-9_-]/g, '')
  if (!safeAccount) throw new Error('invalid cloudflare account id')
  const safeModel = model && model.startsWith('@cf/') ? model : DEFAULT_WORKERS_AI_MODEL
  const url = `https://api.cloudflare.com/client/v4/accounts/${safeAccount}/ai/run/${safeModel}`

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages,
      max_tokens: maxTokens,
      temperature,
      stream: false,
    }),
  })
  const raw = await res.text().catch(() => '')
  if (!res.ok) {
    throw new Error(`cloudflare api ${res.status}: ${raw.slice(0, 200)}`)
  }
  let parsed: any
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('cloudflare api returned invalid json')
  }
  if (parsed?.success === false) {
    const msg = parsed?.errors?.[0]?.message || 'cloudflare api error'
    throw new Error(`cloudflare api: ${msg}`)
  }
  const text = stripThinking(extractTextFromAnyShape(parsed))
  if (!text) throw new Error('cloudflare api returned empty text')
  return text
}

async function runByoCloudflareTranscribe(
  accountId: string,
  apiToken: string,
  audioBase64: string,
  language: string,
  prompt: string,
): Promise<{ text: string; model: string }> {
  const safeAccount = accountId.trim().replace(/[^a-zA-Z0-9_-]/g, '')
  if (!safeAccount) throw new Error('invalid cloudflare account id')
  const url = `https://api.cloudflare.com/client/v4/accounts/${safeAccount}/ai/run/${DEFAULT_WHISPER_MODEL}`

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      audio: audioBase64,
      language: language || 'fa',
      task: 'transcribe',
      initial_prompt: prompt,
    }),
  })
  const raw = await res.text().catch(() => '')
  if (!res.ok) {
    throw new Error(`cloudflare whisper ${res.status}: ${raw.slice(0, 200)}`)
  }
  const parsed = JSON.parse(raw) as { success?: boolean; result?: { text?: string }; text?: string }
  const text = (parsed?.result?.text ?? parsed?.text ?? '').trim()
  if (!text) throw new Error('cloudflare whisper returned empty transcript')
  return { text, model: DEFAULT_WHISPER_MODEL }
}

// =========================================================================
// 2. Hosted Cloudflare Workers AI Editing
// =========================================================================

async function runWorkersAiOnce(
  env: Env,
  model: string,
  messages: ChatMessage[],
  maxTokens: number,
  temperature: number,
): Promise<string> {
  if (!env.AI) throw new Error('workers ai not configured')
  // Try non-streaming first for newer OpenAI-shaped models (Gemma 4 / Gemma 3 / Qwen 3)
  // because their SSE chunks vary across Workers AI runtimes and non-streaming is
  // fast (<1.5s) and clean to script-check before yielding.
  const out = (await env.AI.run(model, {
    messages,
    max_tokens: maxTokens,
    temperature,
    stream: false,
  })) as any
  const text = stripThinking(extractTextFromAnyShape(out))
  if (text) return text
  throw new Error(`workers ai (${model}) returned no text`)
}

async function* workersAiStream(
  env: Env,
  user: string,
  messages: ChatMessage[],
  temperature: number,
  model: string,
): AsyncGenerator<string> {
  if (!env.AI) throw new Error('workers ai not configured')
  const words = user.trim().split(/\s+/).length
  const maxTokens = Math.min(8192, Math.max(2048, words * 8 + 512))

  let firstText = ''
  try {
    firstText = await runWorkersAiOnce(env, model, messages, maxTokens, temperature)
  } catch (err) {
    // If a requested newer model (e.g. gemma-4) fails on the edge, fall back to Llama 3.3 or Mistral
    const backup =
      model === DEFAULT_WORKERS_AI_MODEL ? WORKERS_AI_FALLBACK_MODEL : DEFAULT_WORKERS_AI_MODEL
    firstText = await runWorkersAiOnce(env, backup, messages, maxTokens, temperature)
  }

  if (!hasCorruptScript(firstText)) {
    yield firstText
    return
  }

  const corrective: ChatMessage[] = [
    ...messages,
    {
      role: 'user',
      content:
        'خروجی قبلی نویسه‌های نامربوط غیرفارسی داشت. لطفاً فقط با خط و زبان فارسی بنویس و فقط متن نهایی را برگردان.',
    },
  ]
  try {
    const retried = await runWorkersAiOnce(env, model, corrective, maxTokens, 0.1)
    if (retried && !hasCorruptScript(retried)) {
      yield retried
      return
    }
  } catch {
    /* strip fallback below */
  }
  yield firstText.replace(CORRUPT_STRIP, '').trim()
}

// =========================================================================
// 3. Google Gemini Editing + Audio Transcription
// =========================================================================

async function* geminiStream(
  env: Env,
  user: string,
  messages: ChatMessage[],
  temperature: number,
  overrideKey?: string,
): AsyncGenerator<string> {
  const apiKey = overrideKey || env.GEMINI_API_KEY
  if (!apiKey) throw new Error('gemini not configured')
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => String(m.content ?? ''))
    .join('\n')
  const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
  const words = user.trim().split(/\s+/).length
  const maxOutputTokens = Math.min(8192, Math.max(2048, words * 8 + 512))
  const params = new URLSearchParams({ key: apiKey })

  const payload: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { temperature, maxOutputTokens },
  }
  if (system.trim()) payload.systemInstruction = { parts: [{ text: system }] }

  const res = await fetch(
    `${GEMINI_BASE}/models/${model}:streamGenerateContent?alt=sse&${params}`,
    {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    },
  )
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`gemini ${res.status} ${detail.slice(0, 200)}`)
  }
  if (!res.body) throw new Error('gemini returned an empty response body')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let emitted = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let idx = buffer.indexOf('\n\n')
    while (idx !== -1) {
      const block = buffer.slice(0, idx)
      buffer = buffer.slice(idx + 2)
      for (const t of extractGeminiTexts(block)) {
        emitted++
        yield t
      }
      if (finishedGemini(block)) return
      idx = buffer.indexOf('\n\n')
    }
  }
  if (buffer.trim()) {
    for (const t of extractGeminiTexts(buffer)) {
      emitted++
      yield t
    }
  }
  if (emitted === 0) throw new Error('gemini returned no content')
}

function extractGeminiTexts(block: string): string[] {
  const texts: string[] = []
  for (const line of block.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('data:')) continue
    const payload = t.slice(5).trim()
    if (!payload || payload === '[DONE]') continue
    let obj: any
    try {
      obj = JSON.parse(payload)
    } catch {
      continue
    }
    for (const part of obj?.candidates?.[0]?.content?.parts ?? []) {
      if (part?.thought !== true && typeof part?.text === 'string' && part.text) {
        texts.push(part.text)
      }
    }
  }
  return texts
}

function finishedGemini(block: string): boolean {
  for (const line of block.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('data:')) continue
    const payload = t.slice(5).trim()
    if (!payload) continue
    try {
      const obj = JSON.parse(payload)
      if (obj?.candidates?.[0]?.finishReason) return true
    } catch {
      continue
    }
  }
  return false
}

async function transcribeWithGemini(
  apiKey: string,
  model: string,
  audioBase64: string,
  mimeType: string,
  language: string,
): Promise<string> {
  const langLabel = language.startsWith('en')
    ? 'Persian and English (keep English words in Latin only if clearly spoken)'
    : 'Persian (Farsi)'
  const url = `${GEMINI_BASE}/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
  const res = await fetch(url, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `فایل صوتی زیر را با دقت کامل به خط فارسی استاندارد (${langLabel}) پیاده‌سازی (تایپ) کن. نیم‌فاصله‌ها و نشانه‌گذاری (نقطه، ویرگول، علامت سؤال) را درست بگذار. هیچ توضیح یا مقدمه‌ای ننویس؛ فقط و فقط متن گفته‌شده را برگردان. اگر صدایی نبود یا فقط سکوت بود، رشته خالی برگردان.`,
            },
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
              },
            },
          ],
        },
      ],
      generationConfig: { temperature: 0.0, maxOutputTokens: 2048 },
    }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`gemini audio ${res.status}: ${detail.slice(0, 180)}`)
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  return (data.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim()
}

// =========================================================================
// 4. HuggingFace Fallback
// =========================================================================

async function* hfStream(
  env: Env,
  user: string,
  messages: ChatMessage[],
  temperature: number,
): AsyncGenerator<string> {
  if (!env.HF_TOKEN) throw new Error('huggingface not configured')
  const words = user.trim().split(/\s+/).length
  const body = {
    model: env.HF_MODEL || DEFAULT_HF_MODEL,
    messages,
    temperature,
    max_tokens: Math.min(4096, Math.max(256, words * 4 + 120)),
  }
  const res = await fetch(HF_CHAT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.HF_TOKEN}` },
    body: JSON.stringify(body),
  })
  const text = await res.text().catch(() => '')
  if (!res.ok) throw new Error(`huggingface ${res.status} ${text.slice(0, 300)}`)
  const obj = JSON.parse(text) as { choices?: Array<{ message?: { content?: string } }> }
  const content = obj?.choices?.[0]?.message?.content
  if (typeof content === 'string' && content.trim()) yield content.trim()
  else throw new Error('huggingface returned no text')
}

// =========================================================================
// 5. Transcription Endpoint (`POST /transcribe`)
// =========================================================================

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

async function handleTranscribe(request: Request, env: Env): Promise<Response> {
  let audioBase64 = ''
  let mimeType = 'audio/webm'
  let language = 'fa'
  let prompt = 'متن فارسی با املای استاندارد، نیم‌فاصله و نشانه‌گذاری دقیق.'
  let provider = 'whisper'

  const contentType = request.headers.get('Content-Type') || ''
  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData()
    const file = form.get('audio')
    if (!file || typeof file === 'string') return json(400, { error: 'missing audio file' })
    const blob = file as File
    mimeType = blob.type || 'audio/webm'
    audioBase64 = arrayBufferToBase64(await blob.arrayBuffer())
    const langVal = form.get('language')
    if (typeof langVal === 'string' && langVal.trim()) language = langVal.trim()
    const provVal = form.get('provider')
    if (typeof provVal === 'string' && provVal.trim()) provider = provVal.trim()
  } else {
    let body: {
      audioBase64?: string
      mimeType?: string
      language?: string
      prompt?: string
      provider?: string
    }
    try {
      body = await request.json()
    } catch {
      return json(400, { error: 'invalid json' })
    }
    audioBase64 = (body.audioBase64 ?? '').replace(/^data:[^;]+;base64,/, '').trim()
    if (body.mimeType) mimeType = body.mimeType
    if (body.language) language = body.language
    if (body.prompt) prompt = body.prompt
    if (body.provider) provider = body.provider
  }

  if (!audioBase64) return json(400, { error: 'empty audio' })
  // Limit raw base64 size (~12 MB audio)
  if (audioBase64.length > 16_000_000) return json(413, { error: 'audio too large' })

  const cfAccountId = request.headers.get('X-CF-Account-Id')?.trim()
  const cfApiToken = request.headers.get('X-CF-Api-Token')?.trim()
  const userGeminiKey = request.headers.get('X-Gemini-Key')?.trim()

  const errors: string[] = []

  // 1. If user supplied their own Cloudflare token, run Whisper Large v3 Turbo on their account
  if (cfAccountId && cfApiToken) {
    try {
      const res = await runByoCloudflareTranscribe(cfAccountId, cfApiToken, audioBase64, language, prompt)
      return json(200, { text: res.text, provider: 'byo-cloudflare', model: res.model })
    } catch (e) {
      errors.push(errorMessage(e))
    }
  }

  // 2. If explicitly requested Gemini Audio (and key available)
  const geminiKey = userGeminiKey || env.GEMINI_API_KEY
  if (provider === 'gemini' && geminiKey) {
    try {
      const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
      const text = await transcribeWithGemini(geminiKey, model, audioBase64, mimeType, language)
      return json(200, { text, provider: 'gemini-audio', model })
    } catch (e) {
      errors.push(errorMessage(e))
    }
  }

  // 3. Hosted Cloudflare Workers AI Whisper Large v3 Turbo (zero external key!)
  if (env.AI) {
    try {
      const out = (await env.AI.run(DEFAULT_WHISPER_MODEL, {
        audio: audioBase64,
        language: language.slice(0, 2) || 'fa',
        task: 'transcribe',
        initial_prompt: prompt,
      })) as { text?: string }
      const text = (out?.text ?? '').trim()
      if (text) return json(200, { text, provider: 'workersai-whisper', model: DEFAULT_WHISPER_MODEL })
    } catch (e) {
      errors.push(`whisper-turbo: ${errorMessage(e)}`)
      // Fallback to classic Whisper on Workers AI (expects number[] byte array)
      try {
        const bytes = Array.from(base64ToUint8Array(audioBase64))
        const out = (await env.AI.run(FALLBACK_WHISPER_MODEL, {
          audio: bytes,
        })) as { text?: string }
        const text = (out?.text ?? '').trim()
        if (text) return json(200, { text, provider: 'workersai-whisper', model: FALLBACK_WHISPER_MODEL })
      } catch (e2) {
        errors.push(`whisper-base: ${errorMessage(e2)}`)
      }
    }
  }

  // 4. Fallback to Gemini Audio if Whisper failed and Gemini key is configured
  if (geminiKey) {
    try {
      const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
      const text = await transcribeWithGemini(geminiKey, model, audioBase64, mimeType, language)
      return json(200, { text, provider: 'gemini-audio', model })
    } catch (e) {
      errors.push(errorMessage(e))
    }
  }

  return json(502, { error: errors.join(' | ') || 'no transcription backend configured' })
}

// =========================================================================
// 6. Routing & Failover
// =========================================================================

interface BackendProducer {
  id: string
  make: () => AsyncGenerator<string>
}

function backendsInOrder(
  env: Env,
  requested: string,
  user: string,
  messages: ChatMessage[],
  temperature: number,
  requestedModel: unknown,
): BackendProducer[] {
  const list: BackendProducer[] = []
  const push = (producer: BackendProducer) => {
    if (!list.some((p) => p.id === producer.id)) list.push(producer)
  }

  const askedForWorkersAi =
    requested === 'workersai' || requested === 'cloudflare' || requested === ''
  const workersai = {
    id: 'workersai',
    make: () =>
      workersAiStream(
        env,
        user,
        messages,
        temperature,
        resolveWorkersAiModel(env, requestedModel, askedForWorkersAi),
      ),
  }
  const gemini = {
    id: 'gemini',
    make: () => geminiStream(env, user, messages, temperature),
  }
  const hf = {
    id: 'hf',
    make: () => hfStream(env, user, messages, temperature),
  }

  // Explicit request comes first; otherwise Cloudflare Workers AI is #1 default.
  if (requested === 'gemini' && env.GEMINI_API_KEY) push(gemini)
  if (askedForWorkersAi && env.AI) push(workersai)
  if ((requested === 'hf' || requested === 'huggingface') && env.HF_TOKEN) push(hf)

  // Failover chain: Workers AI → Gemini → HF
  if (env.AI) push(workersai)
  if (env.GEMINI_API_KEY) push(gemini)
  if (env.HF_TOKEN) push(hf)
  return list
}

function streamResponse(
  it: AsyncGenerator<string>,
  first: IteratorResult<string>,
  backendId: string,
): Response {
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(sseLine(obj))
      try {
        let cur = first
        while (!cur.done) {
          if (cur.value) send({ text: cur.value })
          cur = await it.next()
        }
        send({ done: true, backend: backendId })
      } catch (e) {
        send({ error: errorMessage(e) })
      } finally {
        controller.close()
      }
    },
  })
  return new Response(body, { headers: { ...CORS_HEADERS, ...SSE_HEADERS } })
}

async function answer(producers: BackendProducer[], wantStream: boolean): Promise<Response> {
  let lastError = 'no model backend configured'
  for (const producer of producers) {
    const it = producer.make()
    let first: IteratorResult<string>
    try {
      first = await it.next()
    } catch (e) {
      lastError = errorMessage(e)
      continue
    }

    if (wantStream) return streamResponse(it, first, producer.id)

    let text = ''
    let cur = first
    try {
      while (!cur.done) {
        if (cur.value) text += cur.value
        cur = await it.next()
      }
    } catch (e) {
      lastError = errorMessage(e)
      continue
    }
    if (!text.trim()) {
      lastError = `${producer.id} returned no text`
      continue
    }
    return json(200, {
      backend: producer.id,
      choices: [{ message: { role: 'assistant', content: text } }],
    })
  }
  return json(502, { error: lastError })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (request.method === 'GET' && (path === '/' || path === '/health')) {
      return json(200, {
        ok: true,
        version: WORKER_VERSION,
        defaultModel: env.WORKERS_AI_MODEL || DEFAULT_WORKERS_AI_MODEL,
        models: Array.from(ALLOWED_CF_MODELS),
        transcribe: Boolean(env.AI || env.GEMINI_API_KEY),
        backends: [
          ...(env.AI ? ['workersai'] : []),
          ...(env.GEMINI_API_KEY ? ['gemini'] : []),
          ...(env.HF_TOKEN ? ['hf'] : []),
        ],
      })
    }

    if (request.method !== 'POST') {
      return json(405, { error: 'method not allowed' })
    }

    const origin = request.headers.get('Origin')
    const allowed = (env.ALLOWED_ORIGINS ?? DEFAULT_ALLOWED_ORIGINS.join(','))
      .split(',')
      .map((s) => s.trim())
    if (origin && !originAllowed(origin, allowed)) {
      return json(403, { error: 'origin not allowed' })
    }

    if (path === '/transcribe') {
      return handleTranscribe(request, env)
    }

    let body: {
      backend?: string
      model?: string
      stream?: boolean
      messages?: ChatMessage[]
      temperature?: number
    }
    try {
      body = await request.json()
    } catch {
      return json(400, { error: 'invalid json' })
    }

    const messages = Array.isArray(body.messages) ? body.messages : []
    const user = messages
      .filter((m) => m.role === 'user')
      .map((m) => String(m.content ?? ''))
      .join('\n')
    if (!user.trim()) return json(400, { error: 'no user message' })
    if (user.length > 20_000) return json(413, { error: 'text too long' })

    const temperature = typeof body.temperature === 'number' ? body.temperature : 0.3

    // Optional BYO Cloudflare Account ID + API Token pass-through (zero CORS for web users!)
    const cfAccountId = request.headers.get('X-CF-Account-Id')?.trim()
    const cfApiToken = request.headers.get('X-CF-Api-Token')?.trim()
    if (cfAccountId && cfApiToken) {
      const words = user.trim().split(/\s+/).length
      const maxTokens = Math.min(8192, Math.max(2048, words * 8 + 512))
      const requestedModel = typeof body.model === 'string' ? body.model : DEFAULT_WORKERS_AI_MODEL
      const byoProducer: BackendProducer = {
        id: 'byo-cloudflare',
        make: async function* () {
          yield await runByoCloudflareEdit(
            cfAccountId,
            cfApiToken,
            requestedModel,
            messages,
            maxTokens,
            temperature,
          )
        },
      }
      return answer([byoProducer], body.stream === true)
    }

    const requested = typeof body.backend === 'string' ? body.backend.trim() : ''
    const producers = backendsInOrder(env, requested, user, messages, temperature, body.model)
    return answer(producers, body.stream === true)
  },
}
