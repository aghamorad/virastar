// The in-browser offline editing engine — verified public ONNX models
// (Google Gemma 3 1B, Qwen 3 1.7B, Qwen 2.5 1.5B, Qwen 3 4B, Qwen 2.5 0.5B)
// running directly on the user's device via @huggingface/transformers + WebGPU/WASM.
// Downloaded once into browser cache, then edits work 100% offline with zero server calls.

import type { WritingMode } from '../modes'
import { HARDENING_RULE, ONLINE_RULES, brokenReasons, cleanOutput } from './editing'

export interface LocalModelSpec {
  id: string
  sizeMB: number
  label: string
  dtype: 'q4f16' | 'q4'
  isQwen3?: boolean
}

export const LOCAL_MODELS = {
  'gemma-3-1b': {
    id: 'onnx-community/gemma-3-1b-it-ONNX',
    sizeMB: 720,
    label: 'جما ۳ سبک (Gemma 3 1B)',
    dtype: 'q4f16',
  },
  'qwen3-1.7b': {
    id: 'onnx-community/Qwen3-1.7B-ONNX',
    sizeMB: 1426,
    label: 'قوِن ۳ استاندارد (Qwen 3 1.7B)',
    dtype: 'q4f16',
    isQwen3: true,
  },
  'qwen-1.5b': {
    id: 'onnx-community/Qwen2.5-1.5B-Instruct',
    sizeMB: 1222,
    label: 'قوِن ۲.۵ استاندارد (1.5B)',
    dtype: 'q4f16',
  },
  'qwen3-4b': {
    id: 'onnx-community/Qwen3-4B-ONNX',
    sizeMB: 2560,
    label: 'قوِن ۳ پیشرفته (Qwen 3 4B)',
    dtype: 'q4f16',
    isQwen3: true,
  },
  'qwen-0.5b': {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct-ONNX',
    sizeMB: 380,
    label: 'قوِن فوق‌سبک (0.5B)',
    dtype: 'q4f16',
  },
} as const satisfies Record<string, LocalModelSpec>

export type LocalModelId = keyof typeof LOCAL_MODELS

const INSTALLED_KEY = 'virastar-models-installed-v2'
const LEGACY_INSTALLED_KEY = 'virastar-model-installed'

export type ModelState = 'idle' | 'downloading' | 'ready' | 'error'

export interface ModelStatus {
  state: ModelState
  /** 0..100 while downloading, otherwise 0 or 100. */
  progress: number
  error?: string
  modelId?: LocalModelId
}

let status: ModelStatus = { state: 'idle', progress: 0 }
const listeners = new Set<() => void>()

export function getModelStatus(): ModelStatus {
  return status
}

export function subscribeModelStatus(callback: () => void): () => void {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

function setStatus(next: ModelStatus): void {
  status = next
  listeners.forEach((callback) => callback())
}

function readInstalledSet(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set()
  const set = new Set<string>()
  try {
    const raw = localStorage.getItem(INSTALLED_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) parsed.forEach((x) => typeof x === 'string' && set.add(x))
    }
    const legacy = localStorage.getItem(LEGACY_INSTALLED_KEY)
    if (legacy && legacy in LOCAL_MODELS) set.add(legacy)
  } catch {
    /* ignore */
  }
  return set
}

function writeInstalledSet(set: Set<string>): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(INSTALLED_KEY, JSON.stringify(Array.from(set)))
  } catch {
    /* storage unavailable */
  }
}

type GenerationResult = { generated_text: unknown }
type TextGenerator = (
  chats: Array<{ role: string; content: string }>,
  options: Record<string, unknown>,
) => Promise<GenerationResult | GenerationResult[]>

let pipelinePromise: Promise<TextGenerator> | null = null
let pipelineModelId: LocalModelId | null = null

type ProgressInfo = { status: string; file?: string; progress?: number; loaded?: number; total?: number }
const fileProgress = new Map<string, { loaded: number; total: number }>()

function overallProgress(): number {
  let loaded = 0
  let total = 0
  for (const entry of fileProgress.values()) {
    loaded += entry.loaded
    total += Math.max(entry.total, entry.loaded)
  }
  return total === 0 ? 0 : Math.min(99, Math.round((loaded / total) * 100))
}

async function ensureLoaded(modelId: LocalModelId, allowDownload = false): Promise<TextGenerator> {
  if (pipelinePromise && pipelineModelId === modelId) return pipelinePromise
  pipelineModelId = modelId
  fileProgress.clear()
  pipelinePromise = loadModel(modelId, allowDownload).catch((error) => {
    pipelinePromise = null
    pipelineModelId = null
    throw error
  })
  return pipelinePromise
}

