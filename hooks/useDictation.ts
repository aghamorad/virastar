'use client'

// Unified Persian Dictation Hook:
// - Supports high-accuracy AI transcription (Cloudflare Whisper Large v3 Turbo,
//   Direct Gemini Audio, Groq Whisper, or 100% Offline Whisper Small via ONNX)
//   using MediaRecorder + live microphone audio-level meter.
// - Supports live native device speech recognition (iOS SFSpeechRecognizer,
//   Android SpeechRecognizer, or browser Web Speech API).
// - Zero idle CPU: mic stream, AnalyserNode, and RAF loop are torn down immediately on stop.

import { useEffect, useRef, useState } from 'react'
import { HOSTED_ENDPOINT, type EngineSettings } from '@/domain/engine'
import {
  probeWorkerTranscribeSupport,
  wasOfflineWhisperInstalled,
  transcribeAudioBlob,
  type DictationEngineId,
} from '@/domain/engines/speech'
import { fixPunctuation, fixSpacing, fixZWNJ, normalizeChars } from '@/domain/persian'

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<{
    isFinal: boolean
    0: { transcript: string }
  }>
}

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}

interface NativeSpeechPlugin {
  start: (opts: { locale?: string }) => Promise<void>
  stop: () => Promise<void>
  addListener: (
    eventName: string,
    cb: (data: { transcript?: string; isFinal?: boolean; error?: string }) => void,
  ) => Promise<{ remove: () => void }>
}

function createWebRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null
  const g = window as unknown as Record<string, unknown>
  const ctor = g.SpeechRecognition ?? g.webkitSpeechRecognition
  if (typeof ctor !== 'function') return null
  return new (ctor as new () => SpeechRecognitionLike)()
}

function createNativeSpeech(): NativeSpeechPlugin | null {
  if (typeof window === 'undefined') return null
  const cap = (window as unknown as { Capacitor?: { Plugins?: Record<string, NativeSpeechPlugin> } }).Capacitor
  return cap?.Plugins?.VirastarSpeech ?? null
}

function hasMediaRecorder(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  )
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ]
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c
    } catch {
      /* ignore */
    }
  }
  return ''
}

function normalizePersianTranscript(raw: string): string {
  let t = normalizeChars(raw.trim())
  t = fixZWNJ(t)
  t = fixPunctuation(t)
  t = fixSpacing(t)
  return t
}

