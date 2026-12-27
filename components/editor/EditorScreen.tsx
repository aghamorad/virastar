'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MODES, QUICK_MODE_IDS, getMode } from '@/domain/modes'
import { runEdit, type EditResult } from '@/domain/engine'
import { applyHunkChoices, buildDiffHunks, countChanges } from '@/domain/diff'
import { useDialogFocus } from '@/hooks/useDialogFocus'
import { useSettings } from '@/hooks/useSettings'
import { appendHistory } from '@/hooks/useHistory'
import { useClipboardStash } from '@/hooks/useClipboardStash'
import { useDictation } from '@/hooks/useDictation'
import { useActiveTheme } from '@/hooks/useActiveTheme'
import {
  DEFAULT_WRITING_PREFS,
  readWritingPreferences,
  saveWritingPreferences,
  type EditIntensity,
  type EditLength,
  type WritingPreferences,
} from '@/domain/preferences'
import { playTactileSound } from '@/domain/audioFeedback'
import { clearDraft, readDraft } from '@/services/draft'
import { syncSettingsToNativeKeyboard } from '@/services/nativeBridge'
import { ModeGlyph } from './ModeGlyph'
import {
  CheckGlyph,
  ChevronDownGlyph,
  CloseGlyph,
  CopyGlyph,
  EditGlyph,
  MicGlyph,
  PasteGlyph,
  SaveGlyph,
  ShareGlyph,
} from '../Glyphs'

const COMPARE_SET = ['rasmi', 'edari', 'khodmani', 'adabi'] as const

const SAMPLE_DRAFT =
  'سلام استاد خسته نباشین من تمرین این هفته رو فرستادم میخواستم بپرسم کی جواب میدین ممنون.'

function faNum(n: number): string {
  return n.toLocaleString('fa-IR')
}

