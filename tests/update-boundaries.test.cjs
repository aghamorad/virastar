const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),ts=require('typescript')
const mod=require('node:module')
const url=require('node:url')
const filename=require.resolve('../domain/updates.ts')
const unit=new mod.Module(filename,module)
unit.filename=filename; unit.paths=module.paths
// Run the actual TS module with its project-owned compiler, not a reimplementation.
unit._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename)
const u=unit.exports
const V='9.1.1',base='https://github.com/aghamorad/virastar/releases',rel=base+'/tag/v'+V
const asset=base+'/download/v'+V+'/', resp=(obj)=>new Response(JSON.stringify(obj))
const valid={version:V,releaseUrl:rel,apkUrl:asset+'virastar.apk',assetName:'virastar.apk',checksumsUrl:asset+'SHA256SUMS.txt'}
const rawFetch=global.fetch,nav=Object.getOwnPropertyDescriptor(global,'navigator')
function setup(platform){
 global.window={location:{origin:'https://example.invalid',href:'https://example.invalid/virastar/',reload(){}},Capacitor:{isNativePlatform:()=>platform!=='web',getPlatform:()=>platform,Plugins:{}}}
}
test.beforeEach(()=>{process.env.NEXT_PUBLIC_BASE_PATH='/virastar';global.fetch=async()=>{throw Error('network denied')};setup('web')})
test.afterEach(()=>{global.fetch=rawFetch;delete global.window;delete process.env.NEXT_PUBLIC_BASE_PATH;Object.defineProperty(global,'navigator',nav)})
test('only strict stable version triples count; drafts/preview/build suffixes never prompt',()=>{
 for(const bad of ['9.0.0-beta.2','v9.0.0+build','junk9','009.0.0','9.0'])assert.equal(u.isNewer(bad,'1.2.3'),false,bad)
 assert.equal(u.isNewer('v9.0.0','1.2.3'),true)
})
test('web asks only its configured deployment subpath; rejects another release identity',async()=>{
 let seen=[];global.fetch=async(url)=>{seen.push(String(url));return resp({version:V,tag:'v'+V,releaseUrl:rel})}
 assert.equal((await u.latestReleaseInfo()).version,V);assert.deepEqual(seen,['/virastar/version.json'])
 global.fetch=async()=>resp({version:V,tag:'v'+V,releaseUrl:'https://example.invalid/release'})
 assert.equal(await u.latestReleaseInfo(),null)
})
test('native skips its bundled manifest, rejects unofficial or preview GitHub metadata',async()=>{
 setup('android');for(const fixture of [{tag_name:'v'+V,html_url:rel,draft:true},{tag_name:'v'+V,html_url:rel,prerelease:true},{tag_name:'v'+V,html_url:'https://example.invalid/x'}]){
 global.fetch=async(url)=>{assert.match(String(url),/^https:\/\/api\.github\.com\//);return resp(fixture)}
 assert.equal(await u.latestReleaseInfo(),null)
 }
})
test('Android missing either official asset yields no installable candidate',async()=>{
 setup('android')
 global.fetch=async()=>resp({tag_name:'v'+V,html_url:rel,assets:[{name:'other.apk',browser_download_url:asset+'other.apk'},{name:'SHA256SUMS.txt',browser_download_url:asset+'SHA256SUMS.txt'}]})
 assert.equal(await u.latestReleaseInfo(),null)
})
test('Android install validates exact artifact+checksum at point of use; no web fallback',async()=>{
 setup('android');let invoked=0,reloads=0
 window.location.reload=()=>{reloads++}
 window.Capacitor.Plugins.VirastarUpdater={downloadAndInstall:async()=>{invoked++;return{ok:true}}}
 for(const info of [{...valid,checksumsUrl:''},{...valid,assetName:'other.apk'},{...valid,apkUrl:asset+'other.apk'},{...valid,releaseUrl:'https://example.invalid'}])assert.equal((await u.installInAppUpdate(info)).ok,false)
 assert.equal(invoked,0);assert.equal((await u.installInAppUpdate(valid)).ok,true);assert.equal(invoked,1)
 delete window.Capacitor.Plugins.VirastarUpdater;assert.equal((await u.installInAppUpdate(valid)).ok,false);assert.equal(reloads,0)
})
test('web update never touches unrelated caches or service-worker registrations',async()=>{
 let foreign=0,deleted=0,reloaded=0;window.location.reload=()=>{reloaded++}
 Object.defineProperty(global,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>({scope:'https://example.invalid/',update:async()=>{foreign++}}),getRegistrations:async()=>[{scope:'https://example.invalid/',update:async()=>{foreign++}}]}}})
 window.caches=global.caches={keys:async()=>['another-project'],delete:async()=>{deleted++}}
 global.fetch=async()=>resp({version:V,tag:'v'+V,releaseUrl:rel})
 assert.equal((await u.installInAppUpdate(valid)).ok,true);assert.equal(foreign,0);assert.equal(deleted,0);assert.equal(reloaded,1);delete global.caches
})
test('web does not reload into an older/unpublished web build',async()=>{
 global.fetch=async()=>resp({version:'1.0.0',tag:'v1.0.0',releaseUrl:base+'/tag/v1.0.0'})
 let reloads=0; window.location.reload=()=>{reloads++};assert.equal((await u.installInAppUpdate(valid)).ok,false);assert.equal(reloads,0)
})
test('iOS only hands off an official feed naming the reviewed release and exact IPA',async()=>{
 setup('ios');const start=window.location.href,source='https://raw.githubusercontent.com/aghamorad/virastar/v'+V+'/sidestore.json'
 const app={bundleIdentifier:'com.aghamorad.virastar',version:V,downloadURL:asset+'virastar.ipa',versions:[{version:V,downloadURL:asset+'virastar.ipa'}]}
 global.fetch=async()=>resp({identifier:'com.aghamorad.virastar.source',apps:[{...app,version:'1.0.0'}]})
 assert.equal((await u.installInAppUpdate(valid)).ok,false);assert.equal(window.location.href,start)
 global.fetch=async url=>{assert.equal(url,source);return resp({identifier:'com.aghamorad.virastar.source',apps:[app]})}
 assert.equal((await u.installInAppUpdate(valid)).ok,true);assert.equal(window.location.href,'sidestore://source?url='+encodeURIComponent(source))
})
