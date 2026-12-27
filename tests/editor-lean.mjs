// Optional actual-renderer stress. Uses the caller's disposable, network-filtered
// Chromium profile and synthetic text exclusively. Baseline mode records defects.
import {execFileSync} from 'node:child_process';
export async function editorLean({assert, send, ev, go, click, input, pending, deliver, until, sleep}) {
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    window.qaUse={history:0,stash:0,wordScans:0,scanMs:0};
    const get=Storage.prototype.getItem,match=String.prototype.match;
    Storage.prototype.getItem=function(key){
      if(key==='virastar-history')qaUse.history++;
      if(key==='virastar-clipboard-stash-v1')qaUse.stash++;
      return get.call(this,key)
    };
    String.prototype.match=function(re){
      if(this.length>20000 && this.startsWith("QA_EDITOR:") && re instanceof RegExp && re.global){
        const t=performance.now(),v=match.call(this,re);qaUse.wordScans++;qaUse.scanMs+=performance.now()-t;return v
      }
      return match.call(this,re)
    };
    Object.defineProperty(navigator,'clipboard',{value:{readText(){throw Error('unexpected clipboard')},writeText(){throw Error('unexpected clipboard')}}});
  `
  });
  await go('/edit/');
  await ev(`(()=>{
    const body="سلام نمونه English می‌شود ".repeat(600);
    const rows=Array.from({length:34},(_,i)=>({id:'s'+i,title:'fixture '+i,input:body,output:body,modeId:'tashih',engine:'offline',at:10+i}));
    localStorage.setItem('virastar-history',JSON.stringify(rows));
    localStorage.setItem('virastar-settings-v3',JSON.stringify({engine:'online',backend:'custom-worker',endpoint:location.origin+'/qa-provider',dictationEngine:'device'}));
  })()`);
  const reports = [];
  const mem = async () => {
    const r =
        (await send('SystemInfo.getProcessInfo', {}, null)).processInfo.filter(x => x.type === 'renderer');
    return {
      cpu: r.reduce((s, x) => s + x.cpuTime, 0),
      rssKiB: r.reduce(
          (s, x) => s +
              Number(execFileSync('/bin/ps', ['-o', 'rss=', '-p', String(x.id)], {encoding: 'utf8'}).trim()),
          0)
    };
  };
  for (let turn = 0; turn < 3; turn++) {
    await go('/edit/');
    const start = await ev('({...qaUse})');
    await ev(
        `(()=>{const t=document.querySelector('#virastar-input');const s='QA_EDITOR:'+'سلام می‌شود test '.repeat(18000)+'end';
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,s);t.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await until(
        async () =>
            await ev('document.body.innerText.includes((36000).toLocaleString(\'fa-IR\')+\' واژه\')'));
    const before = await mem();
    const result = await ev(`(async()=>{
      const count=qaUse.wordScans,scan=qaUse.scanMs,t=performance.now(),btn=document.querySelector('button[title^="تنظیم طول"]');
      const history=qaUse.history, stash=qaUse.stash;
      let changes=0; for(let i=0;i<32;i++){const old=btn.ariaExpanded;btn.click();await Promise.resolve(); if(btn.ariaExpanded!==old)changes++}
      const ms=performance.now()-t;
      for(let i=0;i<16;i++){window.dispatchEvent(new StorageEvent('storage',{key:'virastar-history'})); await Promise.resolve()}
      return {changes,ms,scans:qaUse.wordScans-count,scanMs:qaUse.scanMs-scan,historyEventReads:qaUse.history-history,stashEventReads:qaUse.stash-stash}
    })()`);
    const after = await mem();
    assert.equal(result.changes, 32);
    const t = Date.now();
    await sleep(5100);
    const idle = await mem(), idleSampleMs = Date.now() - t;
    await input('ویرایش QA جدید');
    await click('ویرایش');
    await until(async () => pending.length === 1);
    await input('دومین QA متن');
    await deliver('متن کهنه');
    assert.equal(await ev('document.querySelector(\'#virastar-input\').value'), 'دومین QA متن');
    assert.equal(await ev('document.body.innerText.includes(\'متن کهنه\')'), false);
    await click('ویرایش');
    await until(async () => pending.length === 1);
    await deliver('دومین QA متن');
    // A different tab changed a saved row after this editor mounted. Append to
    // current storage, never a stale in-memory copy.
    await ev(
        `(()=>{const a=JSON.parse(localStorage.getItem('virastar-history'));a.find(x=>x.id==='s33').title='late '+${
            turn};localStorage.setItem('virastar-history',JSON.stringify(a))})()`);
    await click('ذخیره');
    const saved = await ev(
        '(()=>{const a=JSON.parse(localStorage.getItem(\'virastar-history\'));return {first:a[0],length:a.length,lateTitle:a.find(x=>x.id===\'s33\')?.title}})()');
    assert.equal(saved.first.input, 'دومین QA متن');
    assert.equal(saved.first.output, 'دومین QA متن');
    assert.equal(saved.length, 35 + turn);
    assert.equal(saved.lateTitle, 'late ' + turn);
    reports.push({
      turn,
      start,
      ...result,
      rendererCpuMs: (after.cpu - before.cpu) * 1000,
      rendererSampledRssKiB: after.rssKiB,
      idleCpuMs: (idle.cpu - after.cpu) * 1000,
      idleSampleMs
    });
    console.log(JSON.stringify(reports.at(-1)));
  }
  // Keep the genuine cross-tab stash update and storage-clear behavior.
  await ev(
      `localStorage.setItem('virastar-clipboard-stash-v1',JSON.stringify([{id:'qa',text:'QA_STASH',createdAt:1}]));window.dispatchEvent(new StorageEvent('storage',{key:'virastar-clipboard-stash-v1'}))`);
  await ev(`document.querySelector('button[title="کلیپ‌بورد ذخیره‌شده"]').click()`);
  await until(async () => await ev('document.body.innerText.includes(\'QA_STASH\')'));
  await ev('localStorage.clear();window.dispatchEvent(new StorageEvent(\'storage\',{key:null}))');
  await until(async () => await ev('!document.body.innerText.includes(\'QA_STASH\')'));
  if (process.env.QA_EDITOR_LEAN !== 'baseline')
    for (const r of reports) {
      assert.equal(r.start.history, 0, 'opening editor must not load other saved manuscripts');
      assert.equal(r.historyEventReads, 0);
      assert.equal(r.stashEventReads, 0);
      assert.equal(r.scans, 0, 'tuning must not recount an unchanged document');
    }
}
