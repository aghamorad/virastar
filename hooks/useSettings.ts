'use client'

import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, HOSTED_ENDPOINT, type EngineSettings } from '@/domain/engine'
import { syncSettingsToNativeKeyboard } from '@/services/nativeBridge'

// v3: Cloudflare Workers AI is the default engine, plus BYO Cloudflare Token,
// verified ONNX offline models, and smart Persian dictation preferences.
const KEY = 'virastar-settings-v3'
const LEGACY_KEY = 'virastar-settings-v2'
const SYNC_EVENT = 'virastar-settings-change'

function migrateLegacy(raw: string): Partial<EngineSettings> {
  try {
    const old = JSON.parse(raw) as Partial<EngineSettings>
    const migrated: Partial<EngineSettings> = {
      geminiApiKey: old.geminiApiKey || '',
      groqApiKey: old.groqApiKey || '',
      customEndpoint: old.customEndpoint || DEFAULT_SETTINGS.customEndpoint,
      customModel: old.customModel || DEFAULT_SETTINGS.customModel,
    }
    if (old.backend === 'direct-gemini' && old.geminiApiKey) {
      migrated.backend = 'direct-gemini'
    } else if (old.backend === 'direct-groq' && old.groqApiKey) {
      migrated.backend = 'direct-groq'
      migrated.model = 'llama-3.3-70b-versatile'
    } else if (old.backend === 'custom-worker' && old.endpoint && old.endpoint !== HOSTED_ENDPOINT) {
      migrated.backend = 'custom-worker'
      migrated.endpoint = old.endpoint
    }
    return migrated
  } catch {
    return {}
  }
}

function readStoredSettings(): EngineSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_SETTINGS
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy) {
      const merged = { ...DEFAULT_SETTINGS, ...migrateLegacy(legacy) }
      localStorage.setItem(KEY, JSON.stringify(merged))
      return merged
    }
  } catch {
    /* ignore malformed storage */
  }
  return DEFAULT_SETTINGS
}

export function useSettings(): [EngineSettings, (s: EngineSettings) => void] {
  const [settings, setSettings] = useState<EngineSettings>(DEFAULT_SETTINGS)

  useEffect(() => {
    const initial = readStoredSettings()
    setSettings(initial)
    syncSettingsToNativeKeyboard(initial)

    const onSync = () => {
      setSettings(readStoredSettings())
    }
    window.addEventListener(SYNC_EVENT, onSync)
    window.addEventListener('storage', onSync)
    return () => {
      window.removeEventListener(SYNC_EVENT, onSync)
      window.removeEventListener('storage', onSync)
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
