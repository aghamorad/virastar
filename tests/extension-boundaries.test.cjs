const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path')
const dir=path.join(__dirname,'../extensions/chrome'),read=n=>fs.readFileSync(path.join(dir,n),'utf8')
function popup(remote,claim){
 const ids={};const field=id=>ids[id]??={value:'',textContent:'',disabled:false,appendChild(){},events:{},addEventListener(e,fn){this.events[e]=fn}}
 const writes=[],urls=[],pageEvents={},local=async()=>[{id:'tashih',label:'نمونه',instruction:'نمونه'}]
 const context={document:{getElementById:field,createElement:()=>({})},location:{hash:claim?'#sample-id':''},fetch:async(url,params)=>{urls.push(url);return url==='modes.json'?{ok:true,json:local}:remote(url,params)},
  navigator:{clipboard:{writeText:async t=>writes.push(t)}},chrome:{runtime:{getURL:n=>n,getManifest:()=>({version:'3.0.1'}),sendMessage:claim},storage:{local:{get:async()=>({}),set:async()=>{}},sync:{get:async()=>({}),set:async()=>{}}}},
  URLSearchParams,AbortSignal,AbortController,setTimeout,clearTimeout,addEventListener(e,fn){pageEvents[e]=fn}}
 vm.runInNewContext(read('popup.js'),context)
 return {field,writes,urls,pageEvents}
}
const init=()=>new Promise(r=>setImmediate(r))
test('extension asks only for permissions it uses; privileged results never injected into source pages',()=>{
 const m=JSON.parse(read('manifest.json'));assert.ok(!m.permissions.includes('scripting'));assert.ok(!m.permissions.includes('activeTab'))
 assert.deepEqual(m.host_permissions,['https://virastar-edit.kharkhan.workers.dev/*']); assert.ok(!read('background.js').includes('scripting.executeScript'))
})
test('opening popup or selecting text does not contact an external service or send selected text until explicit rewrite',async()=>{
 const p=popup(async()=>{throw Error('network denied')});await init(); assert.deepEqual(p.urls,['modes.json'])
 assert.ok(!read('background.js').includes('await fetch('))
})
test('failed rewrite never reports success or copies original text',async()=>{
 const p=popup(async()=>({ok:false,json:async()=>({error:'fixture'})}));await init();p.field('input').value='نمونه'
 await p.field('go').events.click();assert.deepEqual(p.writes,[]);assert.ok(!p.field('go').textContent.includes('کپی شد'))
})
test('successful rewrite stays in the extension and user decides whether to copy',async()=>{
 const p=popup(async()=>({ok:true,json:async()=>({choices:[{message:{content:'  نمونهٔ تازه  '}}]})}));await init()
 p.field('input').value='نمونه';await p.field('go').events.click()
 assert.equal(p.field('out').textContent,'  نمونهٔ تازه  ');assert.deepEqual(p.writes,[])
 await p.field('copy').events.click();assert.deepEqual(p.writes,['  نمونهٔ تازه  '])
})
test('selection handoff is one-time, in-memory and restricted to the new extension tab',async()=>{
 const events={},tabs=[],local='chrome-extension://'+'a'.repeat(32)+'/',id='ordinary-test-id'
 const listener=key=>({addListener:fn=>{events[key]=fn}})
 vm.runInNewContext(read('background.js'),{Date,Map,crypto:{randomUUID:()=>id},setTimeout(){},clearTimeout(){},
  chrome:{runtime:{getURL:n=>local+n,id:'a'.repeat(32),onInstalled:listener('install'),onMessage:listener('claim')},
  contextMenus:{onClicked:listener('click')},tabs:{create:async opts=>{tabs.push(opts);return{id:23}}}}})
 await events.click({menuItemId:'virastar-edit-selection',selectionText:'sample fixture'})
 assert.equal(tabs[0].url,local+'popup.html#'+id)
 const claim=(tabId)=>new Promise(resolve=>events.claim({claim:id},{id:'a'.repeat(32),url:tabs[0].url,tab:{id:tabId}},resolve))
 assert.equal((await claim(99)).text,''); assert.equal((await claim(23)).text,'sample fixture'); assert.equal((await claim(23)).text,'')
})
test('explicit offline option never sends text and leaves punctuation, names and verb boundaries untouched',async()=>{
 const p=popup(async()=>{throw Error('network denied')});await init()
 p.field('input').value='  مي که نوشيدم؛ 東京  ';await p.field('local').events.click()
 assert.equal(p.field('out').textContent,'  می که نوشیدم؛ 東京  ');assert.deepEqual(p.urls,['modes.json']);assert.deepEqual(p.writes,[])
})
test('offline normalization preserves nested literal quotes, inline/fenced code and URLs exactly',async()=>{
 const p=popup(async()=>{throw Error('network denied')});await init()
 const protectedText='« كی «كي» همچنان كمي »\n' +
   '`كی = "ي"`\n``كی ` كي ` كی``\n' +
   '```text\n كي « untouched »\n```\n' +
   '~~~text\n كي\n~~~~\n' +
   'https://نمونه.example/كي?q=كی#ي www.example.com/كي'
 p.field('input').value='  كاري\n'+protectedText+'\nكاري  ';await p.field('local').events.click()
 assert.equal(p.field('out').textContent,'  کاری\n'+protectedText+'\nکاری  ')
 assert.deepEqual(p.urls,['modes.json'])
 assert.deepEqual(p.writes,[])
})
test('unclosed quote or code is preserved rather than guessing which remaining text is prose',async()=>{
 const p=popup(async()=>{throw Error('network denied')});await init()
 for(const tail of ['« كي','`كي','~~~\nكي']){
  p.field('input').value='كاري\n'+tail;await p.field('local').events.click()
  assert.equal(p.field('out').textContent,'کاری\n'+tail)
 }
})

