/**
 * In-app self-update engine for ویراستار (75-Year-Old Rule).
 *
 * Quietly checks GitHub Releases after paint. When a newer release exists:
 *  - Android app (Capacitor): downloads `virastar.apk` in-app via native
 *    `VirastarUpdater` plugin, verifies SHA-256 when published, and launches
 *    Android's native package installer directly (zero GitHub browser detour).
 *  - Web / PWA: refreshes the Service Worker and reloads cleanly in-app.
 *  - iOS sideloaded IPA: opens the 1-tap SideStore source URL (`sidestore.json`),
 *    since iOS strictly forbids apps from replacing their own binary.
 */

import pkg from '../package.json'

export const APP_VERSION: string = pkg.version

export const REPO = 'aghamorad/virastar'
export const RELEASES = `https://github.com/${REPO}/releases`
export const DOWNLOAD = `${RELEASES}/latest`
export const SIDESTORE_SOURCE_URL =
  `https://raw.githubusercontent.com/${REPO}/main/sidestore.json`
export const SIDESTORE_INSTALL_URL =
  `sidestore://source?url=${encodeURIComponent(SIDESTORE_SOURCE_URL)}`

const TIMEOUT = 9000
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

export interface ReleaseUpdateInfo {
  version: string
  releaseUrl: string
  apkUrl: string
  assetName: string
  checksumsUrl: string
}

export interface InstallUpdateResult {
  ok: boolean
  message: string
  needsPermission?: boolean
}

export function faVersion(version: string): string {
  return version.replace(/\d/g, (digit) => FA_DIGITS[Number(digit)])
}

export function parts(version: string): number[] {
  return String(version)
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((piece) => {
      const digits = piece.replace(/\D/g, '')
      return digits ? Number(digits) : 0
    })
}

export function isNewer(candidate: string, mine: string): boolean {
  const a = parts(candidate)
  const b = parts(mine)
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return false
}

export function detectRuntimePlatform(): 'android' | 'ios' | 'web' {
  if (typeof window === 'undefined') return 'web'
  const cap = (window as unknown as {
    Capacitor?: { getPlatform?: () => string; isNativePlatform?: () => boolean }
  }).Capacitor
  if (cap?.isNativePlatform?.()) {
    const p = cap.getPlatform?.()
    if (p === 'android') return 'android'
    if (p === 'ios') return 'ios'
  }
  return 'web'
}

export async function latestReleaseInfoViaRedirect(): Promise<ReleaseUpdateInfo | null> {
  try {
    const res = await fetch(`https://github.com/${REPO}/releases/latest`, {
      method: 'HEAD',
      redirect: 'follow',
      cache: 'no-store',
    })
    const finalUrl = res.url || ''
    const idx = finalUrl.indexOf('/releases/tag/')
    if (idx < 0) return null
    const rawTag = finalUrl.slice(idx + '/releases/tag/'.length).split('?')[0].replace(/\/+$/, '')
    const version = rawTag.replace(/^v/i, '')
    if (!version) return null
    const sumsUrl = `https://github.com/${REPO}/releases/download/${rawTag}/SHA256SUMS.txt`
    const sumsResp = await fetch(sumsUrl, { cache: 'no-store' })
    if (!sumsResp.ok) return null
    const sumsText = await sumsResp.text()
    let apkUrl = ''
    let assetName = 'virastar.apk'
    for (const line of sumsText.split('\n')) {
      const parts = line.trim().split(/\s+/)
      if (parts.length < 2) continue
      const name = parts[parts.length - 1].replace(/^\*/, '')
      if (name.toLowerCase().endsWith('.apk')) {
        assetName = name
        apkUrl = `https://github.com/${REPO}/releases/download/${rawTag}/${name}`
        break
      }
    }
    return {
      version,
      releaseUrl: finalUrl,
      apkUrl,
      assetName,
      checksumsUrl: sumsUrl,
    }
  } catch {
    return null
  }
}