async function loadModel(modelId: LocalModelId, allowDownload: boolean): Promise<TextGenerator> {
  const spec = LOCAL_MODELS[modelId]
  const transformers = await import('@huggingface/transformers')
  transformers.env.allowLocalModels = true
  transformers.env.useBrowserCache = true

  const progressCallback = (info: ProgressInfo) => {
    if (!info.file) return
    if (info.status === 'download') {
      fileProgress.set(info.file, { loaded: 0, total: 0 })
    } else if (info.status === 'progress' && typeof info.loaded === 'number') {
      fileProgress.set(info.file, { loaded: info.loaded, total: info.total ?? info.loaded })
      setStatus({ state: 'downloading', progress: overallProgress(), modelId })
    } else if (info.status === 'done' || info.status === 'ready') {
      const entry = fileProgress.get(info.file)
      if (entry) entry.loaded = entry.total
      setStatus({ state: 'downloading', progress: overallProgress(), modelId })
    }
  }

  let lastErr: unknown = null
  for (const device of ['webgpu', 'wasm'] as const) {
    try {
      const generator = (await transformers.pipeline('text-generation', spec.id, {
        local_files_only: !allowDownload,
        dtype: spec.dtype,
        device,
        progress_callback: progressCallback,
      })) as unknown as TextGenerator
      setStatus({ state: 'ready', progress: 100, modelId })
      const installed = readInstalledSet()
      installed.add(modelId)
      writeInstalledSet(installed)
      return generator
    } catch (error) {
      lastErr = error
    }
  }
  setStatus({
    state: 'error',
    progress: 0,
    error: lastErr instanceof Error ? lastErr.message : String(lastErr),
    modelId,
  })
  throw new Error('بارگذاری مدل آفلاین روی این دستگاه ممکن نشد.')
}

export function isModelReady(modelId?: LocalModelId): boolean {
  if (!modelId) return status.state === 'ready'
  return status.state === 'ready' && status.modelId === modelId
}

export function wasModelInstalled(modelId: LocalModelId): boolean {
  return readInstalledSet().has(modelId)
}

export function restoreModel(modelId: LocalModelId): void {
  if (status.state !== 'idle' || !wasModelInstalled(modelId)) return
  void ensureLoaded(modelId).catch(() => { /* status reports failure */ })
}

export async function downloadModel(modelId: LocalModelId): Promise<void> {
  if (status.state === 'downloading') return
  setStatus({ state: 'downloading', progress: 0, modelId })
  try {
    await ensureLoaded(modelId, true)
  } catch {
    // status already carries the error
  }
}

export async function removeModel(modelId: LocalModelId): Promise<void> {
  if (pipelineModelId === modelId) {
    pipelinePromise = null
    pipelineModelId = null
    setStatus({ state: 'idle', progress: 0 })
  }
  fileProgress.clear()
  const installed = readInstalledSet()
  installed.delete(modelId)
  writeInstalledSet(installed)

  const model = LOCAL_MODELS[modelId].id
  if (typeof caches === 'undefined') return
  try {
    const keys = await caches.keys()
    await Promise.all(
      keys.map(async (key) => {
        const cache = await caches.open(key)
        const requests = await cache.keys()
        const doomed = requests.filter((request) => request.url.includes(model))
        await Promise.all(doomed.map((request) => cache.delete(request)))
      }),
    )
  } catch {
    // cache removal is best-effort
  }
}

function stripThinkBlocks(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
}

export async function editWithModel(
  input: string,
  mode: WritingMode,
  modelId: LocalModelId,
): Promise<string> {
  const generator = await ensureLoaded(modelId)
  const spec = LOCAL_MODELS[modelId] as LocalModelSpec
  const system = [
    mode.instruction,
    ONLINE_RULES,
    'متن را عیناً بازنویسی کن، نه درباره‌اش؛ چیزی به آن اضافه نکن و حذفش نکن. عنوان، ستاره، گلوله و هر علامت Markdown ننویس.',
  ].join('\n\n')

  const max_new_tokens = Math.min(480, Math.max(240, Math.round(input.split(/\s+/).length * 3) + 80))
  const sampling = {
    max_new_tokens,
    temperature: 0.35,
    do_sample: true,
    repetition_penalty: 1.1,
  }

  const noThinkSuffix = spec.isQwen3 ? '\n/no_think' : ''
  const userContent = `متن جهت بازنویسی به سبک «${mode.label}»:\n«««\n${input}\n»»»\n\nفقط متن ویرایش‌شده را بنویس.${noThinkSuffix}`

  const produce = async (sys: string, usr: string, opts: Record<string, unknown>) => {
    const raw = await generateText(
      generator,
      [
        { role: 'system', content: sys },
        { role: 'user', content: usr },
      ],
      opts,
    )
    return cleanOutput(stripThinkBlocks(raw), input)
  }

  const first = await produce(system, userContent, sampling)
  if (brokenReasons(first, input, mode).length === 0) return first

  const retry = await produce(
    `${system}\n\n${HARDENING_RULE}`,
    `متن بازنویسی شود:\n«««\n${input}\n»»»\n\nفقط متن نهایی را بدون هیچ توضیح بنویس.${noThinkSuffix}`,
    { ...sampling, temperature: 0.2 },
  )
  if (brokenReasons(retry, input, mode).length > 0) {
    throw new Error('مدل آفلاین پاسخ معتبری تولید نکرد.')
  }
  return retry
}

async function generateText(
  generator: TextGenerator,
  chat: Array<{ role: string; content: string }>,
  options: Record<string, unknown>,
): Promise<string> {
  const result = await generator(chat, options)
  const first = Array.isArray(result) ? result[0] : result
  const text = first?.generated_text
  if (typeof text === 'string') return text.trim()
  const messages = Array.isArray(text)
    ? text
    : (text as { messages?: Array<{ role?: string; content?: unknown }> })?.messages
  if (Array.isArray(messages)) {
    const last = [...messages].reverse().find((m) => m.role === 'assistant' || m.role === 'model')
    if (last) {
      if (typeof last.content === 'string') return last.content.trim()
      if (Array.isArray(last.content)) {
        const textPart = last.content.find(
          (part: unknown) =>
            part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string',
        )
        if (textPart) return (textPart as { text: string }).text.trim()
      }
    }
  }
  throw new Error('model returned no text')
}
