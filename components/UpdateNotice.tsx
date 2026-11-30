'use client'

import { useState } from 'react'
import { DOWNLOAD, faVersion } from '@/domain/updates'
import { useUpdate } from '@/hooks/useUpdate'
import { CloseGlyph, DownloadGlyph } from './Glyphs'
import { Star } from './Star'

/**
 * Clean, dismissible "Update Available" dialog banner at the top of the workspace sheet.
 * Quietly checks GitHub releases in the background; never blocks startup.
 */
export function UpdateNotice() {
  const { newer } = useUpdate()
  const [dismissed, setDismissed] = useState(false)
  if (!newer || dismissed) return null

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-highlight/70 px-5 py-3 text-xs sm:text-sm"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Star size={16} className="shrink-0 text-brand" />
        <p className="font-semibold text-ink">
          نسخهٔ جدید <span className="font-extrabold text-brand tabular-nums">{faVersion(newer)}</span> ویراستار منتشر شده است.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <a
          href={DOWNLOAD}
          target="_blank"
          rel="noreferrer"
          className="v-btn-primary min-h-[36px] px-4 py-1.5 text-xs"
        >
          <DownloadGlyph size={14} />
          <span>دریافت نسخهٔ جدید</span>
        </a>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="v-btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
          aria-label="بعداً یادآوری کن"
        >
          <CloseGlyph size={13} />
          <span>بعداً</span>
        </button>
      </div>
    </div>
  )
}
