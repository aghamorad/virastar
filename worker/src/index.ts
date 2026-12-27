// Public Persian editor relay. A request has exactly one selected data recipient.

export interface Env {
  REQUEST_LIMIT?: { limit: (options: { key: string }) => Promise<{ success: boolean }> }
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
const SSE_HEADERS = { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' }
const CORS_HEADERS = {
  'Cache-Control': 'no-store',
  Vary: 'Origin',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-CF-Account-Id, X-CF-Api-Token, X-Gemini-Key',
}

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const HF_CHAT_URL = 'https://api-inference.huggingface.co/v1/chat/completions'

// Proven high-quality Persian models on Cloudflare Workers AI:
const DEFAULT_WORKERS_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
const DEFAULT_WHISPER_MODEL = '@cf/openai/whisper-large-v3-turbo'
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

// Origin is a browser privacy control, not authentication. Native clients have
// no Origin; all chargeable calls also require the edge rate-limit binding.
function originAllowed(origin: string, allowed: string[]): boolean {
  return allowed.includes(origin) ||
    ['capacitor://localhost','ionic://localhost','https://localhost','http://localhost'].includes(origin) ||
    /^chrome-extension:\/\/[a-p]{32}$/.test(origin)
}
function withOrigin(response: Response, origin: string | null): Response {
  if (origin) response.headers.set('Access-Control-Allow-Origin',origin)
  return response
}
class InputError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
async function boundedBody(request: Request | Response, limit: number): Promise<ArrayBuffer> {
  const size = request.headers.get('Content-Length')
  if (size && Number(size) > limit) throw new InputError(413,'request too large')
  if (!request.body) throw new InputError(400,'missing body')
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    for (;;) {
      const next = await reader.read()
      if (next.done) break
      length += next.value.byteLength
      if (length > limit) { await reader.cancel(); throw new InputError(413,'request too large') }
      chunks.push(next.value)
    }
  } finally { reader.releaseLock() }
  const bytes = new Uint8Array(length)
  let at = 0
  for (const chunk of chunks) { bytes.set(chunk,at); at += chunk.byteLength }
  return bytes.buffer
}

interface ChatMessage {
  role?: string
  content?: unknown
}

// Do not strip scripts, punctuation, or literal markup from a writer's text.
function editContent(text: string): string {
  if (text.length > 100_000 || !text.trim()) throw Error('invalid provider response')
  return text
}

// Extract text from any Workers AI response shape:
// - legacy `{ response: "..." }`
// - OpenAI-compatible `{ choices: [{ delta: { content } }] }` or `{ choices: [{ message: { content } }] }`
// - `{ result: { response: "..." } }` or `{ result: { choices: [...] } }`
function extractTextFromAnyShape(obj: any): string {
  if (!obj) return ''
  const reason = obj?.choices?.[0]?.finish_reason
  if (reason != null && reason !== 'stop') throw Error('incomplete edit')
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
  const safeModel = ALLOWED_CF_MODELS.has(model) ? model : DEFAULT_WORKERS_AI_MODEL
  const url = `https://api.cloudflare.com/client/v4/accounts/${safeAccount}/ai/run/${safeModel}`

  const res = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45_000),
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
  if (!res.ok) throw new Error('upstream rejected request')
  const raw = new TextDecoder().decode(await boundedBody(res,512_000))
  let parsed: any
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('cloudflare api returned invalid json')
  }
  if (parsed?.success === false) {
    throw new Error('upstream rejected request')
  }
  const text = editContent(extractTextFromAnyShape(parsed))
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
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45_000),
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
  if (!res.ok) throw new Error('upstream rejected request')
  const raw = new TextDecoder().decode(await boundedBody(res,512_000))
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
  // Normalize complete Workers AI response shapes before emitting our own SSE.
  const out = (await env.AI.run(model, {
    messages,
    max_tokens: maxTokens,
    temperature,
    stream: false,
  })) as any
  const text = editContent(extractTextFromAnyShape(out))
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

  yield await runWorkersAiOnce(env, model, messages, maxTokens, temperature)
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


  const payload: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { temperature, maxOutputTokens },
  }
  if (system.trim()) payload.systemInstruction = { parts: [{ text: system }] }

  const res = await fetch(
    `${GEMINI_BASE}/models/${model}:streamGenerateContent?alt=sse`,
    {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45_000),
      headers: { ...JSON_HEADERS, 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload),
    },
  )
  if (!res.ok) {
    throw new Error('upstream rejected request')
  }
  if (!res.body) throw new Error('gemini returned an empty response body')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let emitted = false
  let characters = 0
  try {
    for (;;) {
      const chunk = await reader.read()
      buffer += chunk.done ? decoder.decode() : decoder.decode(chunk.value, {stream:true})
      if (buffer.length > 256_000) throw Error('upstream event too large')
      let end: number
      while ((end = buffer.indexOf('\n')) >= 0 || (chunk.done && buffer.length)) {
        const line = (end < 0 ? buffer : buffer.slice(0,end)).trim()
        buffer = end < 0 ? '' : buffer.slice(end+1)
        if (!line.startsWith('data:')) continue
        const packet = JSON.parse(line.slice(5).trim())
        const candidate = packet?.candidates?.[0]
        if (packet.error || packet.promptFeedback?.blockReason) throw Error('upstream rejected edit')
        if (candidate?.finishReason && candidate.finishReason !== 'STOP') throw Error('upstream incomplete')
        for (const part of candidate?.content?.parts ?? []) {
          if (part.thought !== true && typeof part.text === 'string' && part.text) {
            characters += part.text.length
            if (characters > 100_000) throw Error('upstream output too large')
            emitted = true
            yield part.text
          }
        }
        if (candidate?.finishReason === 'STOP' && emitted) return
      }
      if (chunk.done) throw Error('upstream closed before completion')
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock() }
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
  const url = `${GEMINI_BASE}/models/${model}:generateContent`
  const res = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45_000),
    headers: { ...JSON_HEADERS, 'x-goog-api-key': apiKey },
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
    throw new Error('upstream rejected audio')
  }
  const candidate = (await res.json() as any)?.candidates?.[0]
  if (candidate?.finishReason !== 'STOP') throw Error('incomplete transcript')
  return (candidate.content?.parts ?? []).filter((p: any) => !p.thought && typeof p.text === 'string').map((p: any) => p.text).join('').trim()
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
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45_000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.HF_TOKEN}` },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('upstream rejected request')
  const text = new TextDecoder().decode(await boundedBody(res,512_000))
  const obj = JSON.parse(text) as { choices?: Array<{ message?: { content?: string } }> }
  const content = extractTextFromAnyShape(obj)
  if (typeof content === 'string') yield editContent(content)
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

async function handleTranscribe(request: Request, env: Env, bytes: ArrayBuffer): Promise<Response> {
  const media = request.headers.get('Content-Type') || ''
  let audio: string, mime: string, language: string, prompt: string, provider: string
  try {
    if (media.toLowerCase().startsWith('multipart/form-data;')) {
      const form = await new Response(bytes,{headers:{'Content-Type':media}}).formData()
      const file = form.get('audio')
      if (!file || typeof file === 'string') return json(400,{error:'missing audio'})
      audio = arrayBufferToBase64(await file.arrayBuffer()); mime = file.type || 'audio/webm'
      language = String(form.get('language') ?? 'fa'); provider = String(form.get('provider') ?? 'whisper'); prompt = ''
    } else {
      const data = JSON.parse(new TextDecoder().decode(bytes))
      audio = data.audioBase64; mime = data.mimeType ?? 'audio/webm'; language = data.language ?? 'fa'
      provider = data.provider ?? 'whisper'; prompt = data.prompt ?? ''
    }
  } catch { return json(400,{error:'invalid audio request'}) }
  if (typeof audio !== 'string' || !audio.length || audio.length > 16_000_000 ||
      audio.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio) ||
      typeof mime !== 'string' || !/^audio\/[a-zA-Z0-9.+-]+(?:;[a-zA-Z0-9= ,.-]+)?$/.test(mime) ||
      !['fa','fa-IR','fa-en','en','en-US'].includes(language) || typeof prompt !== 'string' || prompt.length > 1000 ||
      !['whisper','gemini'].includes(provider)) return json(400,{error:'invalid audio request'})
  const cf = request.headers.get('X-CF-Account-Id')
  const token = request.headers.get('X-CF-Api-Token')
  const key = request.headers.get('X-Gemini-Key')
  if ((cf && provider !== 'whisper') || (key && provider !== 'gemini')) return json(400,{error:'credentials do not match selected provider'})
  try {
    if (cf && token) {
      const result = await runByoCloudflareTranscribe(cf,token,audio,language,prompt)
      return json(200,{...result,provider:'byo-cloudflare'})
    }
    if (provider === 'gemini') {
      const apiKey = key || env.GEMINI_API_KEY
      if (!apiKey) return json(503,{error:'selected transcription service is not configured'})
      const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
      return json(200,{text:await transcribeWithGemini(apiKey,model,audio,mime,language),model,provider:'gemini-audio'})
    }
    if (!env.AI) return json(503,{error:'selected transcription service is not configured'})
    const result = await env.AI.run(DEFAULT_WHISPER_MODEL,{audio,language:language.slice(0,2),task:'transcribe',initial_prompt:prompt}) as {text?:string}
    if (typeof result?.text !== 'string') throw Error('invalid transcript')
    return json(200,{text:result.text,provider:'workersai-whisper',model:DEFAULT_WHISPER_MODEL})
  } catch { return json(502,{error:'selected transcription service failed'}) }
}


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

  // No cross-provider fallthrough, even when multiple keys are configured.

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
        let cur: IteratorResult<string> = first
        while (!cur.done) {
          if (cur.value) send({ text: cur.value })
          cur = await it.next()
        }
        send({ done: true, backend: backendId })
      } catch (e) {
        send({ error: 'selected editing service did not finish' })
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
      lastError = 'selected editing service failed'
      continue
    }

    if (first.done) { lastError = 'selected service returned no content'; continue }
    if (wantStream) return streamResponse(it, first, producer.id)

    let text = ''
    let cur: IteratorResult<string> = first
    try {
      while (!cur.done) {
        if (cur.value) text += cur.value
        cur = await it.next()
      }
    } catch (e) {
      lastError = 'selected editing service failed'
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

async function route(request: Request, env: Env, path: string): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:CORS_HEADERS})
    if (request.method === 'GET' && (path === '/' || path === '/health')) {
      return json(200,{ok:true,version:WORKER_VERSION,defaultModel:env.WORKERS_AI_MODEL || DEFAULT_WORKERS_AI_MODEL,
        models:[...ALLOWED_CF_MODELS],transcribe:Boolean(env.AI || env.GEMINI_API_KEY),
        backends:[...(env.AI?['workersai']:[]),...(env.GEMINI_API_KEY?['gemini']:[]),...(env.HF_TOKEN?['hf']:[])]})
    }
    if (!['/','/edit','/transcribe'].includes(path)) return json(404,{error:'not found'})
    if (request.method !== 'POST') return json(405,{error:'method not allowed'})
    if (!env.REQUEST_LIMIT) return json(503,{error:'request limit not configured'})
    const limit = await env.REQUEST_LIMIT.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'})
    if (!limit.success) return json(429,{error:'request limit reached; try again later'})
    const content = request.headers.get('Content-Type')?.toLowerCase().split(';')[0].trim()
    if (content !== 'application/json' && !(path === '/transcribe' && content === 'multipart/form-data')) return json(415,{error:'unsupported request format'})
    const cf = request.headers.get('X-CF-Account-Id'), token = request.headers.get('X-CF-Api-Token'), gem = request.headers.get('X-Gemini-Key')
    if ((cf !== null || token !== null) && (!cf || !/^[a-f0-9]{32}$/i.test(cf) || !token?.trim() || token.length > 512 || gem !== null))
      return json(400,{error:'invalid Cloudflare credential pair'})
    if (gem !== null && (path !== '/transcribe' || !gem.trim() || gem.length > 256)) return json(400,{error:'unexpected credential'})
    const bytes = await boundedBody(request,path === '/transcribe' ? 16_100_000 : 100_000)
    if (path === '/transcribe') return handleTranscribe(request,env,bytes)
    let body
    try { body = JSON.parse(new TextDecoder().decode(bytes)) } catch { return json(400,{error:'invalid JSON'}) }
    if (!Array.isArray(body?.messages) || body.messages.length > 16) return json(400,{error:'invalid chat messages'})
    const messages: ChatMessage[] = body.messages
    if (messages.some(m => !m || !['user','system','assistant'].includes(m.role ?? '') || typeof m.content !== 'string'))
      return json(400,{error:'invalid chat messages'})
    if (messages.reduce((n,m)=>n+(m.content as string).length,0)>20_000) return json(413,{error:'text too long'})


    const user = messages
      .filter((m) => m.role === 'user')
      .map((m) => String(m.content ?? ''))
      .join('\n')
    if (!user.trim()) return json(400, { error: 'no user message' })
    if (user.length > 20_000) return json(413, { error: 'text too long' })

    const temperature = body.temperature ?? 0.3
    if (typeof temperature !== 'number' || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) return json(400,{error:'invalid temperature'})
    if (body.backend !== undefined && !['workersai','cloudflare','gemini','hf','huggingface'].includes(body.backend)) return json(400,{error:'unknown provider'})
    if (cf && body.backend && !['workersai','cloudflare'].includes(body.backend)) return json(400,{error:'credentials do not match selected provider'})
    if (body.model !== undefined && (typeof body.model !== 'string' || body.model.length > 120 || (body.model.startsWith('@cf/') && !ALLOWED_CF_MODELS.has(body.model)))) return json(400,{error:'unsupported model'})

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
    if (!producers.length) return json(503,{error:'selected editing service unavailable'})
    return answer(producers, body.stream === true)
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin')
    const allowed = (env.ALLOWED_ORIGINS ?? DEFAULT_ALLOWED_ORIGINS.join(',')).split(',').map(s=>s.trim())
    if (origin !== null && !originAllowed(origin,allowed)) return json(403,{error:'origin not allowed'})
    try {
      return withOrigin(await route(request,env,new URL(request.url).pathname.replace(/\/+$/,'') || '/'),origin)
    } catch (error) {
      return withOrigin(error instanceof InputError ? json(error.status,{error:error.message}) : json(503,{error:'service unavailable'}),origin)
    }
  }
}
