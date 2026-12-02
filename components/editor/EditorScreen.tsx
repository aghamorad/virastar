'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { MODES, getMode } from '@/domain/modes'
import { runEdit, type EditResult } from '@/domain/engine'
import { useSettings } from '@/hooks/useSettings'
import { useHistory } from '@/hooks/useHistory'
import { useDictation } from '@/hooks/useDictation'
import { useActiveTheme } from '@/hooks/useActiveTheme'
import { playTactileSound } from '@/domain/audioFeedback'
import { clearDraft, readDraft } from '@/services/draft'
import { syncSettingsToNativeKeyboard } from '@/services/nativeBridge'
import { Star } from '../Star'
import { ModeGlyph } from './ModeGlyph'
import {
  CheckGlyph,
  CloseGlyph,
  CopyGlyph,
  EditGlyph,
  KeyboardGlyph,
  MicGlyph,
  PasteGlyph,
  SaveGlyph,
  ShareGlyph,
  SlidersGlyph,
} from '../Glyphs'
import { PersianKeyboard } from './PersianKeyboard'

const PROMPT_SUGGESTIONS = [
  {
    title: 'نامه به مدیریت',
    modeId: 'edari',
    text: 'سلام آقای مدیر میخواستم برای هفته بعد سه شنبه و چهارشنبه مرخصی بگیرم کار شخصی دارم اگه ممکنه موافقت کنین ممنون.',
  },
  {
    title: 'پیام رسمی به استاد',
    modeId: 'rasmi',
    text: 'استاد سلام خسته نباشین من پروژه درسیتون رو ایمیل کردم دیدینش؟ کی نمره‌ها رو میدین؟ مرسی.',
  },
  {
    title: 'لایحه اعتراضی حقوقی',
    modeId: 'hoghooghi',
    text: 'رای دادگاه اصلا عادلانه نیست مدارک من دیده نشده و من به این حکم اعتراض دارم لطفا پرونده دوباره بررسی بشه.',
  },
  {
    title: 'چت دوستانه با رفیق',
    modeId: 'khodmani',
    text: 'سلام کجایی پسر خبری ازت نیست بیا فردا بریم بیرون یه قهوه‌ای بخوریم حرف بزنیم دلم برات تنگ شده.',
  },
]

const CATEGORY_MAP: Record<'divan' | 'adab' | 'kooche', string[]> = {
  divan: ['tashih', 'rasmi', 'edari', 'hoghooghi', 'divani'],
  adab: ['adabi', 'daneshgahi', 'shaeraneh'],
  kooche: ['khodmani', 'lati', 'taaroofi', 'pachelhkhor', 'naslezed'],
}

function categoryForMode(id: string): 'divan' | 'adab' | 'kooche' {
  if (CATEGORY_MAP.adab.includes(id)) return 'adab'
  if (CATEGORY_MAP.kooche.includes(id)) return 'kooche'
  return 'divan'
}

function faNum(n: number): string {
  return n.toLocaleString('fa-IR')
}

