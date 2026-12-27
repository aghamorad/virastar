'use client'

import { useCallback, useEffect, useState } from 'react'

export interface StashItem {
  id: string
  text: string
  createdAt: number
}

const KEY = 'virastar-clipboard-stash-v1'
const MAX_ITEMS = 40

function readStash(): StashItem[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as StashItem[]
    return Array.isArray(parsed)
      ? parsed.filter((x) => typeof x?.id === 'string' && typeof x?.text === 'string')
      : []
  } catch {
    return []
  }
}

function writeStash(items: StashItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items))
    window.dispatchEvent(new Event('virastar-stash-change'))
  } catch {
    /* ignore quota errors */
  }
}

export function useClipboardStash() {
  const [items, setItems] = useState<StashItem[]>([])

  useEffect(() => {
    setItems(readStash())
    const sync = () => setItems(readStash())
    window.addEventListener('virastar-stash-change', sync)
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === KEY) sync() }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('virastar-stash-change', sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const add = useCallback((text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const current = readStash()
    // Move duplicate to top instead of creating clutter
    const deduped = current.filter((x) => x.text !== trimmed)
    const next: StashItem[] = [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text: trimmed, createdAt: Date.now() },
      ...deduped,
    ].slice(0, MAX_ITEMS)
    setItems(next)
    writeStash(next)
  }, [])

  const remove = useCallback((id: string) => {
    const next = readStash().filter((x) => x.id !== id)
    setItems(next)
    writeStash(next)
  }, [])

  const clear = useCallback(() => {
    setItems([])
    writeStash([])
  }, [])

  return { items, add, remove, clear }
}