test('claimed, evicted and failed selections release their expiry wakeups immediately',async()=>{
 const events={},timers=new Map(),local='chrome-extension://'+'a'.repeat(32)+'/',tabs=[];let next=0,token=0,fail=false;
 const listener=key=>({addListener:fn=>{events[key]=fn}})
 vm.runInNewContext(read('background.js'),{Date,Map,crypto:{randomUUID:()=>String(++next)},
  setTimeout(fn){timers.set(++token,fn);return token},clearTimeout(id){timers.delete(id)},
  chrome:{runtime:{getURL:n=>local+n,id:'a'.repeat(32),onInstalled:listener('install'),onMessage:listener('claim')},
  contextMenus:{onClicked:listener('click')},tabs:{create:async opts=>{if(fail)throw Error('fake');tabs.push(opts);return{id:23}}}}})
 const select=()=>events.click({menuItemId:'virastar-edit-selection',selectionText:'sample fixture'})
 const claim=id=>new Promise(resolve=>events.claim({claim:String(id)},{id:'a'.repeat(32),url:local+'popup.html#'+id,tab:{id:23}},resolve))
 for(let i=1;i<=200;i++){await select();assert.equal((await claim(i)).text,'sample fixture')}
 assert.equal(timers.size,0,'claimed selections own no pending wakeups')
 for(let i=0;i<32;i++)await select()
 assert.equal(timers.size,16,'evicted selections own no pending wakeups')
 fail=true;await select()
 assert.equal(timers.size,15,'failed creation clears its own wakeup after evicting')
})
test('new editing revision cancels pending request; old response cannot unlock or replace current request',async()=>{
 const requests=[];
 const p=popup((url,params)=>new Promise(resolve=>requests.push({params,resolve})));await init()
 p.field('input').value='first synthetic';
 const first=p.field('go').events.click();await init()
 p.field('input').value='second synthetic';p.field('input').events.input();
 assert.equal(requests[0].params.signal.aborted,true)
 assert.equal(p.field('go').disabled,false)
 const second=p.field('go').events.click();await init()
 requests[0].resolve({ok:true,json:async()=>({choices:[{message:{content:'stale'}}]})});await first
 assert.equal(p.field('go').disabled,true)
 assert.equal(p.field('out').textContent,'')
 requests[1].resolve({ok:true,json:async()=>({choices:[{message:{content:'fresh'}}]})});await second
 assert.equal(p.field('out').textContent,'fresh')
 assert.equal(p.field('go').disabled,false)
})

test('delayed selection handoff cannot overwrite a newer input or mode revision',async()=>{
 let resolveClaim;const p=popup(async()=>{throw Error('network denied')},()=>new Promise(r=>resolveClaim=r));await init()
 p.field('input').value='new synthetic draft';p.field('input').events.input();
 resolveClaim({text:'old selected synthetic text'});await init()
 assert.equal(p.field('input').value,'new synthetic draft')
 assert.deepEqual(p.urls,['modes.json'])
})
test('leaving the reviewed extension page aborts its exact active request',async()=>{
 let request,finish;const p=popup((url,params)=>new Promise(resolve=>{request=params;finish=resolve}));await init()
 p.field('input').value='synthetic';const run=p.field('go').events.click();await init()
 p.pageEvents.pagehide();assert.equal(request.signal.aborted,true)
 finish({ok:true,json:async()=>({choices:[{message:{content:'stale'}}]})});await run
 assert.equal(p.field('out').textContent,'');assert.equal(p.field('copy').disabled,true)
})