function countWords(s: string): number {
  const m = s.match(/[؀-ۿ][؀-ۿ‌]*/g)
  return m ? m.length : 0
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${faNum(m)}:${s < 10 ? '۰' : ''}${faNum(s)}`
}

function dictationEngineShortLabel(engine?: string): string {
  if (engine === 'auto' || !engine) return 'خودکار (هوشمند)'
  if (engine === 'device') return 'گفتار زندهٔ دستگاه'
  if (engine === 'whisper-offline') return 'ویسپر آفلاین'
  if (engine === 'gemini-audio') return 'جمینی صوتی'
  if (engine === 'groq-whisper') return 'Groq ویسپر'
  return 'ویسپر کلودفلر'
}

export function EditorScreen({ initialMode }: { initialMode?: string }) {
  const validInitial = initialMode && MODES.some((m) => m.id === initialMode) ? initialMode : 'tashih'
  const [modeId, setModeId] = useState<string>(validInitial)
  const [category, setCategory] = useState<'divan' | 'adab' | 'kooche'>(() =>
    categoryForMode(validInitial),
  )
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<EditResult | null>(null)
  const [liveOutput, setLiveOutput] = useState('')
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showDiff, setShowDiff] = useState(false)
  const [showKeyboard, setShowKeyboard] = useState(false)
  const [zenMode, setZenMode] = useState(false)

  const activeTheme = useActiveTheme()
  const [settings, saveSettings] = useSettings()
  const { add } = useHistory()
  const resultRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const dictation = useDictation(settings)
  const anchorRef = useRef<{ before: string; after: string } | null>(null)
  const latestInputRef = useRef(input)
  latestInputRef.current = input

  const mode = getMode(modeId)
  const words = countWords(input)

  useEffect(() => {
    if (initialMode && MODES.some((m) => m.id === initialMode)) {
      setModeId(initialMode)
      setCategory(categoryForMode(initialMode))
    }
  }, [initialMode])

  function selectMode(nextId: string) {
    setModeId(nextId)
    setCategory(categoryForMode(nextId))
    syncSettingsToNativeKeyboard(settings, nextId)
  }

  function insertAtCursor(text: string) {
    playTactileSound(activeTheme, text === '\u200c' ? 'special' : 'tap')
    const el = inputRef.current
    if (!el) {
      setInput((prev) => prev + text)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const val = el.value
    const next = val.substring(0, start) + text + val.substring(end)
    setInput(next)
    requestAnimationFrame(() => {
      el.focus()
      const newPos = start + text.length
      el.setSelectionRange(newPos, newPos)
    })
  }

  function backspaceAtCursor() {
    playTactileSound(activeTheme, 'tap')
    const el = inputRef.current
    if (!el) {
      setInput((prev) => prev.slice(0, -1))
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const val = el.value
    if (start === end) {
      if (start > 0) {
        const next = val.substring(0, start - 1) + val.substring(end)
        setInput(next)
        requestAnimationFrame(() => {
          el.focus()
          el.setSelectionRange(start - 1, start - 1)
        })
      }
    } else {
      const next = val.substring(0, start) + val.substring(end)
      setInput(next)
      requestAnimationFrame(() => {
        el.focus()
        el.setSelectionRange(start, start)
      })
    }
  }

  // Global keyboard shortcuts (Cmd/Ctrl+Enter to edit, Cmd/Ctrl+Shift+C to copy)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        void handleEdit()
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'c' || e.key === 'C')) {
        if (result?.output) {
          e.preventDefault()
          void handleCopy()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Pick up draft handed off from History
  useEffect(() => {
    const draft = readDraft()
    if (draft && !input) {
      setInput(draft.input)
      selectMode(draft.modeId)
      clearDraft()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleEdit(overrideModeId?: string, overrideText?: string) {
    const text = (overrideText ?? latestInputRef.current).trim()
    const targetMode = overrideModeId ?? modeId
    if (!text || busy) return
    playTactileSound(activeTheme, 'action')
    setBusy(true)
    setCopied(false)
    setSaved(false)
    setLiveOutput('')

    try {
      // onPartial receives the full accumulated text, not a delta chunk
      const res = await runEdit(text, targetMode, settings, (fullText) => {
        setLiveOutput(fullText)
      })
      setResult(res)
      playTactileSound(activeTheme, 'special')
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    } catch (err) {
      console.error('Edit error:', err)
    } finally {
      setBusy(false)
    }
  }

  function handleClear() {
    playTactileSound(activeTheme, 'tap')
    setInput('')
    setResult(null)
    setLiveOutput('')
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText()
      if (text) {
        insertAtCursor(text)
        playTactileSound(activeTheme, 'tap')
      }
    } catch {
      /* clipboard denied */
    }
  }

  async function handleCopy() {
    if (!result?.output) return
    playTactileSound(activeTheme, 'special')
    const ok = await copyText(result.output)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2200)
    }
  }

  function handleSave() {
    if (!result) return
    playTactileSound(activeTheme, 'special')
    add({
      input,
      output: result.output,
      modeId,
      engine: result.engine,
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 2200)
  }

  function handleShare() {
    if (!result?.output) return
    playTactileSound(activeTheme, 'special')
    if (navigator.share) {
      navigator
        .share({
          title: `ویراستار — ${mode.label}`,
          text: result.output,
        })
        .catch(() => {})
    } else {
      void handleCopy()
    }
  }

  function toggleDictation() {
    playTactileSound(activeTheme, 'special')
    if (dictation.listening) {
      dictation.stop()
      return
    }
    const el = inputRef.current
    if (el) {
      const start = el.selectionStart
      const end = el.selectionEnd
      const val = el.value
      anchorRef.current = {
        before: val.substring(0, start),
        after: val.substring(end),
      }
    } else {
      anchorRef.current = { before: input, after: '' }
    }

    dictation.start(
      (transcript, isFinal) => {
        const anchor = anchorRef.current
        const combined = anchor
          ? anchor.before +
            (anchor.before && !anchor.before.endsWith(' ') ? ' ' : '') +
            transcript +
            anchor.after
          : transcript
        setInput(combined)
        if (isFinal && settings.dictationAutoPolish && combined.trim()) {
          void handleEdit(modeId, combined)
        }
      },
      () => {
        anchorRef.current = null
      },
    )
  }

  const drawerModes = MODES.filter((m) => CATEGORY_MAP[category].includes(m.id))

  return (
    <div className={`mx-auto space-y-6 ${zenMode ? 'max-w-4xl' : 'max-w-5xl'}`}>
      {/* Integrated Sheet Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            میز ویرایش و بازنویسی
          </h1>
          <p className="mt-0.5 text-xs text-ink-soft sm:text-sm">
            بنویسید یا بگویید، لحن را انتخاب کنید و متن پیراسته تحویل بگیرید.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setZenMode(!zenMode)
              playTactileSound(activeTheme, 'tap')
            }}
            className={`v-chip text-xs ${zenMode ? 'v-chip-active' : ''}`}
          >
            <span>{zenMode ? 'نمایش سبک‌ها' : 'حالت تمرکز'}</span>
          </button>
        </div>
      </div>

      {/* 13-Mode Style Selector Drawer */}
      {!zenMode && (
        <section className="space-y-3.5" aria-label="انتخاب سبک نگارش">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'divan', label: 'دیوان و رسمی (۵)' },
                  { id: 'adab', label: 'ادبی و علمی (۳)' },
                  { id: 'kooche', label: 'صمیمی و طنز (۵)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCategory(tab.id)
                    playTactileSound(activeTheme, 'tap')
                  }}
                  className={`v-chip text-xs ${category === tab.id ? 'v-chip-active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const sample =
                  PROMPT_SUGGESTIONS.find((s) => s.modeId === modeId) ?? PROMPT_SUGGESTIONS[0]
                setInput(sample.text)
                playTactileSound(activeTheme, 'special')
              }}
              className="v-btn-ghost min-h-[38px] px-3.5 py-1.5 text-xs"
            >
              درج متن نمونه
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
            {drawerModes.map((m) => {
              const isActive = m.id === modeId
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    selectMode(m.id)
                    playTactileSound(activeTheme, 'tap')
                  }}
                  aria-pressed={isActive}
                  className={`flex min-h-[60px] flex-col items-start justify-center rounded-2xl border px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                    isActive
                      ? 'border-brand bg-highlight text-ink'
                      : 'border-border bg-paper-deep text-ink hover:border-brand/40 hover:bg-surface'
                  }`}
                >
                  <div className="flex w-full items-center gap-2">
                    <ModeGlyph modeId={m.id} size={16} className="shrink-0 text-brand" />
                    <span className="truncate text-sm font-bold text-ink">{m.label}</span>
                  </div>
                  <span className="mt-0.5 line-clamp-1 text-[11px] text-ink-soft">
                    {m.tagline}
                  </span>
                </button>
              )
            })}
          </div>

          <p className="text-xs leading-relaxed text-ink-soft">
            <span className="font-bold text-brand">{mode.label}: </span>
            {mode.description}
          </p>
        </section>
      )}

      {/* Dual Writing & Refined Workspace */}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {/* Input Draft Panel */}
        <section className="glass-inset flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-ink">متن پیش‌نویس</h2>
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-soft tabular-nums">
                {faNum(words)} واژه
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePaste}
                className="v-btn-ghost min-h-[36px] px-3 py-1 text-xs"
              >
                <PasteGlyph size={14} />
                <span>چسباندن</span>
              </button>
              {input && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="v-btn-ghost min-h-[36px] px-3 py-1 text-xs text-brand"
                >
                  پاک کردن
                </button>
              )}
            </div>
          </div>

          {/* Live Dictation Status / Audio Meter Strip */}
          {(dictation.listening || dictation.transcribing || dictation.error) && (
            <div className="border-b border-border bg-surface px-4 py-3 space-y-2">
              {dictation.listening && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand" aria-hidden="true" />
                    <span className="text-xs font-bold text-ink">
                      در حال گوش دادن ({dictationEngineShortLabel(settings.dictationEngine)})
                    </span>
                    <span className="text-xs text-ink-soft tabular-nums">
                      {formatSeconds(dictation.elapsedSeconds)}
                    </span>
                  </div>
                  {/* Live audio volume meter */}
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {[18, 35, 55, 75, 92].map((threshold, idx) => (
                      <span
                        key={idx}
                        className="w-1.5 rounded-full transition-opacity"
                        style={{
                          height: `${10 + idx * 3}px`,
                          backgroundColor:
                            dictation.audioLevel >= threshold
                              ? 'var(--color-brand)'
                              : 'var(--color-border)',
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {dictation.transcribing && (
                <p className="text-xs font-semibold text-brand">
                  {dictation.statusNote ?? 'در حال تبدیل دقیق گفتار فارسی به متن…'}
                </p>
              )}

              {dictation.error && (
                <div className="flex items-start justify-between gap-2 text-xs text-brand">
                  <p className="leading-relaxed">{dictation.error}</p>
                  <button
                    type="button"
                    onClick={dictation.clearError}
                    className="shrink-0 p-1 text-ink-soft hover:text-ink cursor-pointer"
                    aria-label="بستن پیام خطا"
                  >
                    <CloseGlyph size={13} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Main Persian Textarea */}
          <div className="flex min-h-[280px] flex-col justify-between p-4 sm:p-5">
            <textarea
              id="virastar-input"
              ref={inputRef}
              dir="rtl"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اینجا بنویسید یا دکمهٔ گفتار را بزنید و راحت به فارسی صحبت کنید…"
              className="min-h-[200px] w-full flex-1 resize-none rounded-xl bg-transparent text-base leading-relaxed text-ink placeholder:text-ink-soft/55 sm:text-lg"
            />

            {!input && (
              <div className="mt-4 border-t border-border pt-3.5">
                <p className="mb-2 text-xs font-semibold text-ink-soft">
                  نمونه‌های آماده برای امتحان سریع
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {PROMPT_SUGGESTIONS.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setInput(item.text)
                        selectMode(item.modeId)
                        playTactileSound(activeTheme, 'special')
                      }}
                      className="min-h-[54px] rounded-2xl border border-border bg-surface px-3 py-2 text-start transition-colors hover:border-brand/40 cursor-pointer"
                    >
                      <span className="block text-xs font-bold text-ink">{item.title}</span>
                      <span className="block truncate text-[11px] text-ink-soft">{item.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Punctuation, Dictation & Keyboard Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface/70 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => insertAtCursor('\u200c')}
                className="v-chip min-h-[38px] px-3 text-xs font-bold text-brand"
                title="درج نیم‌فاصله استاندارد"
              >
                نیم‌فاصله
              </button>
              {['«»', '،', '؛', '؟', '.'].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => insertAtCursor(sym)}
                  className="v-chip min-h-[38px] min-w-[38px] px-2.5 text-xs font-bold"
                >
                  {sym}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {dictation.supported && (
                <button
                  type="button"
                  onClick={toggleDictation}
                  disabled={dictation.transcribing}
                  className={`v-chip min-h-[40px] px-3.5 text-xs ${
                    dictation.listening ? 'v-chip-active' : ''
                  }`}
                >
                  <MicGlyph size={15} />
                  <span>
                    {dictation.transcribing
                      ? 'در حال نوشتن…'
                      : dictation.listening
                      ? 'توقف گفتار'
                      : 'گفتار به متن'}
                  </span>
                </button>
              )}

              <Link
                href="/settings#dictation"
                className="v-chip min-h-[40px] px-2.5 text-xs"
                title="تنظیمات گفتار به متن و مدل فارسی"
                aria-label="تنظیمات گفتار به متن"
              >
                <SlidersGlyph size={14} />
              </Link>

              <button
                type="button"
                onClick={() => {
                  setShowKeyboard(!showKeyboard)
                  playTactileSound(activeTheme, 'special')
                }}
                className={`v-chip min-h-[40px] px-3 text-xs ${showKeyboard ? 'v-chip-active' : ''}`}
              >
                <KeyboardGlyph size={15} />
                <span>{showKeyboard ? 'بستن' : 'کیبورد'}</span>
              </button>
            </div>
          </div>

          {/* Quick Auto-Polish Toggle Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-[11px] text-ink-soft">
            <span>موتور گفتار: {dictationEngineShortLabel(settings.dictationEngine)}</span>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.dictationAutoPolish)}
                onChange={(e) =>
                  saveSettings({ ...settings, dictationAutoPolish: e.target.checked })
                }
                className="h-4 w-4 accent-brand"
              />
              <span className="font-medium text-ink">ویرایش خودکار پس از پایان گفتار</span>
            </label>
          </div>

          {showKeyboard && (
            <div className="border-t border-border p-3">
              <PersianKeyboard
                activeModeId={modeId}
                onSelectMode={selectMode}
                onQuickEdit={() => void handleEdit()}
                onToggleDictation={dictation.supported ? toggleDictation : undefined}
                dictationListening={dictation.listening}
                busy={busy}
                onInsert={insertAtCursor}
                onBackspace={backspaceAtCursor}
                onHalfSpace={() => insertAtCursor('\u200c')}
                onNewLine={() => insertAtCursor('\n')}
                onClose={() => setShowKeyboard(false)}
              />
            </div>
          )}
        </section>

        {/* Output Panel */}
        <section className="flex flex-col gap-3.5">
          <button
            type="button"
            onClick={() => void handleEdit()}
            disabled={busy || !input.trim()}
            className="v-btn-primary min-h-[52px] w-full text-base"
          >
            <EditGlyph size={18} />
            <span>
              {busy ? 'در حال پیرایش متن…' : `ویرایش و پیرایش (${mode.label})`}
            </span>
          </button>

          <div ref={resultRef} className="glass-inset flex min-h-[340px] flex-col justify-between overflow-hidden">
            {result ? (
              <div className="flex h-full flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-ink">نسخهٔ پیراسته</h2>
                    <span className="rounded-full bg-highlight px-2.5 py-0.5 text-xs font-bold text-brand">
                      {mode.label}
                    </span>
                    <span className="text-xs text-ink-soft tabular-nums">
                      {faNum(result.changed)} تغییر
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowDiff(!showDiff)
                      playTactileSound(activeTheme, 'tap')
                    }}
                    className={`v-chip min-h-[36px] px-3 text-xs ${showDiff ? 'v-chip-active' : ''}`}
                  >
                    {showDiff ? 'متن یکدست' : 'نمایش تغییرات'}
                  </button>
                </div>

                <div className="min-h-[200px] flex-1 p-5">
                  {showDiff ? (
                    <DiffText original={input} modified={result.output} />
                  ) : (
                    <p
                      dir="rtl"
                      className="select-text whitespace-pre-wrap text-base font-medium leading-loose text-ink sm:text-lg"
                    >
                      {result.output}
                    </p>
                  )}

                  {result.notes.length > 0 && (
                    <div className="mt-4 border-t border-border pt-3">
                      <ul className="space-y-1">
                        {result.notes.map((n, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-ink-soft">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                            <span>{n}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-border bg-surface/70 p-3">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="v-btn-primary min-h-[42px] flex-1 text-xs"
                  >
                    {copied ? <CheckGlyph size={15} /> : <CopyGlyph size={15} />}
                    <span>{copied ? 'کپی شد' : 'کپی متن'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSave}
                    className="v-btn-ghost min-h-[42px] flex-1 text-xs"
                  >
                    {saved ? <CheckGlyph size={15} className="text-success" /> : <SaveGlyph size={15} />}
                    <span>{saved ? 'ذخیره شد' : 'ذخیره'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    className="v-btn-ghost min-h-[42px] px-3.5 text-xs"
                    aria-label="اشتراک‌گذاری"
                  >
                    <ShareGlyph size={15} />
                    <span className="hidden sm:inline">ارسال</span>
                  </button>
                </div>

                {/* Quick Re-Style Row */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-3.5 py-2.5 text-xs">
                  <span className="text-ink-soft">تغییر سریع لحن:</span>
                  {[
                    { id: 'rasmi', label: 'رسمی' },
                    { id: 'edari', label: 'اداری' },
                    { id: 'hoghooghi', label: 'حقوقی' },
                    { id: 'khodmani', label: 'خودمانی' },
                    { id: 'divani', label: 'دیوانی' },
                  ]
                    .filter((s) => s.id !== modeId)
                    .map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          selectMode(s.id)
                          playTactileSound(activeTheme, 'special')
                          void handleEdit(s.id)
                        }}
                        className="v-chip min-h-[34px] px-3 text-xs"
                      >
                        {s.label}
                      </button>
                    ))}
                </div>
              </div>
            ) : busy && liveOutput ? (
              <div className="flex h-full min-h-[300px] flex-col justify-center p-6">
                <p className="mb-3 text-xs font-bold text-brand">در حال نگارش نسخهٔ پیراسته…</p>
                <p dir="rtl" className="whitespace-pre-wrap text-base leading-loose text-ink">
                  {liveOutput}
                </p>
              </div>
            ) : (
              <div className="flex h-full min-h-[300px] flex-col items-center justify-center p-8 text-center">
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-highlight text-brand">
                  <Star size={22} />
                </span>
                <h3 className="text-base font-bold text-ink">نسخهٔ پیراسته اینجا نمایش داده می‌شود</h3>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink-soft sm:text-sm">
                  متن خود را بنویسید یا با دکمهٔ گفتار بخوانید، سپس «ویرایش و پیرایش» را بزنید.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

function DiffText({ original, modified }: { original: string; modified: string }) {
  const origTokens = new Set(
    original
      .split(/\s+/)
      .map((s) => s.trim().replace(/[.,!؟،؛]/g, ''))
      .filter(Boolean),
  )
  const tokens = modified.split(/(\s+)/)
  return (
    <p dir="rtl" className="whitespace-pre-wrap text-base leading-loose text-ink sm:text-lg">
      {tokens.map((token, idx) => {
        if (!token.trim()) return <span key={idx}>{token}</span>
        const cleanToken = token.trim().replace(/[.,!؟،؛]/g, '')
        const isChanged = !origTokens.has(cleanToken)
        return isChanged ? (
          <mark key={idx} className="v-diff-add not-italic">
            {token}
          </mark>
        ) : (
          <span key={idx}>{token}</span>
        )
      })}
    </p>
  )
}

async function copyText(t: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(t)
    return true
  } catch {
    return false
  }
}
