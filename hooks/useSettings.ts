'use client'

import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, HOSTED_ENDPOINT, type EngineSettings } from '@/domain/engine'
import { syncSettingsToNativeKeyboard } from '@/services/nativeBridge'

// v3: Cloudflare Workers AI is the default engine, plus BYO Cloudflare Token,
// verified ONNX offline models, and dictation preferences.
const KEY = 'virastar-settings-v3'
const LEGACY_KEY = 'virastar-settings-v2'

function migrateLegacy(raw: string): Partial<EngineSettings> {
  try {
    const old = JSON.parse(raw) as Partial<EngineSettings>
    // Preserve user keys/endpoints while upgrading default backend to Cloudflare Workers AI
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

export function useSettings(): [EngineSettings, (s: EngineSettings) => void] {
  const [settings, setSettings] = useState<EngineSettings>(DEFAULT_SETTINGS)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY)
      if (raw) {
        const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
        setSettings(merged)
        syncSettingsToNativeKeyboard(merged)
        return
      }
      const legacy = localStorage.getItem(LEGACY_KEY)
      if (legacy) {
        const merged = { ...DEFAULT_SETTINGS, ...migrateLegacy(legacy) }
        setSettings(merged)
        localStorage.setItem(KEY, JSON.stringify(merged))
        syncSettingsToNativeKeyboard(merged)
        return
      }
      syncSettingsToNativeKeyboard(DEFAULT_SETTINGS)
    } catch {
      /* ignore malformed storage */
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
  }, [])

  return [settings, save]
}
