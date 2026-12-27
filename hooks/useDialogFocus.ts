'use client'

import { useEffect, type RefObject } from 'react'

/** One shared keyboard contract for the mobile menu and style picker. */
export function useDialogFocus(open: boolean, box: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLButtonElement | null>, close: () => void) {
  useEffect(() => {
    const node = box.current
    if (!open || !node) return
    const opener = trigger.current
    const choices = () => Array.from(node.querySelectorAll<HTMLElement>(
      'a[href],button:not(:disabled),[tabindex="0"]')).filter(el => el.getClientRects().length)
    ;(node.querySelector<HTMLElement>('[aria-pressed=true]') ?? choices()[0])?.focus()
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
      if (e.key !== 'Tab') return
      const items = choices(), first = items[0], last = items[items.length - 1]
      if ((!node.contains(document.activeElement)) || (e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first)?.focus()
      }
    }
    document.addEventListener('keydown', keys, true)
    return () => {
      document.removeEventListener('keydown', keys, true)
      if (opener?.isConnected && (node.contains(document.activeElement) || document.activeElement === document.body)) opener.focus()
    }
  }, [open, box, trigger, close])
}
