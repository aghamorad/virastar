// Route choices are privacy boundaries. Never reinterpret an incomplete local,
// personal or direct route as consent to send a manuscript to a shared server.
export const HOSTED_ENDPOINT = 'https://virastar-edit.kharkhan.workers.dev'

function address(raw: string): URL {
  const url = new URL(raw)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('آدرس سرور معتبر نیست.')
  }
  return url
}

function privateHost(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true
  if (host === '[::1]' || /^\[(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/i.test(host)) return true
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host)
  if (!m) return false
  const [, a, b] = m.map(Number)
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254)
}

export function localCompletionsURL(raw: string): string {
  const url = address(raw.trim())
  if (!privateHost(url.hostname)) throw new Error('برای مدل محلی از localhost یا آدرس خصوصی شبکه استفاده کنید.')
  const base = url.pathname.replace(/\/+$/, '') || '/v1'
  url.pathname = base.endsWith('/chat/completions') ? base : base + '/chat/completions'
  return url.href
}

export function workerURL(raw: string, backend: string): string {
  const url = address(raw)
  const target = url.href.replace(/\/+$/, '')
  if (backend === 'custom-worker') {
    if (target === HOSTED_ENDPOINT || (url.protocol !== 'https:' && !privateHost(url.hostname))) {
      throw new Error('آدرس Worker اختصاصی خود را وارد کنید.')
    }
  } else if (target !== HOSTED_ENDPOINT) {
    throw new Error('آدرس سرور با مسیر انتخاب‌شده مطابقت ندارد.')
  }
  return target
}
