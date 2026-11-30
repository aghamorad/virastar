// Bridge between the Virastar web/Capacitor app and the native mobile keyboard
// extensions (Android InputMethodService & iOS Keyboard Extension).
// Keeps AI settings, active style, and theme automatically synced to SharedPreferences
// (Android) or App Group UserDefaults (iOS), and exposes 1-tap keyboard setup actions.

import type { EngineSettings } from '@/domain/engine'

interface VirastarBridgePlugin {
  syncSettings?: (payload: Record<string, string>) => Promise<void>
  openKeyboardSettings?: () => Promise<void>
  showKeyboardPicker?: () => Promise<void>
  getPlatformInfo?: () => Promise<{ platform?: string; keyboardEnabled?: boolean; keyboardSelected?: boolean }>
}

function getNativeBridge(): VirastarBridgePlugin | null {
  if (typeof window === 'undefined') return null
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: Record<string, VirastarBridgePlugin>; getPlatform?: () => string }
    }
  ).Capacitor
  return cap?.Plugins?.VirastarBridge ?? null
}

export function getCapacitorPlatform(): 'ios' | 'android' | 'web' {
  if (typeof window === 'undefined') return 'web'
  const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor
  const p = cap?.getPlatform?.()
  if (p === 'ios' || p === 'android') return p
  return 'web'
}

export function syncSettingsToNativeKeyboard(settings: EngineSettings, activeMode?: string): void {
  const bridge = getNativeBridge()
  if (!bridge?.syncSettings) return
  void bridge
    .syncSettings({
      endpoint: settings.endpoint || 'https://virastar-edit.kharkhan.workers.dev',
      backend: settings.backend || 'workersai',
      model: settings.cloudflareModel || settings.model || '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      cloudflareAccountId: settings.cloudflareAccountId || '',
      cloudflareApiToken: settings.cloudflareApiToken || '',
      geminiApiKey: settings.geminiApiKey || '',
      groqApiKey: settings.groqApiKey || '',
      activeMode: activeMode || 'tashih',
      dictationEngine: settings.dictationEngine || 'whisper-cloud',
      dictationLanguage: settings.dictationLanguage || 'fa-IR',
    })
    .catch(() => {})
}

export async function openNativeKeyboardSettings(): Promise<boolean> {
  const bridge = getNativeBridge()
  if (!bridge?.openKeyboardSettings) return false
  try {
    await bridge.openKeyboardSettings()
    return true
  } catch {
    return false
  }
}

export async function showAndroidKeyboardPicker(): Promise<boolean> {
  const bridge = getNativeBridge()
  if (!bridge?.showKeyboardPicker) return false
  try {
    await bridge.showKeyboardPicker()
    return true
  } catch {
    return false
  }
}

export async function getNativeKeyboardStatus(): Promise<{
  platform: 'ios' | 'android' | 'web'
  keyboardEnabled: boolean
  keyboardSelected: boolean
}> {
  const platform = getCapacitorPlatform()
  const bridge = getNativeBridge()
  if (!bridge?.getPlatformInfo) {
    return { platform, keyboardEnabled: false, keyboardSelected: false }
  }
  try {
    const info = await bridge.getPlatformInfo()
    return {
      platform,
      keyboardEnabled: Boolean(info.keyboardEnabled),
      keyboardSelected: Boolean(info.keyboardSelected),
    }
  } catch {
    return { platform, keyboardEnabled: false, keyboardSelected: false }
  }
}
