// Every edit selects exactly one route. Connection and content failures can
// surface to the rules fallback, never to an unselected provider.
import type { WritingMode } from '../modes'
import { buildConstraintSuffix, readWritingPreferences } from '../preferences'
import { cleanOutput, HARDENING_RULE, looksBroken, ONLINE_RULES } from './editing'
import { localCompletionsURL, workerURL } from './endpoints'
export { cleanOutput, ONLINE_RULES } from './editing'

export interface OnlineOptions {
  endpoint: string
  model: string
  backend?: string
  cloudflareAccountId?: string
  cloudflareApiToken?: string
  geminiApiKey?: string
  groqApiKey?: string
  customEndpoint?: string
  customModel?: string
  signal?: AbortSignal
  onPartial?: (fullText: string) => void
}

const noText = () => new Error('مدل پاسخ کامل و معتبری نداد.')
function stripThinking(v: unknown): string {
  if (typeof v !== 'string') throw noText()
  return v.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim()
}
function badFinish(reason: unknown) {
  return reason != null && reason !== '' && !['stop', 'STOP'].includes(String(reason))
}

// Accept our Worker's explicit done packet and OpenAI's [DONE]. EOF alone
// cannot distinguish a completed edit from a dropped connection.
async function readStream(res: Response, signal: AbortSignal, partial?: (s: string) => void): Promise<string> {
  if (!res.body) throw noText()
  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let buffer = '', text = ''
  const consume = (line: string) => {
    if (!line.startsWith('data:')) return false
    const event = line.slice(5).trim()
    if (!event) return false
    if (event === '[DONE]') return true
    const v = JSON.parse(event)
    if (
      !v || typeof v !== 'object' || Array.isArray(v) || v.error || badFinish(v.choices?.[0]?.finish_reason)
    ) throw noText()
    const delta = v.text ?? v.choices?.[0]?.delta?.content
    if (delta != null && typeof delta !== 'string') throw noText()
    if (delta) {
      text += delta
      const visible = stripThinking(text)
      if (visible) partial?.(visible)
    }
    return v.done === true
  }
  try {
    for (;;) {
      signal.throwIfAborted()
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      buffer += decoder.decode(value, { stream: !done })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop()!
      if (done && buffer) {
        lines.push(buffer)
        buffer = ''
      }
      for (const line of lines) {
        if (consume(line)) {
          const output = stripThinking(text)
          if (!output) throw noText()
          return output
        }
      }
      if (done) throw noText()
    }
  } finally {
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

export async function editOnline(input: string, mode: WritingMode, opts: OnlineOptions): Promise<string> {
  const backend = opts.backend ?? 'workersai'
  const extra = buildConstraintSuffix(readWritingPreferences())
  const system = [mode.instruction, extra, ONLINE_RULES].filter(Boolean).join('\n\n')
  const user = `متن زیر را بدون هیچ توضیح اضافه، فقط به سبک «${mode.label}» بازنویسی کن:\n\n${input}`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let url: string
  let model = opts.model
  const gemini = backend === 'direct-gemini'
  const worker = ['workersai', 'byo-cloudflare', 'custom-worker', 'gemini'].includes(backend)
  if (gemini) {
    if (!opts.geminiApiKey?.trim()) throw new Error('کلید جمینی وارد نشده است.')
    model = /^gemini-[\w.-]+$/.test(model) ? model : 'gemini-2.5-flash'
    url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
    headers['x-goog-api-key'] = opts.geminiApiKey.trim()
  } else if (backend === 'direct-groq') {
    if (!opts.groqApiKey?.trim()) throw new Error('کلید Groq وارد نشده است.')
    headers.Authorization = `Bearer ${opts.groqApiKey.trim()}`
    url = 'https://api.groq.com/openai/v1/chat/completions'
    if (!model || model === 'qwen-2.5-32b') model = 'llama-3.3-70b-versatile'
  } else if (backend === 'local-ollama') {
    if (!opts.customEndpoint?.trim()) throw new Error('آدرس سرور محلی وارد نشده است.')
    url = localCompletionsURL(opts.customEndpoint)
    model = opts.customModel?.trim() || 'gemma3:4b'
  } else if (worker) {
    url = workerURL(opts.endpoint, backend)
    if (backend === 'byo-cloudflare') {
      if (!opts.cloudflareAccountId?.trim() || !opts.cloudflareApiToken?.trim()) {
        throw new Error('مشخصات حساب کلودفلر کامل نیست.')
      }
      headers['X-CF-Account-Id'] = opts.cloudflareAccountId.trim()
      headers['X-CF-Api-Token'] = opts.cloudflareApiToken.trim()
    }
  } else throw new Error('مسیر ویرایش شناخته نشد.')

  for (let attempt = 0; attempt < (worker ? 2 : 1); attempt++) {
    opts.signal?.throwIfAborted()
    const timeout = AbortSignal.timeout(64_000)
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout
    const instruction = attempt ? system + '\n\n' + HARDENING_RULE : system
    const body = gemini
      ? {
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
      }
      : {
        model,
        messages: [{ role: 'system', content: instruction }, { role: 'user', content: user }],
        temperature: attempt ? 0.1 : 0.3,
        ...(worker ? { backend: backend === 'gemini' ? 'gemini' : 'workersai', stream: true } : {}),
        ...(backend === 'local-ollama' ? { chat_template_kwargs: { enable_thinking: false } } : {}),
        ...(backend === 'direct-groq' ? { max_tokens: 2048 } : {}),
      }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal,
    })
    signal.throwIfAborted()
    if (!res.ok) throw new Error(`سرور پاسخ ${res.status} داد.`)
    const contentType = (res.headers.get('content-type') || '').toLowerCase()
    let raw: string
    if (worker && contentType.includes('text/event-stream')) {
      raw = await readStream(res, signal, (s) => {
        signal.throwIfAborted()
        opts.onPartial?.(s)
      })
    } else {
      if (!contentType.includes('application/json')) throw noText()
      const data = await res.json()
      if (
        !data || data.error || badFinish(data.choices?.[0]?.finish_reason) ||
        badFinish(data.candidates?.[0]?.finishReason)
      ) throw noText()
      if (gemini) {
        const parts = data.candidates?.[0]?.content?.parts
        if (!Array.isArray(parts)) throw noText()
        raw = stripThinking(
          parts.filter((p) => p && !p.thought && typeof p.text === 'string').map((p) => p.text).join(''),
        )
      } else raw = stripThinking(data.choices?.[0]?.message?.content ?? (worker ? data.output : undefined))
    }
    signal.throwIfAborted()
    const result = cleanOutput(raw, input)
    if (!looksBroken(result, input, mode)) {
      opts.onPartial?.(result)
      return result
    }
  }
  throw noText()
}
