// The online editing engine — supports:
// 1. Hosted Cloudflare Worker (default: Workers AI Llama 3.3 / Gemma 4 / Gemma 3 / Mistral)
// 2. BYO Cloudflare Account ID + API Token (via Worker pass-through on Web or direct on Native)
// 3. Direct Google Gemini API (user's free key)
// 4. Direct Groq API (user's free key, Llama 3.3 70B / Qwen 3 32B)
// 5. Local Mac / Desktop OpenAI-compatible server (oMLX, Ollama, LM Studio)

import type { WritingMode } from '../modes'
import { buildConstraintSuffix, readWritingPreferences } from '../preferences'
import { HARDENING_RULE, ONLINE_RULES, looksBroken, cleanOutput } from './editing'

export { ONLINE_RULES, cleanOutput } from './editing'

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
  /** Called with the accumulated streamed text so far (full string, not delta). */
  onPartial?: (fullText: string) => void
}

function stripThinking(value: string): string {
  return value.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
}

function sseDelta(obj: Record<string, unknown>): string {
  if (typeof obj?.text === 'string' && obj.text) return obj.text
  const choices = obj?.choices as Array<{ delta?: { content?: string } }> | undefined
  return choices?.[0]?.delta?.content ?? ''
}

function parseSseLine(line: string): Record<string, unknown> | null {
  const t = line.trim()
  if (!t.startsWith('data:')) return null
  const payload = t.slice(5).trim()
  if (!payload || payload === '[DONE]') return null
  try {
    return JSON.parse(payload) as Record<string, unknown>
  } catch {
    return null
  }
}

async function request(
  endpoint: string,
  body: unknown,
  extraHeaders: Record<string, string> = {},
  onPartial?: (fullText: string) => void,
): Promise<string> {
  const controller = new AbortController()
  const headTimer = window.setTimeout(() => controller.abort(), 32_000)
  let res: Response
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } finally {
    window.clearTimeout(headTimer)
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`سرور پاسخ ${res.status} داد${detail ? `: ${detail.slice(0, 120)}` : ''}`)
  }

  const ctype = res.headers.get('content-type') ?? ''
  if (ctype.includes('application/json')) {
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
      output?: string
      error?: string
    }
    if (data.error) throw new Error(data.error)
    const out = stripThinking(data.choices?.[0]?.message?.content ?? data.output ?? '')
    if (!out) throw new Error('مدل متنی برنگرداند')
    onPartial?.(out)
    return out
  }

  if (!res.body) throw new Error('پاسخ سرور خالی بود')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  let inactivity = window.setTimeout(() => controller.abort(), 32_000)
  const touch = () => {
    window.clearTimeout(inactivity)
    inactivity = window.setTimeout(() => controller.abort(), 32_000)
  }

  const consume = (block: string): { delta: string; done: boolean; error?: string } => {
    let delta = ''
    for (const line of block.split('\n')) {
      const obj = parseSseLine(line)
      if (!obj) continue
      if (obj.error) return { delta, done: false, error: String(obj.error) }
      const piece = sseDelta(obj)
      if (piece) delta += piece
      if (obj.done === true) return { delta, done: true }
    }
    return { delta, done: false }
  }

  try {
    for (;;) {
      let done: boolean
      let value: Uint8Array | undefined
      try {
        const read = await reader.read()
        done = read.done
        value = read.value
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') {
          throw new Error('زمان انتظار سرور به پایان رسید')
        }
        throw e
      }
      touch()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx = buffer.indexOf('\n\n')
      while (idx !== -1) {
        const block = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        const parsed = consume(block)
        if (parsed.error) throw new Error(parsed.error)
        if (parsed.delta) {
          text += parsed.delta
          onPartial?.(stripThinking(text))
        }
        if (parsed.done) return stripThinking(text)
        idx = buffer.indexOf('\n\n')
      }
    }
    const tail = consume(buffer)
    if (tail.error) throw new Error(tail.error)
    if (tail.delta) {
      text += tail.delta
      onPartial?.(stripThinking(text))
    }
  } finally {
    window.clearTimeout(inactivity)
  }
  const out = stripThinking(text)
  if (!out) throw new Error('مدل متنی برنگرداند')
  return out
}

async function callGeminiDirect(
  input: string,
  mode: WritingMode,
  apiKey: string,
  modelName = 'gemini-2.5-flash',
  onPartial?: (fullText: string) => void,
): Promise<string> {
  const model = modelName.includes('gemini') ? modelName : 'gemini-2.5-flash'
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
  const systemPrompt = `${mode.instruction}\n\n${ONLINE_RULES}`
  const userContent = `متن زیر را بدون هیچ توضیح اضافه، مقدمه یا گیومه، فقط به سبک «${mode.label}» بازنویسی کن:\n\n${input}`

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userContent }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`خطای گوگل جمینی (${res.status}): ${detail.slice(0, 140)}`)
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text || !text.trim()) throw new Error('گوگل جمینی متنی برنگرداند')
  const cleaned = cleanOutput(text)
  onPartial?.(cleaned)
  return cleaned
}

