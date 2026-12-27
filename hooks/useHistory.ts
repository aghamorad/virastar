'use client'

import { useCallback, useEffect, useState } from 'react'

export interface HistoryEntry {
  id: string
  title: string
  input: string
  output: string
  modeId: string
  engine: 'offline' | 'online'
  at: number
}

const KEY = 'virastar-history'
const MAX = 40

function load(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const list = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list.filter((e): e is HistoryEntry => e && typeof e.id === 'string' &&
      typeof e.title === 'string' && typeof e.input === 'string' && typeof e.output === 'string' &&
      typeof e.modeId === 'string' && Number.isFinite(e.at) &&
      (e.engine === 'offline' || e.engine === 'online')).slice(0, MAX)
  } catch {
    return []
  }
}

function persist(list: HistoryEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

function titleFor(input: string): string {
  const t = input.replace(/\s+/g, ' ').trim()
  return t.length > 32 ? `${t.slice(0, 32)}…` : t || 'متن بی‌عنوان'
}

// The writing desk only appends on explicit Save. Loading and subscribing to
// every saved manuscript belongs to the History screen, not to the editor.
export function appendHistory(e: Omit<HistoryEntry, 'id' | 'at' | 'title'>): HistoryEntry | null {
  const entry: HistoryEntry = {
    ...e,
    id: Math.random().toString(36).slice(2, 10),
    at: Date.now(),
    title: titleFor(e.input),
  }
  return persist([entry, ...load()].slice(0, MAX)) ? entry : null
}

export function useHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>([])

  useEffect(() => {
    const sync = (e: StorageEvent) => { if (!e.key || e.key === KEY) setEntries(load()) }
    setEntries(load())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const remove = useCallback((id: string) => {
    const next = load().filter((e) => e.id !== id)
    if (persist(next)) setEntries(next)
  }, [])

  const clear = useCallback(() => {
    if (persist([])) setEntries([])
  }, [])

  return { entries, remove, clear }
}