function countWords(s: string): number {
  const m = s.match(/[\u0600-\u06FF][\u0600-\u06FF\u200C]*/g)
  return m ? m.length : 0
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${faNum(m)}:${s < 10 ? '۰' : ''}${faNum(s)}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

export function EditorScreen({ initialMode }: { initialMode?: string }) {
  const validInitial =
    initialMode && MODES.some((m) => m.id === initialMode) ? initialMode : 'tashih'
  const [modeId, setModeId] = useState<string>(validInitial)
  const [showAllModes, setShowAllModes] = useState(false)
  const [showTuning, setShowTuning] = useState(false)
  const [showStash, setShowStash] = useState(false)
  const [mobilePane, setMobilePane] = useState<'draft' | 'output'>('draft')
  const [prefs, setPrefs] = useState<WritingPreferences>(DEFAULT_WRITING_PREFS)
  const [input, setInput] = useState('')
  const [sourceSnapshot, setSourceSnapshot] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<EditResult | null>(null)
  const [liveOutput, setLiveOutput] = useState('')
  const [outputView, setOutputView] = useState<'diff' | 'clean'>('diff')
  const [rejectedIds, setRejectedIds] = useState<Set<number>>(new Set())
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [comparing, setComparing] = useState(false)
  const [compareResults, setCompareResults] = useState<Array<{ modeId: string; label: string; edited: EditResult; source: string }>>([])

  const activeTheme = useActiveTheme()
  const [settings] = useSettings()
  const stash = useClipboardStash()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const pickerRef = useRef<HTMLDivElement>(null)
  const styleBox = useRef<HTMLDivElement>(null)
  const styleTrigger = useRef<HTMLButtonElement>(null)
  const closeStyles = useCallback(() => setShowAllModes(false), [])
  useDialogFocus(showAllModes, styleBox, styleTrigger, closeStyles)
  const anchorRef = useRef<{ before: string; after: string } | null>(null)
  const editRun = useRef<AbortController | null>(null)
  const compareRun = useRef<AbortController | null>(null)
  const draftRevision = useRef(0)
  const latestInputRef = useRef(input)
  latestInputRef.current = input

  const dictation = useDictation(settings)
  const mode = getMode(modeId)
  const words = useMemo(() => countWords(input), [input])

  const isQuickMode = (QUICK_MODE_IDS as readonly string[]).includes(modeId)
  const quickModes = useMemo(
    () => QUICK_MODE_IDS.map((id) => getMode(id)),
    [],
  )

  const hunks = useMemo(() => {
    if (!result?.output) return []
    return buildDiffHunks(sourceSnapshot, result.output)
  }, [sourceSnapshot, result])

  const changeCount = useMemo(() => countChanges(hunks), [hunks])

  const finalOutput = useMemo(() => {
    if (!result?.output) return liveOutput
    if (rejectedIds.size === 0) return result.output
    return applyHunkChoices(hunks, rejectedIds)
  }, [result, liveOutput, hunks, rejectedIds])

  useEffect(() => {
    setPrefs(readWritingPreferences())
    const sync = () => setPrefs(readWritingPreferences())
    window.addEventListener('virastar-prefs-change', sync)
    return () => window.removeEventListener('virastar-prefs-change', sync)
  }, [])

  function updatePrefs(patch: Partial<WritingPreferences>) {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    saveWritingPreferences(next)
  }

  useEffect(() => {
    if (initialMode && MODES.some((m) => m.id === initialMode)) {
      setModeId(initialMode)
    }
  }, [initialMode])

  // Close the "all styles" popover on outside click or Escape
  useEffect(() => {
    if (!showAllModes) return
    const onPointer = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowAllModes(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAllModes(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [showAllModes])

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

  // Keyboard shortcuts: Cmd/Ctrl+Enter to edit, Cmd/Ctrl+Shift+C to copy
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role=dialog]')) return
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        void handleEdit()
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'c' || e.key === 'C')) {
        if (result && !busy && finalOutput) {
          e.preventDefault()
          void handleCopy()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function invalidateWork() {
    editRun.current?.abort()
    compareRun.current?.abort()
    editRun.current = compareRun.current = null
    setBusy(false)
    setComparing(false)
    setResult(null)
    setLiveOutput('')
    setCompareResults([])
    setRejectedIds(new Set())
    setEditError(null)
    setSaved(false)
    setCopied(false)
  }
  function changeDraft(next: string, fromDictation = false) {
    if (!fromDictation) {
      anchorRef.current = null
      dictation.cancel()
    }
    draftRevision.current++
    latestInputRef.current = next
    invalidateWork()
    setInput(next)
  }
  useEffect(() => {
    invalidateWork()
    anchorRef.current = null
    dictation.cancel()
    return () => {
      editRun.current?.abort()
      compareRun.current?.abort()
      draftRevision.current++
    }
    // A changed route or writing constraint starts a new edit context.
  }, [settings, prefs])

  function selectMode(nextId: string) {
    if (!MODES.some(m => m.id === nextId)) return
    if (nextId !== modeId) {
      invalidateWork()
      anchorRef.current = null
      dictation.cancel()
    }
    setModeId(nextId)
    setShowAllModes(false)
    syncSettingsToNativeKeyboard(settings, nextId)
  }

  function insertAtCursor(text: string) {
    playTactileSound(activeTheme, text === '\u200c' ? 'special' : 'tap')
    const el = inputRef.current
    if (!el) {
      changeDraft(latestInputRef.current + text)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = el.value.substring(0, start) + text + el.value.substring(end)
    changeDraft(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + text.length
      el.setSelectionRange(pos, pos)
    })
  }

  async function handleEdit(overrideModeId?: string, overrideText?: string) {
    const text = overrideText ?? latestInputRef.current
    const targetMode = overrideModeId ?? modeId
    if (!text.trim() || editRun.current || compareRun.current) return
    const run = new AbortController()
    editRun.current = run
    setResult(null)
    setCompareResults([])
    playTactileSound(activeTheme, 'action')
    setBusy(true)
    setEditError(null)
    setCopied(false)
    setSaved(false)
    setLiveOutput('')
    setRejectedIds(new Set())
    setSourceSnapshot(text)

    try {
      // runEdit automatically applies length, intensity & glossary preferences
      const res = await runEdit(text, targetMode, settings, (fullText) => {
        if (!run.signal.aborted) setLiveOutput(fullText)
      }, run.signal)
      if (run.signal.aborted) return
      setResult(res)
      setOutputView('diff')
      setMobilePane('output')
      playTactileSound(activeTheme, 'special')
    } catch (err) {
      if (run.signal.aborted) return
      setLiveOutput('')
      setEditError(err instanceof Error ? err.message : 'در ویرایش متن خطایی پیش آمد.')
    } finally {
      if (editRun.current === run) { editRun.current = null; setBusy(false) }
    }
  }

  function toggleHunk(id: number) {
    playTactileSound(activeTheme, 'tap')
    setRejectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleApplyToDraft() {
    if (!result || !finalOutput || latestInputRef.current !== sourceSnapshot) return
    playTactileSound(activeTheme, 'special')
    changeDraft(finalOutput)
    setMobilePane('draft')
    setResult(null)
    setLiveOutput('')
    setSourceSnapshot('')
    setRejectedIds(new Set())
  }

  function handleClear() {
    playTactileSound(activeTheme, 'tap')
    changeDraft('')
    setResult(null)
    setLiveOutput('')
    setSourceSnapshot('')
    setRejectedIds(new Set())
    setCompareResults([])
    setEditError(null)
  }

  async function handleCompareTones() {
    const text = latestInputRef.current
    if (!text.trim() || compareRun.current || editRun.current) return
    const run = new AbortController()
    compareRun.current = run
    setCompareResults([])
    playTactileSound(activeTheme, 'action')
    setComparing(true)
    setEditError(null)
    const targets = COMPARE_SET.filter((id) => id !== modeId).slice(0, 3)
    try {
      const settled = await Promise.all(
        targets.map(async (id) => {
          const m = getMode(id)
          const r = await runEdit(text, id, settings, undefined, run.signal)
          return { modeId: id, label: m.label, edited: r, source: text }
        }),
      )
      if (run.signal.aborted) return
      setCompareResults(settled)
      playTactileSound(activeTheme, 'special')
    } catch (err) {
      if (run.signal.aborted) return
      setEditError(err instanceof Error ? err.message : 'مقایسهٔ لحن‌ها انجام نشد.')
    } finally {
      if (compareRun.current === run) { compareRun.current = null; setComparing(false) }
    }
  }

  async function handlePaste() {
    const revision = draftRevision.current
    try {
      const text = await navigator.clipboard.readText()
      if (text && revision === draftRevision.current) insertAtCursor(text)
    } catch {
      /* clipboard permission denied */
    }
  }

  async function handleCopy() {
    if (!finalOutput) return
    playTactileSound(activeTheme, 'special')
    const ok = await copyText(finalOutput)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  function handleSave() {
    if (!result || !finalOutput) return
    playTactileSound(activeTheme, 'special')
    const entry = appendHistory({
      input: sourceSnapshot || input,
      output: finalOutput,
      modeId,
      engine: result.engine,
    })
    if (!entry) { setEditError('ذخیره نشد. حافظهٔ مرورگر در دسترس نیست یا پر شده است.'); return }
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  function handleShare() {
    if (!finalOutput) return
    playTactileSound(activeTheme, 'special')
    if (navigator.share) {
      navigator.share({ title: `ویراستار — ${mode.label}`, text: finalOutput }).catch(() => {})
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
      anchorRef.current = {
        before: el.value.substring(0, el.selectionStart),
        after: el.value.substring(el.selectionEnd),
      }
    } else {
      anchorRef.current = { before: input, after: '' }
    }
    dictation.start(
      (transcript, isFinal) => {
        const anchor = anchorRef.current
        if (!anchor) return
        const combined = anchor.before +
            (anchor.before && !anchor.before.endsWith(' ') ? ' ' : '') +
            transcript +
            anchor.after
        changeDraft(combined, true)
        if (isFinal && settings.dictationAutoPolish && combined.trim()) {
          void handleEdit(modeId, combined)
        }
      },
      () => {
        anchorRef.current = null
      },
    )
  }

  const engineLabel =
    result?.engine === 'online'
      ? 'هوش مصنوعی ابری'
      : result?.engine === 'offline'
        ? 'آفلاین / قواعد فارسی'
        : null

  return (
    <div data-editor className="mx-auto flex h-full max-w-6xl flex-col gap-2.5 lg:block lg:h-auto lg:space-y-5">
      {/* Calm Single-Line Tone Bar + Primary Action */}
      <div className="flex shrink-0 flex-row items-center justify-between gap-2 border-b border-border pb-2.5 lg:gap-3 lg:pb-4">
        {/* Mobile: Single compact mode selector button (zero sideways chip scroll) */}
        <div className="flex min-w-0 items-center gap-1.5 lg:flex-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
          <div className="hidden min-w-0 flex-1 items-center gap-1.5 lg:flex lg:flex-wrap">
          {quickModes.map((m) => {
            const active = m.id === modeId
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  selectMode(m.id)
                  playTactileSound(activeTheme, 'tap')
                }}
                aria-pressed={active}
                className={`v-chip text-xs sm:text-[13px] ${active ? 'v-chip-active' : ''}`}
              >
                <ModeGlyph modeId={m.id} size={14} />
                <span>{m.label}</span>
              </button>
            )
          })}
          </div>

          {/* All 13 Styles Popover */}
          <div className="relative" ref={pickerRef}>
            <button
              type="button"
              onClick={() => setShowAllModes((v) => !v)}
              ref={styleTrigger}
              aria-haspopup="dialog"
              aria-expanded={showAllModes}
              className={`v-chip text-xs sm:text-[13px] ${!isQuickMode ? 'v-chip-active' : ''}`}
            >
              <span className="lg:hidden">{mode.label}</span>
              <span className="hidden lg:inline">{!isQuickMode ? mode.label : 'سایر سبک‌ها'}</span>
              <ChevronDownGlyph size={13} />
            </button>

            {showAllModes && (
              <div
                className="glass-sheet-strong absolute right-0 top-12 z-40 w-[min(90vw,340px)] p-3"
                ref={styleBox}
                role="dialog"
                aria-label="همهٔ سبک‌های نگارش"
              >
                <p className="mb-2 px-1 text-xs font-bold text-ink-soft">
                  همهٔ {faNum(MODES.length)} سبک نگارش
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {MODES.map((m) => {
                    const active = m.id === modeId
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectMode(m.id)}
                        className={`flex min-h-[40px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-start transition-colors cursor-pointer lg:min-h-[50px] lg:rounded-2xl lg:px-3 lg:py-2 ${
                          active
                            ? 'border-brand bg-highlight text-ink'
                            : 'border-border bg-paper-deep text-ink hover:border-brand/40'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                          <ModeGlyph modeId={m.id} size={14} className="shrink-0 text-brand" />
                          <span className="truncate">{m.label}</span>
                        </span>
                        <span className="mt-0.5 hidden truncate text-[11px] text-ink-soft lg:block">
                          {m.tagline}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* The One Primary Action + Quiet Tuning Trigger */}
        <div className="flex shrink-0 items-center gap-1.5 lg:w-auto lg:gap-2">
          <button
            type="button"
            onClick={() => setShowTuning((v) => !v)}
            aria-expanded={showTuning}
            className={`v-chip min-h-[38px] shrink-0 px-2.5 text-xs ${
              showTuning || prefs.length !== 'normal' || prefs.intensity !== 'balanced' || prefs.glossary.length > 0
                ? 'border-brand text-brand'
                : ''
            }`}
            title="تنظیم طول، شدت تغییر و واژه‌نامه"
          >
            <span className="lg:hidden">تنظیم</span>
            <span className="hidden lg:inline">دقت و طول</span>
          </button>
          <button
            type="button"
            onClick={() => void handleEdit()}
            disabled={busy || comparing || !input.trim()}
            className="v-btn-primary min-h-[38px] shrink-0 px-4 text-xs lg:min-h-[44px] lg:px-6 lg:text-sm"
            title="اجرای ویرایش (⌘↵)"
          >
            <EditGlyph size={15} />
            <span>{busy ? 'در حال ویرایش…' : 'ویرایش'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Length / Intensity / Glossary Strip */}
      {showTuning && (
        <div className="glass-inset flex flex-wrap items-center justify-between gap-4 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-ink-soft">طول:</span>
            {([
              ['shorter', 'کوتاه‌تر'],
              ['normal', 'عادی'],
              ['longer', 'مفصل‌تر'],
            ] as Array<[EditLength, string]>).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => updatePrefs({ length: val })}
                className={`v-chip min-h-[32px] px-3 text-xs ${prefs.length === val ? 'v-chip-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-ink-soft">میزان تغییر:</span>
            {([
              ['light', 'فقط اصلاح'],
              ['balanced', 'متعادل'],
              ['full', 'بازنویسی کامل'],
            ] as Array<[EditIntensity, string]>).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => updatePrefs({ intensity: val })}
                className={`v-chip min-h-[32px] px-3 text-xs ${prefs.intensity === val ? 'v-chip-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          {prefs.glossary.length > 0 && (
            <span className="text-[11px] font-semibold text-brand">
              {faNum(prefs.glossary.length)} واژهٔ قفل‌شده فعال است
            </span>
          )}
        </div>
      )}

      {/* Subtle Error Strip */}
      {editError && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-paper-deep px-4 py-2.5 text-xs text-ink">
          <span className="font-semibold" style={{ color: 'var(--color-danger)' }}>
            {editError}
          </span>
          <button
            type="button"
            onClick={() => setEditError(null)}
            className="p-1 text-ink-soft hover:text-ink cursor-pointer"
            aria-label="بستن"
          >
            <CloseGlyph size={14} />
          </button>
        </div>
      )}

      {/* Mobile Draft / Output Switcher (zero stacked-pane scrolling) */}
      <div className="grid shrink-0 grid-cols-2 gap-1 rounded-full border border-border bg-paper-deep p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('draft')}
          className={`min-h-[38px] rounded-full text-xs font-bold transition-colors cursor-pointer ${
            mobilePane === 'draft' ? 'bg-brand text-on-brand' : 'text-ink-soft'
          }`}
        >
          پیش‌نویس ({faNum(words)})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('output')}
          className={`min-h-[38px] rounded-full text-xs font-bold transition-colors cursor-pointer ${
            mobilePane === 'output' ? 'bg-brand text-on-brand' : 'text-ink-soft'
          }`}
        >
          نتیجه{changeCount > 0 ? ` (${faNum(changeCount)})` : ''}
        </button>
      </div>

      {/* Clean Dual Writing Canvas (Draft | Refined with Word-Level Diff) */}
      <div className="grid min-h-0 flex-1 items-stretch gap-4 lg:grid-cols-2">
        {/* Draft Pane */}
        <section className={`glass-inset min-h-0 flex-col overflow-hidden lg:flex lg:min-h-[520px] ${mobilePane === 'draft' ? 'flex flex-1' : 'hidden'}`}>
          <div className="flex min-h-[48px] flex-wrap items-center justify-between gap-1.5 border-b border-border px-3 py-2 lg:min-h-[54px] lg:px-4">
            <div className="hidden items-center gap-2 lg:flex">
              <span className="text-sm font-bold text-ink">پیش‌نویس</span>
              <span className="text-xs text-ink-soft tabular-nums">
                {faNum(words)} واژه
              </span>
            </div>
            <div className="flex w-full flex-wrap items-center justify-between gap-1 lg:w-auto lg:justify-end lg:gap-1.5">
              <button
                type="button"
                onClick={() => insertAtCursor('\u200c')}
                className="v-chip min-h-[34px] px-2.5 text-xs text-brand"
                title="درج نیم‌فاصله"
              >
                نیم‌فاصله
              </button>
              <button
                type="button"
                onClick={() => setShowStash((v) => !v)}
                aria-expanded={showStash}
                className={`v-chip min-h-[34px] px-2.5 text-xs ${showStash ? 'v-chip-active' : ''}`}
                title="کلیپ‌بورد ذخیره‌شده"
              >
                <span>کلیپ‌بورد</span>
                {stash.items.length > 0 && (
                  <span className="tabular-nums">({faNum(stash.items.length)})</span>
                )}
              </button>
              <button
                type="button"
                onClick={handlePaste}
                className="v-chip min-h-[34px] px-2.5 text-xs"
              >
                <PasteGlyph size={13} />
                <span>چسباندن</span>
              </button>
              {input && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="v-chip min-h-[34px] px-2.5 text-xs"
                >
                  پاک
                </button>
              )}
            </div>
          </div>

          {/* Collapsible Saved Clipboard Drawer */}
          {showStash && (
            <div className="border-b border-border bg-surface/90 px-4 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-ink">کلیپ‌بورد ذخیره‌شده</span>
                <div className="flex items-center gap-1.5">
                  {input.trim() && (
                    <button
                      type="button"
                      onClick={() => stash.add(input)}
                      className="v-chip min-h-[30px] px-2.5 text-[11px] text-brand"
                    >
                      ذخیرهٔ پیش‌نویس
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const t = await navigator.clipboard.readText()
                        if (t) stash.add(t)
                      } catch {
                        /* permission denied */
                      }
                    }}
                    className="v-chip min-h-[30px] px-2.5 text-[11px]"
                  >
                    + از کلیپ‌بورد سیستم
                  </button>
                  {stash.items.length > 0 && (
                    <button
                      type="button"
                      onClick={stash.clear}
                      className="text-[11px] font-semibold text-ink-soft hover:text-ink cursor-pointer"
                    >
                      پاک همه
                    </button>
                  )}
                </div>
              </div>

              {stash.items.length === 0 ? (
                <p className="text-xs text-ink-soft">
                  هنوز متنی در کلیپ‌بورد ذخیره نکرده‌اید. متن‌های پرکاربرد یا ناتمام را اینجا نگه دارید تا هر وقت برگشتید در دسترس باشند.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {stash.items.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-paper-deep px-3 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          changeDraft(item.text)
                          setShowStash(false)
                        }}
                        className="min-w-0 flex-1 truncate text-start font-medium text-ink hover:text-brand cursor-pointer"
                        title="درج در پیش‌نویس"
                      >
                        {item.text}
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void copyText(item.text)}
                          className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-brand hover:bg-highlight cursor-pointer"
                        >
                          کپی
                        </button>
                        <button
                          type="button"
                          onClick={() => stash.remove(item.id)}
                          className="p-0.5 text-ink-soft hover:text-ink cursor-pointer"
                          aria-label="حذف"
                        >
                          <CloseGlyph size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Compact Dictation Status */}
          {(dictation.listening || dictation.transcribing || dictation.error) && (
            <div className="border-b border-border bg-surface px-4 py-2 text-xs">
              {dictation.listening && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-brand">
                    در حال گوش دادن… {formatSeconds(dictation.elapsedSeconds)}
                  </span>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {[18, 35, 55, 75, 92].map((threshold, idx) => (
                      <span
                        key={idx}
                        className="w-1 rounded-full"
                        style={{
                          height: `${8 + idx * 3}px`,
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
                <span className="font-semibold text-brand">
                  {dictation.statusNote ?? 'در حال تبدیل گفتار به متن…'}
                </span>
              )}
              {dictation.error && (
                <div className="flex items-center justify-between gap-2" style={{ color: 'var(--color-danger)' }}>
                  <span>{dictation.error}</span>
                  <button type="button" onClick={dictation.clearError} aria-label="بستن">
                    <CloseGlyph size={13} />
                  </button>
                </div>
              )}
            </div>
          )}

          <textarea
            id="virastar-input"
            ref={inputRef}
            dir="rtl"
            value={input}
            onChange={(e) => changeDraft(e.target.value)}
            placeholder="متن فارسی خود را اینجا بنویسید یا بچسبانید…"
            className="min-h-0 flex-1 resize-none bg-transparent p-3.5 text-start text-[16px] leading-[1.8] text-ink placeholder:text-ink-soft/55 lg:min-h-[280px] lg:p-5 lg:text-[17px] lg:leading-[1.9]"
          />

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2 lg:px-4 lg:py-2.5">
            <div className="flex items-center gap-2">
              {dictation.supported && (
                <button
                  type="button"
                  onClick={toggleDictation}
                  disabled={dictation.transcribing}
                  className={`v-chip min-h-[36px] px-3 text-xs ${dictation.listening ? 'v-chip-active' : ''}`}
                >
                  <MicGlyph size={14} />
                  <span>{dictation.listening ? 'توقف ضبط' : 'گفتار'}</span>
                </button>
              )}
              {!input && (
                <button
                  type="button"
                  onClick={() => changeDraft(SAMPLE_DRAFT)}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  امتحان با متن نمونه
                </button>
              )}
            </div>
            <span className="hidden text-[11px] text-ink-soft lg:inline">
              {mode.tagline} · ⌘↵
            </span>
          </div>
        </section>

        {/* Refined Output Pane */}
        <section className={`glass-inset min-h-0 flex-col overflow-hidden lg:flex lg:min-h-[520px] ${mobilePane === 'output' ? 'flex flex-1' : 'hidden'}`}>
          <div className="flex min-h-[54px] flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-ink">
                خروجی ({mode.label})
              </span>
              {result && changeCount > 0 && (
                <span className="rounded-full bg-highlight px-2 py-0.5 text-[11px] font-bold text-brand tabular-nums">
                  {faNum(changeCount)} تغییر
                </span>
              )}
            </div>

            {result && (
              <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setOutputView('diff')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    outputView === 'diff'
                      ? 'bg-brand text-on-brand'
                      : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  تغییرات
                </button>
                <button
                  type="button"
                  onClick={() => setOutputView('clean')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    outputView === 'clean'
                      ? 'bg-brand text-on-brand'
                      : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  متن نهایی
                </button>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:overflow-y-auto lg:p-5">
            {busy && !liveOutput && (
              <p className="text-sm text-ink-soft">در حال بررسی و بازنویسی…</p>
            )}

            {!busy && !result && !liveOutput && (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-center">
                <p className="text-sm font-semibold text-ink-soft">
                  نتیجهٔ ویرایش اینجا نمایش داده می‌شود
                </p>
                <p className="max-w-xs text-xs leading-relaxed text-ink-soft/80">
                  در حالت «تغییرات»، می‌توانید روی هر اصلاح بزنید تا آن را بپذیرید یا رد کنید.
                </p>
              </div>
            )}

            {busy && liveOutput && (
              <p dir="rtl" className="whitespace-pre-wrap text-[17px] leading-[1.9] text-ink">
                {liveOutput}
              </p>
            )}

            {!busy && result && outputView === 'clean' && (
              <p dir="rtl" className="whitespace-pre-wrap text-[17px] leading-[1.9] text-ink">
                {finalOutput}
              </p>
            )}

            {!busy && result && outputView === 'diff' && (
              <div className="space-y-3 text-start">
                <div dir="rtl" className="whitespace-pre-wrap text-start text-[17px] leading-[1.95] text-ink">
                  {hunks.map((h) => {
                    if (h.kind === 'equal') {
                      return <span key={h.id}>{h.before}</span>
                    }
                    const rejected = rejectedIds.has(h.id)
                    return (
                      <button
                        key={h.id}
                        type="button"
                        aria-pressed={!rejected}
                        onClick={() => toggleHunk(h.id)}
                        className={`v-diff-hunk ${rejected ? 'v-diff-hunk-rejected' : ''}`}
                        title={
                          rejected
                            ? 'رد شده — برای پذیرش دوباره کلیک کنید'
                            : 'پذیرفته شده — برای بازگرداندن به متن اصلی کلیک کنید'
                        }
                      >
                        {rejected ? (
                          <span className="underline decoration-dotted">{h.before || '∅'}</span>
                        ) : (
                          <>
                            {h.before && <span className="v-diff-del">{h.before}</span>}
                            {h.before && h.after ? ' ' : ''}
                            {h.after && <span className="v-diff-ins">{h.after}</span>}
                          </>
                        )}
                      </button>
                    )
                  })}
                </div>
                {changeCount > 0 && (
                  <p className="text-[11px] text-ink-soft">
                    برای رد یا پذیرش هر تغییر، روی همان بخش کلیک کنید.
                    {rejectedIds.size > 0 && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => setRejectedIds(new Set())}
                          className="font-bold text-brand hover:underline cursor-pointer"
                        >
                          پذیرش همه
                        </button>
                      </>
                    )}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!result || busy || !finalOutput}
                className="v-btn-ghost min-h-[34px] shrink-0 px-2.5 py-1 text-xs"
              >
                {copied ? <CheckGlyph size={13} /> : <CopyGlyph size={13} />}
                <span>{copied ? 'کپی شد' : 'کپی'}</span>
              </button>
              <button
                type="button"
                onClick={handleApplyToDraft}
                disabled={!result || busy}
                className="v-btn-ghost min-h-[34px] shrink-0 px-2.5 py-1 text-xs"
              >
                جایگزینی
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!result || busy}
                className="v-btn-ghost min-h-[34px] shrink-0 px-2.5 py-1 text-xs"
              >
                {saved ? <CheckGlyph size={13} /> : <SaveGlyph size={13} />}
                <span>{saved ? 'ذخیره شد' : 'ذخیره'}</span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                disabled={!result || busy || !finalOutput}
                className="v-btn-ghost min-h-[34px] shrink-0 px-2.5 py-1 text-xs"
                aria-label="اشتراک‌گذاری"
              >
                <ShareGlyph size={13} />
              </button>
              <button
                type="button"
                onClick={() => void handleCompareTones()}
                disabled={!input.trim() || comparing || busy}
                className="v-btn-ghost min-h-[34px] shrink-0 px-2.5 py-1 text-xs"
                title="مقایسهٔ هم‌زمان همین متن در ۳ لحن دیگر"
              >
                <span>{comparing ? 'مقایسه…' : '۳ لحن'}</span>
              </button>
            </div>
            {engineLabel && (
              <span className="hidden shrink-0 text-[11px] font-medium text-ink-soft sm:inline">{engineLabel}</span>
            )}
          </div>
        </section>
      </div>

      {/* Side-by-Side 3-Tone Comparison Strip */}
      {compareResults.length > 0 && (
        <section className="space-y-3 border-t border-border pt-4" aria-label="مقایسهٔ لحن‌ها">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">مقایسهٔ هم‌زمان در ۳ لحن دیگر</h2>
            <button
              type="button"
              onClick={() => setCompareResults([])}
              className="text-xs font-semibold text-ink-soft hover:text-ink cursor-pointer"
            >
              بستن
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {compareResults.map((item) => (
              <div key={item.modeId} className="glass-inset flex flex-col justify-between gap-3 p-4">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand">
                    <ModeGlyph modeId={item.modeId} size={13} />
                    {item.label}
                  </span>
                  <p dir="rtl" className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {item.edited.output}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (latestInputRef.current !== item.source) return
                      selectMode(item.modeId)
                      setSourceSnapshot(item.source)
                      setResult(item.edited)
                      setMobilePane('output')
                      setRejectedIds(new Set())
                      setOutputView('diff')
                      playTactileSound(activeTheme, 'special')
                    }}
                    className="text-xs font-bold text-brand hover:underline cursor-pointer"
                  >
                    انتخاب این نسخه
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(item.edited.output)}
                    className="text-xs font-semibold text-ink-soft hover:text-ink cursor-pointer"
                  >
                    کپی
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