async function callGroqDirect(
  input: string,
  mode: WritingMode,
  apiKey: string,
  modelName = 'llama-3.3-70b-versatile',
  onPartial?: (fullText: string) => void,
): Promise<string> {
  const url = 'https://api.groq.com/openai/v1/chat/completions'
  const systemPrompt = `${mode.instruction}\n\n${ONLINE_RULES}`
  const userContent = `متن زیر را بدون هیچ توضیح اضافه، مقدمه یا گیومه، فقط به سبک «${mode.label}» بازنویسی کن:\n\n${input}`
  const safeModel = !modelName || modelName === 'qwen-2.5-32b' ? 'llama-3.3-70b-versatile' : modelName

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: safeModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      temperature: 0.3,
      max_tokens: 2048,
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`خطای Groq (${res.status}): ${detail.slice(0, 140)}`)
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const text = stripThinking(data.choices?.[0]?.message?.content ?? '')
  if (!text) throw new Error('Groq متنی برنگرداند')
  const cleaned = cleanOutput(text)
  onPartial?.(cleaned)
  return cleaned
}

async function callCustomEndpoint(
  input: string,
  mode: WritingMode,
  endpoint: string,
  modelName = 'gemma3:4b',
  onPartial?: (fullText: string) => void,
): Promise<string> {
  const ep = endpoint.replace(/\/+$/, '')
  const url = ep.endsWith('/chat/completions') ? ep : `${ep}/chat/completions`
  const systemPrompt = `${mode.instruction}\n\n${ONLINE_RULES}`
  const userContent = `متن زیر را بدون هیچ توضیح اضافه، مقدمه یا گیومه، فقط به سبک «${mode.label}» بازنویسی کن:\n\n${input}`

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: modelName || 'gemma3:4b',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      temperature: 0.3,
      // Prevent Qwen3.x on oMLX / LM Studio from returning empty content due to thinking budget
      chat_template_kwargs: { enable_thinking: false },
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`خطای سرور محلی (${res.status}): ${detail.slice(0, 140)}`)
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const text = stripThinking(data.choices?.[0]?.message?.content ?? '')
  if (!text) throw new Error('سرور محلی پاسخی نداد')
  const cleaned = cleanOutput(text)
  onPartial?.(cleaned)
  return cleaned
}

export async function editOnline(
  input: string,
  mode: WritingMode,
  opts: OnlineOptions,
): Promise<string> {
  // Apply user Length, Intensity, and Personal Glossary constraints transparently
  const extra = buildConstraintSuffix(readWritingPreferences())
  const effectiveMode: WritingMode = extra
    ? { ...mode, instruction: `${mode.instruction}\n${extra}` }
    : mode

  // 1. Explicit Direct Gemini API
  if (opts.backend === 'direct-gemini' && opts.geminiApiKey?.trim()) {
    return callGeminiDirect(input, effectiveMode, opts.geminiApiKey.trim(), opts.model, opts.onPartial)
  }

  // 2. Explicit Direct Groq API
  if (opts.backend === 'direct-groq' && opts.groqApiKey?.trim()) {
    return callGroqDirect(input, effectiveMode, opts.groqApiKey.trim(), opts.model, opts.onPartial)
  }

  // 3. Local Mac / Desktop server (oMLX, Ollama, LM Studio)
  if (opts.backend === 'local-ollama' && opts.customEndpoint?.trim()) {
    return callCustomEndpoint(input, effectiveMode, opts.customEndpoint.trim(), opts.customModel, opts.onPartial)
  }

  // 4. Cloudflare Worker (Hosted Workers AI, BYO Cloudflare Token pass-through, or Custom Worker)
  const endpoint = opts.endpoint.replace(/\/+$/, '')
  const system = `${effectiveMode.instruction}\n\n${ONLINE_RULES}`
  const userContent = `متن زیر را بدون هیچ توضیح اضافه، مقدمه یا گیومه، فقط به سبک «${mode.label}» بازنویسی کن:\n\n${input}`

  const extraHeaders: Record<string, string> = {}
  if (
    opts.backend === 'byo-cloudflare' &&
    opts.cloudflareAccountId?.trim() &&
    opts.cloudflareApiToken?.trim()
  ) {
    extraHeaders['X-CF-Account-Id'] = opts.cloudflareAccountId.trim()
    extraHeaders['X-CF-Api-Token'] = opts.cloudflareApiToken.trim()
  }

  const body = {
    model: opts.model || '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    backend: opts.backend === 'gemini' ? 'gemini' : 'workersai',
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
    temperature: 0.3,
    stream: true,
  }

  let out = await request(endpoint, body, extraHeaders, opts.onPartial)
  out = cleanOutput(out)
  if (!looksBroken(out, input, mode)) return out

  const retry = await request(
    endpoint,
    {
      ...body,
      temperature: 0.1,
      messages: [
        { role: 'system', content: `${system}\n\n${HARDENING_RULE}` },
        {
          role: 'user',
          content: `متن بازنویسی شود:\n\n${input}\n\nفقط متن نهایی را بدون هیچ کلمه اضافه‌ای بنویس.`,
        },
      ],
    },
    extraHeaders,
    opts.onPartial,
  )
  const cleanedRetry = cleanOutput(retry)
  if (looksBroken(cleanedRetry, input, mode)) {
    throw new Error('مدل آنلاین پاسخ معتبری بازنگرداند.')
  }
  return cleanedRetry
}
