'use client'

import { useState } from 'react'
import { MODES, getMode } from '@/domain/modes'
import { useActiveTheme } from '@/hooks/useActiveTheme'
import { playTactileSound } from '@/domain/audioFeedback'
import { ModeGlyph } from './ModeGlyph'
import {
  CheckGlyph,
  ChevronDownGlyph,
  CloseGlyph,
  EditGlyph,
  MicGlyph,
} from '../Glyphs'

interface PersianKeyboardProps {
  activeModeId: string
  onSelectMode: (modeId: string) => void
  onQuickEdit: () => void
  onToggleDictation?: () => void
  dictationListening?: boolean
  busy?: boolean
  onInsert: (char: string) => void
  onBackspace: () => void
  onHalfSpace: () => void
  onNewLine: () => void
  onClose: () => void
}

const ROW_1 = ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'چ']
const ROW_2 = ['ش', 'س', 'ی', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ک', 'گ']
const ROW_3 = ['ظ', 'ط', 'ز', 'ر', 'ذ', 'د', 'پ', 'و', 'ژ', 'آ']
const ROW_NUMS = ['۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '۰']
const ROW_SYMBOLS = ['،', '؛', '؟', '!', '.', '«', '»', ':', '–', '٪']

export function PersianKeyboard({
  activeModeId,
  onSelectMode,
  onQuickEdit,
  onToggleDictation,
  dictationListening = false,
  busy = false,
  onInsert,
  onBackspace,
  onHalfSpace,
  onNewLine,
  onClose,
}: PersianKeyboardProps) {
  const [view, setView] = useState<'alpha' | 'numeric' | 'styles'>('alpha')
  const activeTheme = useActiveTheme()
  const activeMode = getMode(activeModeId)

  return (
    <div className="glass-inset p-3 select-none space-y-2.5" dir="rtl">
      {/* Top Smart Assistant Bar: Style Picker Box Toggle + Quick Edit + Mic + Close */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              playTactileSound(activeTheme, 'special')
              setView(view === 'styles' ? 'alpha' : 'styles')
            }}
            className={`v-chip min-h-[40px] px-3 text-xs ${view === 'styles' ? 'v-chip-active' : ''}`}
            aria-expanded={view === 'styles'}
          >
            <ModeGlyph modeId={activeMode.id} size={14} />
            <span>لحن: {activeMode.label}</span>
            <ChevronDownGlyph size={12} />
          </button>

          <button
            type="button"
            onClick={() => {
              playTactileSound(activeTheme, 'action')
              onQuickEdit()
            }}
            disabled={busy}
            className="v-btn-primary min-h-[40px] px-3.5 py-1.5 text-xs"
          >
            <EditGlyph size={13} />
            <span>{busy ? 'در حال ویرایش…' : 'ویرایش متن'}</span>
          </button>

          {onToggleDictation && (
            <button
              type="button"
              onClick={onToggleDictation}
              className={`v-chip min-h-[40px] px-3 text-xs ${dictationListening ? 'v-chip-active' : ''}`}
              aria-label="گفتار به متن"
            >
              <MicGlyph size={14} />
              <span>{dictationListening ? 'توقف ضبط' : 'گفتار'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              playTactileSound(activeTheme, 'tap')
              setView(view === 'numeric' ? 'alpha' : 'numeric')
            }}
            className="v-chip min-h-[40px] px-3 text-xs"
          >
            {view === 'numeric' ? 'الفبا' : '۱۲۳'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="v-chip min-h-[40px] px-2.5 text-xs"
            aria-label="بستن صفحه‌کلید"
          >
            <CloseGlyph size={13} />
          </button>
        </div>
      </div>

      {/* Style Selection Screen / Box inside the Keyboard */}
      {view === 'styles' ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-bold text-ink">
              لحن نوشتار خود را انتخاب کنید ({MODES.length.toLocaleString('fa-IR')} سبک)
            </p>
            <button
              type="button"
              onClick={() => setView('alpha')}
              className="text-xs font-semibold text-brand hover:underline cursor-pointer"
            >
              بازگشت به کلیدها
            </button>
          </div>
          <div className="grid max-h-[240px] grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
            {MODES.map((m) => {
              const selected = m.id === activeModeId
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    playTactileSound(activeTheme, 'special')
                    onSelectMode(m.id)
                    setView('alpha')
                  }}
                  className={`flex min-h-[52px] items-start justify-between gap-2 rounded-2xl border px-3 py-2 text-start transition-colors cursor-pointer ${
                    selected
                      ? 'border-brand bg-highlight text-ink'
                      : 'border-border bg-surface text-ink hover:border-brand/40'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <ModeGlyph modeId={m.id} size={14} className="shrink-0 text-brand" />
                      <span className="truncate">{m.label}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-ink-soft">
                      {m.tagline}
                    </span>
                  </div>
                  {selected && <CheckGlyph size={14} className="mt-0.5 shrink-0 text-brand" />}
                </button>
              )
            })}
          </div>
        </div>
      ) : view === 'alpha' ? (
        <div className="space-y-1.5">
          <div className="flex justify-center gap-1">
            {ROW_1.map((ch) => (
              <KeyButton key={ch} label={ch} onClick={() => onInsert(ch)} />
            ))}
          </div>
          <div className="flex justify-center gap-1 pr-2">
            {ROW_2.map((ch) => (
              <KeyButton key={ch} label={ch} onClick={() => onInsert(ch)} />
            ))}
          </div>
          <div className="flex justify-center gap-1">
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'tap')
                onBackspace()
              }}
              className="flex min-h-[44px] max-w-[56px] flex-1 items-center justify-center rounded-xl border border-border bg-highlight text-sm font-bold text-brand active:scale-95 transition-transform cursor-pointer"
              aria-label="پاک کردن"
            >
              ⌫
            </button>
            {ROW_3.map((ch) => (
              <KeyButton key={ch} label={ch} onClick={() => onInsert(ch)} />
            ))}
          </div>
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'special')
                onHalfSpace()
              }}
              className="min-h-[44px] rounded-full border border-brand/30 bg-highlight px-3.5 text-xs font-bold text-brand active:scale-95 transition-transform cursor-pointer"
            >
              نیم‌فاصله
            </button>
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'tap')
                onInsert(' ')
              }}
              className="min-h-[44px] max-w-[220px] flex-1 rounded-full border border-border bg-surface text-xs font-semibold text-ink active:scale-95 transition-transform cursor-pointer"
            >
              فاصله
            </button>
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'tap')
                onInsert('،')
              }}
              className="min-h-[44px] w-11 rounded-xl border border-border bg-surface text-base font-bold text-ink active:scale-95 transition-transform cursor-pointer"
            >
              ،
            </button>
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'tap')
                onInsert('.')
              }}
              className="min-h-[44px] w-11 rounded-xl border border-border bg-surface text-base font-bold text-ink active:scale-95 transition-transform cursor-pointer"
            >
              .
            </button>
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'special')
                onNewLine()
              }}
              className="min-h-[44px] rounded-full border border-border bg-surface px-3.5 text-xs font-bold text-ink active:scale-95 transition-transform cursor-pointer"
            >
              خط بعد
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex justify-center gap-1.5">
            {ROW_NUMS.map((n) => (
              <KeyButton key={n} label={n} onClick={() => onInsert(n)} />
            ))}
          </div>
          <div className="flex justify-center gap-1.5">
            {ROW_SYMBOLS.map((s) => (
              <KeyButton key={s} label={s} onClick={() => onInsert(s)} />
            ))}
          </div>
          <div className="flex items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'tap')
                onInsert('«»')
              }}
              className="min-h-[44px] rounded-full border border-border bg-surface px-4 text-xs font-bold text-ink cursor-pointer"
            >
              «گیومه»
            </button>
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'special')
                onHalfSpace()
              }}
              className="min-h-[44px] rounded-full border border-brand/30 bg-highlight px-4 text-xs font-bold text-brand cursor-pointer"
            >
              نیم‌فاصله
            </button>
            <button
              type="button"
              onClick={() => {
                playTactileSound(activeTheme, 'tap')
                onBackspace()
              }}
              className="min-h-[44px] rounded-full border border-border bg-highlight px-4 text-xs font-bold text-brand cursor-pointer"
            >
              ⌫ پاک کردن
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function KeyButton({ label, onClick }: { label: string; onClick: () => void }) {
  const activeTheme = useActiveTheme()
  return (
    <button
      type="button"
      onClick={() => {
        playTactileSound(activeTheme, 'tap')
        onClick()
      }}
      className="flex min-h-[44px] min-w-[26px] flex-1 items-center justify-center rounded-xl border border-border bg-surface text-base font-bold text-ink active:scale-95 transition-transform cursor-pointer sm:min-w-[34px] sm:text-lg"
    >
      {label}
    </button>
  )
}
