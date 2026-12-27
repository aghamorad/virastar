// Bridge between the Virastar web/Capacitor app and the native mobile keyboard
// extensions (Android InputMethodService & iOS Keyboard Extension).
// Keeps AI settings, active style, and theme automatically synced to SharedPreferences
// (Android) or App Group UserDefaults (iOS), and exposes 1-tap keyboard setup actions.

import type { EngineSettings } from '@/domain/engine'
import { HOSTED_ENDPOINT, workerURL } from '@/domain/engines/endpoints'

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

// Send only the active writer's credentials to the keyboard. Empty values
// remove keys copied for a previous choice. The keyboard cannot run web ONNX.
function keyboardRoute(s: EngineSettings): Record<string, string> {
  const clean = { endpoint: '', backend: 'rules', model: '', cloudflareAccountId: '',
    cloudflareApiToken: '', geminiApiKey: '', groqApiKey: '' }
  if (s.engine !== 'online' || s.localModel) return clean
  if (s.backend === 'custom-worker') {
    try {
      const endpoint = workerURL(s.endpoint, s.backend)
      return endpoint.startsWith('https://') ? { ...clean, backend: s.backend, endpoint, model: s.model } : clean
    } catch { return clean }
  }
  if (s.backend === 'workersai' || s.backend === 'gemini')
    return { ...clean, backend: s.backend, endpoint: HOSTED_ENDPOINT, model: s.backend === 'gemini' ? s.model : s.cloudflareModel || s.model }
  if (s.backend === 'byo-cloudflare' && s.cloudflareAccountId?.trim() && s.cloudflareApiToken?.trim())
    return { ...clean, backend: s.backend, model: s.cloudflareModel || s.model,
      cloudflareAccountId: s.cloudflareAccountId.trim(), cloudflareApiToken: s.cloudflareApiToken.trim() }
  if (s.backend === 'direct-gemini' && s.geminiApiKey?.trim())
    return { ...clean, backend: s.backend, model: s.model, geminiApiKey: s.geminiApiKey.trim() }
  if (s.backend === 'direct-groq' && s.groqApiKey?.trim())
    return { ...clean, backend: s.backend, model: s.model, groqApiKey: s.groqApiKey.trim() }
  return clean
}

export function syncSettingsToNativeKeyboard(settings: EngineSettings, activeMode?: string): void {
  const bridge = getNativeBridge()
  if (!bridge?.syncSettings) return
  void bridge
    .syncSettings({
      ...keyboardRoute(settings),
      ...(activeMode ? { activeMode } : {}),
      dictationEngine: settings.dictationEngine ?? 'device',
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
