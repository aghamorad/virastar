import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../worker/src/index.ts'
const none = () => { throw Error('network denied in fixture') }
const nativeFetch = globalThis.fetch
const goodOrigin = 'https://virastar.ir'
const mixed = 'تهران، 東京 و Москва'
const env = () => ({
  AI: {run: async () => ({response: mixed})},
  REQUEST_LIMIT: { limit: async () => ({success:true}) }
})
const message = (extra = {}) => ({messages:[{role:'user',content:'نمونه'}],...extra})
const req = (path, body=message(), headers={}) => new Request('https://worker.invalid'+path, {
  method:'POST', headers:{ 'Content-Type':'application/json',...headers },body:JSON.stringify(body)
})
test.beforeEach(() => { globalThis.fetch = none }); test.afterEach(() => {globalThis.fetch = nativeFetch})
test('authorized public shape: native and explicit browser origins, correct CORS',async () => {
 const r=await worker.fetch(req('/edit',message(),{Origin:goodOrigin}),env())
 assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),goodOrigin)
 assert.equal(r.headers.get('cache-control'),'no-store')
})
test('unknown paths, missing limiter and exhausted quota never start inference',async () => {
 let calls=0; const e=env(); e.AI.run=async()=>{calls++;return {response:'ok'}}
 assert.equal((await worker.fetch(req('/not-an-api'),e)).status,404)
 assert.equal((await worker.fetch(req('/edit'),{AI:e.AI})).status,503)
 e.REQUEST_LIMIT.limit=async()=>({success:false});assert.equal((await worker.fetch(req('/edit'),e)).status,429)
 assert.equal(calls,0)
})
test('unlisted browser preflights are refused without wildcard headers',async () => {
 const r=await worker.fetch(new Request('https://worker.invalid/edit',{method:'OPTIONS',headers:{Origin:'https://ordinary.invalid'}}),env())
 assert.equal(r.status,403);assert.equal(r.headers.has('access-control-allow-origin'),false)
})
test('input envelope: all message roles counted, JSON shape and credential pair checked',async()=>{
 const e=env(); const count=async(r)=> (await worker.fetch(r,e)).status
 assert.equal(await count(req('/edit',message({messages:[{role:'system',content:'a'.repeat(22000)},{role:'user',content:'ok'}]}))),413)
 assert.equal(await count(req('/edit',{messages:[{role:'user',content:{note:'ordinary'}}]})),400)
 assert.equal(await count(req('/edit',message(),{'X-CF-Account-Id':'1'.repeat(32)})),400)
 assert.equal(await count(req('/edit',null)),400)
})
test('a chunked oversized request is capped before JSON or provider work',async()=>{
 let called=0; const e=env();e.AI.run=async()=>{called++;return {response:'OK'}}
 const r=req('/edit',message({extra:' '.repeat(130000)})); assert.equal((await worker.fetch(r,e)).status,413)
 assert.equal(called,0)
})
test('hosted editing preserves names in original scripts without rewriting them a second time',async()=>{
 let calls=0; const e=env();e.AI.run=async()=>{calls++;return {response:mixed}}
 const r=await worker.fetch(req('/edit',message({messages:[{role:'user',content:mixed}]})),e)
 assert.equal((await r.json()).choices[0].message.content,mixed);assert.equal(calls,1)
})
test('user-selected provider failures never silently transfer text/audio or raw error details',async()=>{
 const e=env(); e.AI.run=async()=>{throw Error('private-fixture')};e.GEMINI_API_KEY='fixture'
 let transfers=0;globalThis.fetch=async()=>{transfers++;return new Response('private-fixture',{status:503})}
 for(const [path,body] of [['/edit',message({backend:'workersai'})],['/transcribe',{audioBase64:'YWJj',provider:'whisper'}]]){
  const r=await worker.fetch(req(path,body),e);assert.equal(r.status,502);assert.ok(!(await r.text()).includes('private-fixture'))
 }
 assert.equal(transfers,0)
})
test('BYO audio failure does not consume hosted credentials',async()=>{
 const e=env();let hosted=0;e.AI.run=async()=>{hosted++;return{text:'unexpected'}}
 globalThis.fetch=async()=>new Response('private-fixture',{status:403})
 const r=await worker.fetch(req('/transcribe',{audioBase64:'YWJj'}, {'X-CF-Account-Id':'1'.repeat(32),'X-CF-Api-Token':'fixture'}),e)
 assert.equal(r.status,502); assert.equal(hosted,0); assert.ok(!(await r.text()).includes('private-fixture'))
})
test('non-complete Gemini SSE does not report a finished edit',async()=>{
 const e=env(); e.GEMINI_API_KEY='fixture'
 globalThis.fetch=async()=>new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text:'part'}]}}]})+'\n\n')
 const r=await worker.fetch(req('/edit',message({backend:'gemini',stream:true})),e)
 const body=await r.text();assert.ok(body.includes('"error"'));assert.ok(!body.includes('"done":true'))
})
test('complete Gemini with CRLF is preserved, terminal STOP only',async()=>{
 const e=env();e.GEMINI_API_KEY='fixture'
 globalThis.fetch=async(url,opts)=>{assert.ok(!String(url).includes('fixture'));assert.equal(opts.headers['x-goog-api-key'],'fixture')
 return new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text:'sample'}]},finishReason:'STOP'}]})+'\r\n\r\n')}
 const r=await worker.fetch(req('/edit',message({backend:'gemini',stream:true})),e)
 const body=await r.text();assert.ok(body.includes('"text":"sample"'));assert.ok(body.includes('"done":true'))
})
test('hosted Whisper and explicit Gemini audio succeed independently including silence',async()=>{
 const e=env();e.GEMINI_API_KEY='fixture';e.AI.run=async()=>({text:''})
 const voice=await worker.fetch(req('/transcribe',{audioBase64:'YWJj',provider:'whisper'}),e);assert.equal((await voice.json()).text,'')
 globalThis.fetch=async (url,opts)=>{assert.equal(opts.headers['x-goog-api-key'],'fixture');assert.ok(!String(url).includes('fixture'))
 return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'hidden'},{text:'نمونه'}]}}]})}
 const g=await worker.fetch(req('/transcribe',{audioBase64:'YWJj',provider:'gemini'}),e);assert.equal((await g.json()).text,'نمونه')
})
test('authorized BYO POST uses exact CF endpoint and does not follow redirects',async()=>{
 let destination='';globalThis.fetch=async (url,opts)=>{destination=String(url);assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer fixture')
 return Response.json({result:{response:'نمونه'}})}
 const r=await worker.fetch(req('/edit',message(),{'X-CF-Account-Id':'1'.repeat(32),'X-CF-Api-Token':'fixture'}),env())
 assert.equal(r.status,200);assert.equal(destination,'https://api.cloudflare.com/client/v4/accounts/'+'1'.repeat(32)+'/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast')
})