export async function latestReleaseInfo(): Promise<ReleaseUpdateInfo | null> {
  // Same-origin version.json avoids browser CORS and GitHub's 60 req/hr API limit.
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      // GitHub Pages serves the app under a base path (/virastar); local dev uses ''.
      const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '')
      const localResp = await fetch(`${basePath}/version.json`, { cache: 'no-store' })
      if (localResp.ok) {
        const localData = await localResp.json()
        const localVer = String(localData?.version ?? localData?.tag ?? '').trim().replace(/^v/i, '')
        if (localVer) {
          return {
            version: localVer,
            releaseUrl: String(localData?.releaseUrl ?? DOWNLOAD),
            apkUrl: String(localData?.apkUrl ?? ''),
            assetName: String(localData?.assetName ?? 'virastar.apk'),
            checksumsUrl: String(localData?.checksumsUrl ?? ''),
          }
        }
      }
    } catch {
      /* fall through to GitHub */
    }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  try {
    const response = await fetch(
      `https://api.github.com/repos/${REPO}/releases/latest`,
      {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal,
        cache: 'no-store',
      },
    )
    if (!response.ok) {
      return await latestReleaseInfoViaRedirect()
    }
    const payload = await response.json()
    const version = String(payload?.tag_name ?? '')
      .trim()
      .replace(/^v/i, '')
    if (!version) return null

    const assets: Array<{ name?: string; browser_download_url?: string }> =
      Array.isArray(payload?.assets) ? payload.assets : []
    let apkUrl = ''
    let assetName = 'virastar.apk'
    let checksumsUrl = ''
    for (const a of assets) {
      const name = String(a?.name ?? '')
      const dl = String(a?.browser_download_url ?? '')
      if (!name || !dl) continue
      const low = name.toLowerCase()
      if (low === 'sha256sums.txt' || low === 'checksums.txt') {
        checksumsUrl = dl
      } else if (low.endsWith('.apk')) {
        apkUrl = dl
        assetName = name
      }
    }

    return {
      version,
      releaseUrl: String(payload?.html_url ?? DOWNLOAD),
      apkUrl,
      assetName,
      checksumsUrl,
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function latest(): Promise<string> {
  const info = await latestReleaseInfo()
  return info?.version ?? ''
}

export async function newerThanMine(mine: string = APP_VERSION): Promise<string> {
  const found = await latest()
  return found && isNewer(found, mine) ? found : ''
}

let pendingInfoPromise: Promise<ReleaseUpdateInfo | null> | null = null

export function pendingUpdateInfo(): Promise<ReleaseUpdateInfo | null> {
  if (!pendingInfoPromise) {
    pendingInfoPromise = latestReleaseInfo().then((info) =>
      info && isNewer(info.version, APP_VERSION) ? info : null,
    )
  }
  return pendingInfoPromise
}

export function pendingUpdate(): Promise<string> {
  return pendingUpdateInfo().then((info) => info?.version ?? '')
}

export async function installInAppUpdate(
  info: ReleaseUpdateInfo,
): Promise<InstallUpdateResult> {
  const platform = detectRuntimePlatform()

  if (platform === 'android') {
    const cap = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          VirastarUpdater?: {
            downloadAndInstall: (opts: {
              apkUrl: string
              checksumsUrl?: string
              assetName?: string
            }) => Promise<{ ok?: boolean; needsPermission?: boolean; message?: string }>
          }
        }
      }
    }).Capacitor
    const plugin = cap?.Plugins?.VirastarUpdater
    if (plugin && info.apkUrl) {
      try {
        const res = await plugin.downloadAndInstall({
          apkUrl: info.apkUrl,
          checksumsUrl: info.checksumsUrl,
          assetName: info.assetName,
        })
        return {
          ok: Boolean(res?.ok),
          needsPermission: Boolean(res?.needsPermission),
          message:
            res?.message ||
            'پنجرهٔ نصب نسخهٔ جدید باز شد؛ برای تکمیل، «نصب» را بزنید.',
        }
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'دریافت نسخهٔ جدید انجام نشد. اتصال اینترنت را بررسی کنید.',
        }
      }
    }
  }

  if (platform === 'ios') {
    // iOS sandboxing forbids apps from replacing their own binary; SideStore
    // handles 1-tap refresh from sidestore.json without opening GitHub.
    window.location.href = SIDESTORE_INSTALL_URL
    return {
      ok: true,
      message:
        'در حال باز کردن SideStore برای به‌روزرسانی خودکار ویراستار… (اگر SideStore نصب نیست، از فایل IPA جدید استفاده کنید.)',
    }
  }

  // Web / PWA: update Service Worker + clear stale caches and reload in place.
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)))
    }
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)))
    }
  } catch {
    // Reload cleanly regardless
  }
  window.location.reload()
  return { ok: true, message: 'در حال تازه‌سازی به نسخهٔ جدید ویراستار…' }
}