export function useDictation(settings: EngineSettings) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [statusNote, setStatusNote] = useState<string | null>(null)

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const nativeRef = useRef<NativeSpeechPlugin | null>(null)
  const listenerHandlesRef = useRef<Array<{ remove: () => void }>>([])
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const sessionRef = useRef(0)
  const nativeSession = useRef<number | null>(null)
  const operationRef = useRef<AbortController | null>(null)

  const onTranscriptRef = useRef<(text: string, isFinal: boolean) => void>(() => {})
  const onEndRef = useRef<() => void>(() => {})
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  useEffect(() => {
    const native = createNativeSpeech()
    nativeRef.current = native
    setSupported(hasMediaRecorder() || native !== null || createWebRecognition() !== null)
  }, [])

  function cleanupMedia() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop())
    mediaStreamRef.current = null
    audioCtxRef.current?.close().catch(() => {})
    audioCtxRef.current = null
    mediaRecorderRef.current = null
    setAudioLevel(0)
    setElapsedSeconds(0)
  }

  function clearNativeListeners() {
    listenerHandlesRef.current.forEach((h) => {
      try {
        h.remove()
      } catch {
        /* ignore */
      }
    })
    listenerHandlesRef.current = []
  }

  function cancel() {
    if (!operationRef.current) return
    sessionRef.current++
    operationRef.current.abort()
    operationRef.current = null
    const rec = mediaRecorderRef.current
    if (rec) {
      rec.onstop = null
      rec.ondataavailable = null
      if (rec.state !== 'inactive') { try { rec.stop() } catch { /* already stopped */ } }
    }
    chunksRef.current = []
    clearNativeListeners()
    if (nativeSession.current !== null) nativeRef.current?.stop().catch(() => {})
    nativeSession.current = null
    recognitionRef.current?.abort()
    recognitionRef.current = null
    cleanupMedia()
    setListening(false)
    setTranscribing(false)
    setStatusNote(null)
  }
  useEffect(() => () => cancel(), [])

  async function startAudioCapture(
    session: number,
    engine: DictationEngineId,
  ) {
    setError(null)
    setStatusNote(null)
    chunksRef.current = []

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (err) {
      if (sessionRef.current !== session) return
      const name = err instanceof DOMException ? err.name : ''
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError('دسترسی به میکروفون داده نشد. در تنظیمات مرورگر یا گوشی، اجازهٔ میکروفون را روشن کنید.')
      } else if (name === 'NotFoundError') {
        setError('میکروفونی روی این دستگاه پیدا نشد.')
      } else {
        setError('روشن کردن میکروفون ممکن نشد. دوباره امتحان کنید.')
      }
      setListening(false)
      onEndRef.current()
      return
    }

    if (sessionRef.current !== session) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }

    mediaStreamRef.current = stream

    // Live audio level meter (active only while recording)
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new AudioCtx()
      audioCtxRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      const tick = () => {
        if (sessionRef.current !== session || !audioCtxRef.current) return
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128
          sum += v * v
        }
        const rms = Math.sqrt(sum / data.length)
        setAudioLevel(Math.min(100, Math.round(rms * 340)))
        rafRef.current = requestAnimationFrame(tick)
      }
      rafRef.current = requestAnimationFrame(tick)
    } catch {
      /* meter optional */
    }

    const mimeType = pickAudioMimeType()
    let recorder: MediaRecorder
    try { recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream) }
    catch { cleanupMedia(); setListening(false); setError('ضبط صدا شروع نشد.'); onEndRef.current(); return }
    mediaRecorderRef.current = recorder

    recorder.ondataavailable = (ev) => {
      if (sessionRef.current === session && ev.data && ev.data.size > 0) chunksRef.current.push(ev.data)
    }

    recorder.onstop = async () => {
      if (sessionRef.current !== session) return
      const recordedChunks = chunksRef.current
      chunksRef.current = []
      cleanupMedia()
      setListening(false)

      if (recordedChunks.length === 0) {
        onEndRef.current()
        return
      }

      const blob = new Blob(recordedChunks, { type: mimeType || 'audio/webm' })
      if (blob.size < 400) {
        setError('صدایی شنیده نشد؛ هنگام صحبت کمی نزدیک‌تر به میکروفون باشید.')
        onEndRef.current()
        return
      }

      setTranscribing(true)
      setStatusNote(
        engine === 'whisper-offline'
          ? 'در حال تبدیل گفتار به متن با ویسپر آفلاین روی دستگاه…'
          : 'در حال تبدیل دقیق گفتار فارسی به متن…',
      )
      try {
        const s = settingsRef.current
        const endpoint =
          s.backend === 'custom-worker'
            ? s.endpoint?.trim() || ''
            : HOSTED_ENDPOINT
        const res = await transcribeAudioBlob(blob, {
          engine,
          endpoint,
          workerBackend: s.backend,
          signal: operationRef.current?.signal,
          language: s.dictationLanguage ?? 'fa-IR',
          cloudflareAccountId: s.cloudflareAccountId,
          cloudflareApiToken: s.cloudflareApiToken,
          geminiApiKey: s.geminiApiKey,
          groqApiKey: s.groqApiKey,
        })
        if (sessionRef.current !== session) return
        const finalText = s.dictationAutoNormalize !== false
          ? normalizePersianTranscript(res.text)
          : res.text.trim()
        if (!finalText) {
          setError('متنی از صدا تشخیص داده نشد؛ لطفاً واضح‌تر صحبت کنید.')
        } else {
          onTranscriptRef.current(finalText, true)
          setStatusNote(null)
        }
      } catch (err) {
        if (sessionRef.current !== session) return
        const msg = err instanceof Error ? err.message : String(err)
        setError(
          `تبدیل گفتار ابری انجام نشد (${msg}). می‌توانید در تنظیمات گفتار، گزینهٔ «گفتار زندهٔ دستگاه» یا «ویسپر آفلاین» را انتخاب کنید.`,
        )
      } finally {
        if (sessionRef.current === session) {
          setTranscribing(false)
          setStatusNote(null)
          onEndRef.current()
        }
      }
    }

    const startedAt = Date.now()
    setElapsedSeconds(0)
    timerRef.current = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000)
      setElapsedSeconds(secs)
      // Cap single recording at 90s for snappy cloud/offline Whisper transcription
      if (secs >= 90 && recorder.state === 'recording') {
        recorder.stop()
      }
    }, 500)

    try { recorder.start(250); setListening(true) }
    catch { cleanupMedia(); setListening(false); setError('ضبط صدا شروع نشد.'); onEndRef.current() }
  }

  function startDeviceSpeech(session: number) {
    setError(null)
    setStatusNote(null)
    const locale = settingsRef.current.dictationLanguage === 'fa-en' ? 'fa-IR' : 'fa-IR'

    const native = nativeRef.current
    if (native) {
      nativeSession.current = session
      clearNativeListeners()
      const guard =
        (fn: (data: { transcript?: string; isFinal?: boolean; error?: string }) => void) =>
        (data: { transcript?: string; isFinal?: boolean; error?: string }) => {
          if (sessionRef.current === session) fn(data)
        }
      native
        .addListener(
          'partialResult',
          guard((data) => {
            if (typeof data.transcript === 'string') {
              const txt =
                data.isFinal && settingsRef.current.dictationAutoNormalize !== false
                  ? normalizePersianTranscript(data.transcript)
                  : data.transcript
              onTranscriptRef.current(txt, Boolean(data.isFinal))
            }
          }),
        )
        .then((h) => { if (sessionRef.current === session) listenerHandlesRef.current.push(h); else h.remove() }).catch(() => {})
      native
        .addListener(
          'end',
          guard((data) => {
            setListening(false)
            nativeSession.current = null
            if (data.error) setError(data.error)
            onEndRef.current()
          }),
        )
        .then((h) => { if (sessionRef.current === session) listenerHandlesRef.current.push(h); else h.remove() }).catch(() => {})
      native
        .start({ locale })
        .then(() => {
          if (sessionRef.current === session) setListening(true)
        })
        .catch((err: unknown) => {
          if (sessionRef.current !== session) return
          setListening(false)
          setError(err instanceof Error ? err.message : 'شروع تشخیص گفتار دستگاه ممکن نشد.')
          onEndRef.current()
        })
      return
    }

    const recognition = createWebRecognition()
    if (!recognition) {
      // Device speech never authorizes sending a recording to a cloud transcriber.
      setError('این مرورگر از تشخیص گفتار پشتیبانی نمی‌کند.')
      onEndRef.current()
      return
    }

    recognition.lang = locale
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onresult = (event) => {
      if (sessionRef.current !== session) return
      let finalText = ''
      let interim = ''
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) finalText += result[0].transcript + ' '
        else interim += result[0].transcript
      }
      const combined = (finalText + interim).trim()
      const isFinal = interim.length === 0 && finalText.trim().length > 0
      const out =
        isFinal && settingsRef.current.dictationAutoNormalize !== false
          ? normalizePersianTranscript(combined)
          : combined
      onTranscriptRef.current(out, isFinal)
    }

    recognition.onerror = (event: { error?: string }) => {
      if (sessionRef.current !== session) return
      const err = event.error || ''
      if (err === 'not-allowed') {
        setError('دسترسی به میکروفون داده نشد. لطفاً در تنظیمات مرورگر اجازه دهید.')
      } else if (err === 'language-not-supported' || err === 'service-not-allowed') {
        setError(
          'تشخیص گفتار زندهٔ فارسی در این مرورگر فعال نیست؛ در تنظیمات گفتار گزینهٔ «ویسپر ابری کلودفلر» را انتخاب کنید.',
        )
      } else if (err && err !== 'no-speech' && err !== 'aborted') {
        setError(`خطای ورودی صوتی: ${err}`)
      }
    }

    recognition.onend = () => {
      if (sessionRef.current !== session) return
      setListening(false)
      if (recognitionRef.current === recognition) recognitionRef.current = null
      onEndRef.current()
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch {
      setListening(false)
    }
  }

  const start = (onTranscript: (text: string, isFinal: boolean) => void, onEnd?: () => void) => {
    cancel()
    operationRef.current = new AbortController()
    const session = ++sessionRef.current
    onTranscriptRef.current = onTranscript
    onEndRef.current = onEnd ?? (() => {})

    const s = settingsRef.current
    const chosenEngine = s.dictationEngine ?? 'auto'
    if (!['auto','whisper-cloud','device','whisper-offline','gemini-audio','groq-whisper'].includes(chosenEngine)) {
      setError('روش دیکته شناخته نشد. در تنظیمات روش دیگری انتخاب کنید.'); onEndRef.current(); return
    }

    if (chosenEngine === 'device') {
      startDeviceSpeech(session)
      return
    }

    if (chosenEngine === 'auto' &&
        (s.engine === 'offline' || s.backend === 'rules' || s.backend === 'local-ollama' || s.localModel)) {
      if (hasMediaRecorder() && wasOfflineWhisperInstalled()) void startAudioCapture(session, 'whisper-offline')
      else { setError('برای دیکتهٔ آفلاین، نخست مدل ویسپر را در تنظیمات نصب کنید. صدایی ارسال نشد.'); onEndRef.current() }
      return
    }
    if (chosenEngine === 'auto') {
      // Auto follows the selected route, not a key left behind by a previous provider.
      if (hasMediaRecorder() && s.backend === 'direct-groq' && s.groqApiKey?.trim()) {
        void startAudioCapture(session, 'groq-whisper')
        return
      }
      if (hasMediaRecorder() && s.backend === 'direct-gemini' && s.geminiApiKey?.trim()) {
        void startAudioCapture(session, 'gemini-audio')
        return
      }
      if (!s.backend || !['workersai','byo-cloudflare','custom-worker','gemini'].includes(s.backend)) {
        setError('برای دیکته، روش گفتار و کلید همان سرویس را در تنظیمات انتخاب کنید.')
        onEndRef.current()
        return
      }
      const endpoint =
        s.backend === 'custom-worker' ? s.endpoint?.trim() || '' : HOSTED_ENDPOINT
      if (!endpoint) { setError('نشانی سرور خصوصی تنظیم نشده است.'); onEndRef.current(); return }
      void probeWorkerTranscribeSupport(endpoint).then((supportsCloudWhisper) => {
        if (sessionRef.current !== session) return
        if (supportsCloudWhisper && hasMediaRecorder()) {
          void startAudioCapture(session, 'whisper-cloud')
        } else if (nativeRef.current !== null || createWebRecognition() !== null) {
          startDeviceSpeech(session)
        } else {
          setError('این مسیر از دیکته پشتیبانی نمی‌کند؛ در تنظیمات، روش گفتار را انتخاب کنید.')
          onEndRef.current()
        }
      })
      return
    }

    if (hasMediaRecorder()) {
      void startAudioCapture(session, chosenEngine)
    } else {
      setError('ضبط صدا با روش انتخابی در این مرورگر در دسترس نیست.'); onEndRef.current()
    }
  }

  const stop = () => {
    const rec = mediaRecorderRef.current
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop()
      } catch {
        cleanupMedia()
        setListening(false)
      }
      return
    }

    const native = nativeRef.current
    if (native && listening) {
      native.stop().catch(() => {})
      return
    }

    const recognition = recognitionRef.current
    if (!recognition) return
    const session = sessionRef.current
    recognitionRef.current = null
    try {
      recognition.stop()
    } catch {
      /* already stopped */
    }
    setTimeout(() => {
      if (sessionRef.current !== session) return
      try {
        recognition.abort()
      } catch {
        /* noop */
      }
    }, 800)
  }

  return {
    supported,
    listening,
    transcribing,
    audioLevel,
    elapsedSeconds,
    error,
    statusNote,
    clearError: () => setError(null),
    start,
    stop,
    cancel,
  }
}
