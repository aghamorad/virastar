'use client'

import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type EngineSettings } from '@/domain/engine'
import { syncSettingsToNativeKeyboard } from '@/services/nativeBridge'

// v3: Cloudflare Workers AI is the default engine, plus BYO Cloudflare Token,
// verified ONNX offline models, and smart Persian dictation preferences.
const KEY = 'virastar-settings-v3'
const LEGACY_KEY = 'virastar-settings-v2'
const SYNC_EVENT = 'virastar-settings-change'

// A missing profile is a first launch. A present but unrecognizable profile is
// NOT a first launch: silently choosing the hosted worker could disclose a draft.
function safeSettings(): EngineSettings {
  return { ...DEFAULT_SETTINGS, engine: 'offline', backend: 'rules', localModel: '', dictationEngine: 'device' }
}
function parseSettings(raw: string): EngineSettings {
  const x: unknown = JSON.parse(raw)
  if (!x || typeof x !== 'object' || Array.isArray(x)) return safeSettings()
  const src = x as Record<string, unknown>
  const known = ['workersai','byo-cloudflare','custom-worker','gemini','direct-gemini','direct-groq','local-ollama','rules']
  const clean = { ...DEFAULT_SETTINGS }
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof EngineSettings)[]) {
    if (typeof src[key] === typeof DEFAULT_SETTINGS[key]) Object.assign(clean, { [key]: src[key] })
  }
  if (src.engine === 'offline' || src.backend === 'rules' || (typeof src.localModel === 'string' && src.localModel.length > 0)) {
    return { ...clean, engine: 'offline', backend: 'rules' }
  }
  if (typeof src.backend !== 'string' || !known.includes(src.backend) || (src.engine !== undefined && src.engine !== 'online')) return safeSettings()
  // Missing private routes must not inherit the public hosted endpoint.
  if (src.backend === 'custom-worker' && (typeof src.endpoint !== 'string' || !src.endpoint.trim())) return safeSettings()
  return clean
}
function readStoredSettings(): EngineSettings {
  if (typeof localStorage === 'undefined') return safeSettings()
  try {
    const raw = localStorage.getItem(KEY)
    if (raw !== null) return parseSettings(raw)
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy !== null) {
      const migrated = parseSettings(legacy)
      try { localStorage.setItem(KEY, JSON.stringify(migrated)) } catch { /* use it in memory */ }
      return migrated
    }
    return DEFAULT_SETTINGS
  } catch { return safeSettings() }
}

export function useSettings(): [EngineSettings, (s: EngineSettings) => void] {
  const [settings, setSettings] = useState<EngineSettings>(safeSettings)

  useEffect(() => {
    const initial = readStoredSettings()
    setSettings(initial)
    syncSettingsToNativeKeyboard(initial)

    const onSync = () => {
      setSettings(readStoredSettings())
    }
    window.addEventListener(SYNC_EVENT, onSync)
    const onStorage = (e: StorageEvent) => { if (!e.key || e.key === KEY || e.key === LEGACY_KEY) onSync() }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(SYNC_EVENT, onSync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const save = useCallback((next: EngineSettings) => {
    setSettings(next)
    syncSettingsToNativeKeyboard(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(SYNC_EVENT))
  }, [])

  return [settings, save]
}
