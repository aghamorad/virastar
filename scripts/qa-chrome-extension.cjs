// Offline unpacked-extension smoke check. Always uses a disposable profile.
const {spawn}=require('node:child_process'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
(async()=>{
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'virastar-chromefixture-'))
 const exe=process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
 const extension=await fs.realpath(path.join(__dirname,'../extensions/chrome'))
 const ch=spawn(exe,['--headless=new','--disable-gpu','--disable-sync','--disable-component-update','--disable-default-apps','--disable-background-networking','--disable-breakpad','--disable-client-side-phishing-detection','--metrics-recording-only','--no-default-browser-check','--no-first-run','--disable-domain-reliability','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>','--remote-debugging-pipe','--enable-unsafe-extension-debugging','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']});
 ch.stderr.resume(); const pending=new Map();let seq=0,buf='', requests=0, testReply='success', held=null;
 function send(method,params={},sessionId){const id=++seq; const result=new Promise((res,rej)=>{pending.set(id,[res,rej])});ch.stdio[3].write(JSON.stringify({id,method,params,...(sessionId&&{sessionId})})+'\0');return result}
 ch.stdio[4].on('data',d=>{buf+=d.toString();let i;while((i=buf.indexOf('\0'))>=0){const v=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);if(v.method==='Fetch.requestPaused'){
    const q=v.params, wanted=q.request.url==='https://virastar-edit.kharkhan.workers.dev/edit' && q.request.method==='POST';
    if(wanted)requests++;
    if(wanted&&testReply==='hold'){held={requestId:q.requestId,sessionId:v.sessionId};continue;}
    const response=wanted && testReply==='success' ? JSON.stringify({choices:[{message:{content:'نمونهٔ پاسخ'}}]}) : '{}';
    void send('Fetch.fulfillRequest',{requestId:q.requestId,responseCode:(wanted&&testReply==='success')?200:503,
      responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(response).toString('base64')},v.sessionId);
  }
  if(v.id&&pending.has(v.id)){const [ok,bad]=pending.get(v.id);pending.delete(v.id);if(v.error)bad(new Error(v.error.message));else ok(v.result)}}});
 const max=setTimeout(()=>{ch.kill();process.exitCode=2},12000)
 try{
 const version=await send('Browser.getVersion');console.log('ENGINE',version.product)
 const entry=await send('Extensions.loadUnpacked',{path:extension});console.log('UNPACKED',Boolean(entry.id))
 const page=await send('Target.createTarget',{url:'chrome-extension://'+entry.id+'/popup.html'})
 const session=(await send('Target.attachToTarget',{targetId:page.targetId,flatten:true})).sessionId;
 const ev=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},session)).result.value
 let ready=false;for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,90));if(await ev('document.querySelectorAll("option").length===13')){ready=true;break}}
 if(!ready)throw Error('popup not ready');
 await send('Fetch.enable',{patterns:[{urlPattern:'https://*',requestStage:'Request'},{urlPattern:'http://*',requestStage:'Request'}]},session);
 const checks=await ev(`(()=>{const $=s=>document.querySelector(s);$('#input').value='  كاري، 東京  ';$('#local').click(); const text=$('#out').textContent;const status=$('#status').textContent;return {version:chrome.runtime.getManifest().version,modes:$('select').options.length,offline:text==='  کاری، 東京  ',copyButton:!$('#copy').disabled,offlineNotice:status.includes('فرستاده نشد'),externalResources:performance.getEntriesByType('resource').filter(e=>e.name.startsWith('http')).length}})()`)
 console.log('RESULT',JSON.stringify(checks));if(!checks.offline||!checks.copyButton||checks.externalResources!==0||requests!==0)throw Error('popup check failed');
 // Mock every http(s) request before it leaves this target. The fresh browser
 // also has an unreachable proxy and no name resolution as a second barrier.
 const run=async()=>await ev(`(async()=>{const $=s=>document.querySelector(s);$('#go').click();for(let i=0;i<80&&$('#go').disabled;i++)await new Promise(r=>setTimeout(r,25));return {out:$('#out').textContent,copyEnabled:!$('#copy').disabled,disabled:$('#go').disabled,status:$('#status').textContent}})()`);
 const ok=await run(); if(requests!==1||ok.disabled||!ok.copyEnabled||ok.out!=='نمونهٔ پاسخ')throw Error('explicit mocked cloud rewrite failed');
 testReply='failure'; const fail=await run(); if(requests!==2||fail.disabled||fail.copyEnabled||fail.out!==''||!fail.status.includes('انجام نشد'))throw Error('failed cloud state wrong');
 console.log('PASS explicit mocked cloud rewrite + unavailable provider recovery; no clipboard writes');
 testReply='hold';
 await ev("document.querySelector('#go').click()");
 for(let i=0;i<80&&!held;i++)await new Promise(r=>setTimeout(r,25));
 if(!held||requests!==3)throw Error('held synthetic route not observed');
 const restarted=await ev(`(()=>{const $=s=>document.querySelector(s);$('#input').value='edited fixture';$('#input').dispatchEvent(new Event('input',{bubbles:true}));return !$('#go').disabled&&$('#copy').disabled&&$('#out').textContent===''})()`)
 if(!restarted)throw Error('edit did not release obsolete request');
 testReply='success';
 const resumed=await run();if(requests!==4||resumed.disabled||!resumed.copyEnabled||resumed.out!=='نمونهٔ پاسخ')throw Error('fresh request blocked by stale request');
 // The old intercepted request may already have been canceled. If Chrome
 // retains its handle, deliver an intentionally stale reply anyway.
 await send('Fetch.fulfillRequest',{requestId:held.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify({choices:[{message:{content:'stale fixture'}}]})).toString('base64')},held.sessionId).catch(()=>{});
 await new Promise(r=>setTimeout(r,100));
 if(await ev("document.querySelector('#out').textContent")!=='نمونهٔ پاسخ')throw Error('stale result replaced fresh one');
 console.log('PASS pending rewrite canceled on edit, fresh explicit rewrite independent of stale response');
 }catch(e){console.error('BLOCKED',e.message);process.exitCode=1}
 finally{clearTimeout(max);ch.kill('SIGTERM');await new Promise(r=>ch.once('exit',r));await fs.rm(profile,{recursive:true,force:true}).catch(()=>{})}
})()
