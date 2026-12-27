/** Update metadata is a discovery hint, never a download instruction. Browser
 * deployments, sideloaded mobile apps and the extension have separate lifecycles. */
import pkg from '../package.json' with { type: 'json' }

export const APP_VERSION: string = pkg.version
export const REPO = 'aghamorad/virastar'
export const RELEASES = `https://github.com/${REPO}/releases`
export const DOWNLOAD = `${RELEASES}/latest`
const stable = /^(?:v)?(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/
const normalized = (s: unknown) => typeof s === 'string' && stable.test(s) ? s.replace(/^v/, '') : ''
export interface ReleaseUpdateInfo {
  version: string
  releaseUrl: string
  apkUrl: string
  assetName: string
  checksumsUrl: string
}
export interface InstallUpdateResult { ok: boolean; message: string; needsPermission?: boolean }
export function faVersion(v: string): string { return v.replace(/\d/g, d=>'۰۱۲۳۴۵۶۷۸۹'[+d]) }
export function parts(v: string): number[] { const s=normalized(v); return s ? s.split('.').map(Number) : [] }
export function isNewer(candidate: string, mine: string): boolean {
  const a=parts(candidate),b=parts(mine)
  if (!a.length || !b.length) return false
  for (let i=0;i<3;i++) if (a[i]!==b[i]) return a[i]>b[i]
  return false
}
type MobilePlugin = { downloadAndInstall(opts: {apkUrl:string; assetName:string; checksumsUrl:string}): Promise<InstallUpdateResult> }
function capacitor() {
  return typeof window === 'undefined' ? undefined : (window as unknown as {
    Capacitor?:{isNativePlatform?(): boolean; getPlatform?(): string; Plugins?:{VirastarUpdater?: MobilePlugin}}
  }).Capacitor
}
export function detectRuntimePlatform(): 'android'|'ios'|'web' {
  const c=capacitor(), p=c?.isNativePlatform?.() && c.getPlatform?.()
  return p==='ios'||p==='android'?p:'web'
}
const tagUrl = (v:string) => `${RELEASES}/tag/v${v}`
const assetUrl = (v:string,n:string) => `${RELEASES}/download/v${v}/${n}`
const basePath = () => (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/,'')
const request = (url:string,opts:RequestInit={})=>fetch(url,{
  cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal:AbortSignal.timeout(9000), ...opts,
})
function info(v:string,android=false):ReleaseUpdateInfo {
  return {version:v,releaseUrl:tagUrl(v),assetName:'virastar.apk',
    apkUrl:android?assetUrl(v,'virastar.apk'):'',checksumsUrl:android?assetUrl(v,'SHA256SUMS.txt'):''}
}
function validAndroid(i:ReleaseUpdateInfo) {
  return i.assetName==='virastar.apk' && i.apkUrl===assetUrl(i.version,'virastar.apk') && i.checksumsUrl===assetUrl(i.version,'SHA256SUMS.txt')
}
// The web app can reload only its own deployment, not a GitHub release that
// may have been published while Pages is still building.
async function webManifest() {
  const r=await request(`${basePath()}/version.json`)
  if (!r.ok) return null
  const d=await r.json(), v=normalized(d?.version)
  return v && (!d.tag || d.tag==='v'+v) && d.releaseUrl===tagUrl(v) ? info(v) : null
}
export async function latestReleaseInfoViaRedirect():Promise<ReleaseUpdateInfo|null> {
  try {
    const r=await request(DOWNLOAD,{method:'HEAD',redirect:'follow'})
    if (!r.ok) return null
    const v=normalized(r.url.split('/').pop())
    if (!v || r.url!==tagUrl(v)) return null
    if (detectRuntimePlatform()==='android') {
      // Only a listed artifact and its checksum are sufficient for Android.
      // An HTML redirect alone provides neither. Retry API discovery later.
      return null
    }
    return info(v)
  } catch { return null }
}
export async function latestReleaseInfo(): Promise<ReleaseUpdateInfo|null> {
  try {
    const p=detectRuntimePlatform()
    if (p==='web') return typeof window==='undefined' ? null : await webManifest()
    const r=await request(`https://api.github.com/repos/${REPO}/releases/latest`,{headers:{Accept:'application/vnd.github+json'}})
    if (!r.ok) return p==='ios' ? await latestReleaseInfoViaRedirect() : null
    const d=await r.json(),v=normalized(d?.tag_name)
    if (!v || d.tag_name!=='v'+v || d.draft || d.prerelease || d.html_url!==tagUrl(v)) return null
    if (p==='android') {
      if (!Array.isArray(d.assets) || !['virastar.apk','SHA256SUMS.txt'].every(name=>{
        const matches=d.assets.filter((a:{name?:unknown}|null)=>a?.name===name)
        return matches.length===1 && matches[0].browser_download_url===assetUrl(v,name)
      })) return null
    }
    return info(v,p==='android')
  } catch {return null}
}
export async function latest(): Promise<string> { return (await latestReleaseInfo())?.version ?? '' }
export async function newerThanMine(mine=APP_VERSION) { const v=await latest(); return isNewer(v,mine)?v:'' }
let inflight: Promise<ReleaseUpdateInfo|null>|undefined
export function pendingUpdateInfo():Promise<ReleaseUpdateInfo|null> {
  // Coalesce concurrent checks, but don't cache network failure until next launch.
  return inflight ??= latestReleaseInfo().then(i=>i&&isNewer(i.version,APP_VERSION)?i:null).finally(()=>{inflight=undefined})
}
export async function pendingUpdate() {return (await pendingUpdateInfo())?.version ?? ''}
const failed=(message:string):InstallUpdateResult=>({ok:false,message})
export async function installInAppUpdate(i:ReleaseUpdateInfo):Promise<InstallUpdateResult> {
  try {
    if (!i || !isNewer(i.version,APP_VERSION) || i.releaseUrl!==tagUrl(i.version)) return failed('اطلاعات نسخه معتبر نیست.')
    const p=detectRuntimePlatform()
    if (p==='android') {
      const plugin=capacitor()?.Plugins?.VirastarUpdater
      if (!plugin || !validAndroid(i)) return failed('فایل نصب و فهرست رسمی بررسی آن لازم است.')
      const result=await plugin.downloadAndInstall({apkUrl:i.apkUrl,assetName:i.assetName,checksumsUrl:i.checksumsUrl})
      return {ok:result.ok===true,needsPermission:result.needsPermission===true,
        message:result.message || (result.ok?'برای تکمیل نصب، پنجرهٔ اندروید را بررسی کنید.':'نصب انجام نشد.')}
    }
    if (p==='ios') {
      const source=`https://raw.githubusercontent.com/${REPO}/v${i.version}/sidestore.json`
      const r=await request(source)
      if (!r.ok) return failed('فهرست تأییدشدهٔ SideStore برای این نسخه پیدا نشد.')
      const d=await r.json(),app=d?.apps?.[0]
      if (d?.identifier!=='com.aghamorad.virastar.source' || d.apps.length!==1 ||
          app?.bundleIdentifier!=='com.aghamorad.virastar' || app.version!==i.version ||
          app.downloadURL!==assetUrl(i.version,'virastar.ipa') ||
          app.versions?.[0]?.version!==i.version || app.versions[0].downloadURL!==app.downloadURL)
        return failed('نسخهٔ فهرست SideStore با نسخهٔ انتخاب‌شده یکی نیست.')
      window.location.href='sidestore://source?url='+encodeURIComponent(source)
      return {ok:true,message:'درخواست باز کردن SideStore فرستاده شد؛ نصب را آنجا بررسی کنید.'}
    }
    if ((await webManifest())?.version!==i.version) return failed('این نسخه هنوز روی وب‌سایت آماده نیست؛ دوباره امتحان کنید.')
    if ('serviceWorker' in navigator) {
      const scope=new URL(basePath()+'/',window.location.origin).href
      const registration=await navigator.serviceWorker.getRegistration(scope)
      // GitHub Pages origins may host unrelated projects. Do not refresh a
      // covering parent registration or enumerate/delete origin-wide CacheStorage.
      if (registration?.scope===scope) await registration.update()
    }
    window.location.reload()
    return {ok:true,message:'درخواست تازه‌سازی ویراستار فرستاده شد.'}
  } catch {return failed('به‌روزرسانی انجام نشد. اتصال را بررسی و دوباره امتحان کنید.')}
}
