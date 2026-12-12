'use client'

import { useState } from 'react'
import { faVersion, installInAppUpdate } from '@/domain/updates'
import { useUpdate } from '@/hooks/useUpdate'
import { CloseGlyph, DownloadGlyph } from './Glyphs'
import { Star } from './Star'

/**
 * Clean, dismissible 1-click in-app update banner (75-Year-Old Rule).
 * Quietly checks GitHub releases in the background; tapping "به‌روزرسانی و نصب"
 * installs directly inside the app (Android native APK installer, PWA reload, or
 * iOS SideStore feed) without sending the user to GitHub.
 */
export function UpdateNotice() {
  const { newer, info } = useUpdate()
  const [dismissed, setDismissed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  if (!newer || !info || dismissed) return null

  const handleInstall = async () => {
    if (busy) return
    setBusy(true)
    setStatusMsg('در حال آماده‌سازی و دریافت نسخهٔ جدید ویراستار…')
    const res = await installInAppUpdate(info)
    setStatusMsg(res.message)
    if (!res.ok) setBusy(false)
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-highlight/70 px-5 py-3 text-xs sm:text-sm"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Star size={16} className="shrink-0 text-brand" />
        <p className="font-semibold text-ink">
          {statusMsg || (
            <>
              نسخهٔ جدید{' '}
              <span className="font-extrabold text-brand tabular-nums">
                {faVersion(newer)}
              </span>{' '}
              ویراستار آمادهٔ نصب است.
            </>
          )}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleInstall()}
          disabled={busy}
          className="v-btn-primary min-h-[44px] px-4 py-2 text-xs disabled:opacity-60"
        >
          <DownloadGlyph size={14} />
          <span>{busy ? 'در حال نصب…' : 'به‌روزرسانی و نصب'}</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="v-btn-ghost min-h-[44px] px-3 py-2 text-xs"
          aria-label="بعداً یادآوری کن"
        >
          <CloseGlyph size={13} />
          <span>بعداً</span>
        </button>
      </div>
    </div>
  )
}
