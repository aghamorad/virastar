// Run against a local test build only. Uses a new headless Chromium profile and
// blocks external requests; neither a live model nor a microphone is used.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const base = new URL(process.env.QA_URL || 'http://127.0.0.1:19845');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const profile = await mkdtemp(path.join(os.tmpdir(), 'virastar-browser-'));
const proc = spawn(
    process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      '--headless=new', '--disable-background-networking', '--disable-component-update', '--disable-sync',
      '--no-default-browser-check', '--no-first-run', '--disable-extensions', '--no-proxy-server',
      '--disable-gpu', '--remote-debugging-pipe',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
      '--user-data-dir=' + profile, 'about:blank'
    ],
    {stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe']});
proc.stderr.on('data', () => {});
let id = 0, buf = '', sessionId, fail = 0;
const waiting = new Map(), pending = [], blocked = [];
const sleep = n => new Promise(r => setTimeout(r, n));
function send(method, params = {}, session = sessionId) {
  const n = ++id;
  return new Promise((ok, no) => {
    const timeout = setTimeout(() => {
      waiting.delete(n);
      no(Error('timeout: ' + method));
    }, 15000);
    waiting.set(n, x => {
      clearTimeout(timeout);
      x.error ? no(Error(x.error.message)) : ok(x.result);
    });
    proc.stdio[3].write(
        JSON.stringify({id: n, method, params, ...(session ? {sessionId: session} : {})}) + '\0');
  });
}
proc.stdio[4].on('data', d => {
  buf += d.toString();
  let p;
  while ((p = buf.indexOf('\0')) >= 0) {
    const x = JSON.parse(buf.slice(0, p));
    buf = buf.slice(p + 1);
    if (x.id) waiting.get(x.id)?.(x), waiting.delete(x.id);
    if (x.method === 'Fetch.requestPaused') {
      const {requestId, request} = x.params;
      const url = new URL(request.url);
      if (request.method === 'POST' && url.pathname.startsWith('/qa-provider'))
        pending.push(requestId);
      else if (url.origin === base.origin || ['data:', 'blob:'].includes(url.protocol))
        void send('Fetch.continueRequest', {requestId}).catch(() => {});
      else {
        blocked.push(url.hostname);
        void send('Fetch.failRequest', {requestId, errorReason: 'BlockedByClient'}).catch(() => {});
      }
    }
  }
});
async function ev(expression) {
  const r = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function until(fn) {
  for (let i = 0; i < 80; i++) {
    if (await fn()) return;
    await sleep(75);
  }
  throw Error(
      'condition timed out: ' +
      await ev('document.location.href+" "+document.title+" "+document.body.innerText.slice(0,90)'));
}
async function go(url) {
  await send('Page.navigate', {url: new URL(url.replace(/^\/+/, ''), base).href});
  await until(
      async () => await ev('document.readyState===\'complete\' && !!document.querySelector(\'main\')'));
  await sleep(400);
}
const q = s => JSON.stringify(s);
const btn = (s) =>
    `[...document.querySelectorAll('button')].find(b=>b.getClientRects().length && (b.textContent.trim()===${
        q(s)} || b.getAttribute('aria-label')===${q(s)}))`;
const click = async (s) => {
  assert.ok(await ev(`(()=>{const b=${btn(s)};if(!b||b.disabled)return false;b.click();return true})()`), s);
  await sleep(75);
};
async function input(text) {
  await ev(
      `(()=>{const t=document.querySelector('#virastar-input');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,${
          q(text)});t.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await sleep(75);
}
const value = () => ev('document.querySelector(\'textarea\').value');
async function init() {
  await go('/edit/');
  await ev(
      `localStorage.clear();localStorage.setItem('virastar-settings-v3',JSON.stringify({engine:'online',backend:'custom-worker',endpoint:location.origin+'/qa-provider',dictationEngine:'device'}))`);
  await go('/edit/');
  pending.length = 0;
}
async function deliver(text = 'ویرایشِ قدیمی') {
  for (const requestId of pending.splice(0))
    await send('Fetch.fulfillRequest', {
      requestId,
      responseCode: 200,
      responseHeaders: [{name: 'Content-Type', value: 'application/json'}],
      body: Buffer.from(JSON.stringify({output: text})).toString('base64')
    }).catch(() => {});
  await sleep(175);
}
async function test(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    fail++;
    console.log('FAIL', name, '|', String(e.message).split('\n')[0]);
  }
}
try {
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
  sessionId = (await send('Target.attachToTarget', {targetId, flatten: true})).sessionId;
  await send('Fetch.enable', {patterns: [{urlPattern: '*'}]});
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source:
        `window.SpeechRecognition=class{start(){window.qaSpeech=this}stop(){}abort(){}};window.webkitSpeechRecognition=undefined;window.qaBridge=[];window.Capacitor={Plugins:{VirastarBridge:{syncSettings:async x=>window.qaBridge.push(x)}}}`
  });
  await send(
      'Emulation.setDeviceMetricsOverride', {width: 1280, height: 850, deviceScaleFactor: 1, mobile: false});
  if (process.env.QA_EDITOR_LEAN) {
    const { editorLean } = await import('./editor-lean.mjs');
    await editorLean({ assert, send, ev, go, click, input, pending, deliver, until, sleep });
  }
  await test('editing while a response is pending cannot overwrite the newer draft', async () => {
    await init();
    await input('نوشتهٔ اول');
    await click('ویرایش');
    await until(() => pending.length === 1);
    await input('نوشتهٔ جدید');
    await deliver();
    const b = await ev(`!!(${btn('جایگزینی')} && !${btn('جایگزینی')}.disabled)`);
    if (b) await click('جایگزینی');
    assert.equal(await value(), 'نوشتهٔ جدید');
  });
  await test('clear while pending does not resurrect output', async () => {
    await init();
    await input('نمونه');
    await click('ویرایش');
    await until(() => pending.length === 1);
    await click('پاک');
    await deliver();
    assert.equal(await ev(`!!(${btn('جایگزینی')}&&! ${btn('جایگزینی')}.disabled)`), false);
  });
  await test('old three-tone results cannot be applied to a newer draft', async () => {
    await init();
    await input('متن اصلی');
    await click('۳ لحن');
    await until(() => pending.length === 3);
    await input('متن دیگر');
    await deliver();
    assert.equal(
        await ev('!!document.querySelector(\'section[aria-label="مقایسهٔ لحن‌ها"]\')'), false);
  });
  await test('device dictation callback after typing cannot replace new writing', async () => {
    await init();
    await input('پیش‌نویس');
    await click('گفتار');
    assert.ok(await ev('!!window.qaSpeech'));
    await input('نوشتهٔ تازه');
    await ev('window.qaSpeech.onresult?.({resultIndex:0,results:[{0:{transcript:\'کهنه\'},isFinal:true}]})');
    assert.equal(await value(), 'نوشتهٔ تازه');
  });
  await test('recover valid history beside malformed records', async () => {
    await init();
    await ev(
        `localStorage.setItem('virastar-history',JSON.stringify([null,{id:'okay',title:'سالم',input:'متن اصلی',output:'متن چاپ',modeId:'tashih',engine:'offline',at:10}]))`);
    await go('/history/');
    assert.ok(await ev('document.body.innerText.includes(\'سالم\')'));
  });
  await test('legacy offline profile never migrates to cloud', async () => {
    await init();
    await ev(
        'localStorage.removeItem(\'virastar-settings-v3\');localStorage.setItem(\'virastar-settings-v2\',JSON.stringify({engine:\'offline\',backend:\'rules\'}))');
    await go('/edit/');
    assert.equal(await ev('JSON.parse(localStorage.getItem(\'virastar-settings-v3\')).engine'), 'offline');
  });
  await test('approved result survives save and history reopen; exact source and engine', async () => {
    await init();
    await input('یک متن');
    await click('ویرایش');
    await until(() => pending.length === 1);
    await deliver('یک نوشته');
    await click('ذخیره');
    const rows = await ev('JSON.parse(localStorage.getItem(\'virastar-history\'))');
    assert.equal(rows[0].output, 'یک نوشته');
    assert.equal(rows[0].input, 'یک متن');
    assert.equal(rows[0].engine, 'online');
    await go('/history/');
    await ev(
        '[...document.querySelectorAll(\'button\')].find(b=>b.getClientRects().length && b.innerText.includes(\'ویرایش\'))?.click();true');
    await until(async () => await ev('document.querySelector(\'#virastar-input\')?.value===\'یک متن\''));
  });
  await test(
      'reject every change, then apply: exact original including margins, punctuation and ZWNJ', async () => {
        await init();
        const src = '  یک‌ روز،      چای.  ';
        await input(src);
        await click('ویرایش');
        await until(() => pending.length === 1);
        await deliver('فردا چای بخوریم.');
        assert.ok(await ev('document.querySelectorAll(\'.v-diff-hunk\').length>0'));
        await ev('document.querySelectorAll(\'.v-diff-hunk\').forEach(b=>b.click())');
        await sleep(80);
        await click('جایگزینی');
        assert.equal(await value(), src);
      });
  await test('invalidated settings change cannot deliver old edit', async () => {
    await init();
    await input('نسخهٔ نخست');
    await click('ویرایش');
    await until(() => pending.length === 1);
    await ev(
        'localStorage.setItem(\'virastar-settings-v3\',JSON.stringify({engine:\'offline\',backend:\'rules\'}));window.dispatchEvent(new Event(\'virastar-settings-change\'))');
    await sleep(80);
    await deliver();
    assert.equal(await ev(`!!(${btn('جایگزینی')}&&! ${btn('جایگزینی')}.disabled)`), false);
  });
  await test('corrupt saved settings fall back to rules, not hosted provider', async () => {
    await init();
    await ev(
        'localStorage.setItem(\'virastar-settings-v3\',\'{\');window.dispatchEvent(new Event(\'virastar-settings-change\'))');
    await sleep(80);
    await input('يك متن');
    const before = blocked.length;
    await click('ویرایش');
    await until(async () => await ev(`!!(${btn('جایگزینی')}&&! ${btn('جایگزینی')}.disabled)`));
    assert.equal(pending.length, 0);
    assert.equal(blocked.length, before);
  });
  await test('history write failure is visible, not reported as saved', async () => {
    await init();
    await input('نوشته');
    await click('ویرایش');
    await until(() => pending.length === 1);
    await deliver('متن');
    await ev(
        'const oldSave=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===\'virastar-history\')throw new Error(\'test quota\');return oldSave.call(this,k,v)}');
    await click('ذخیره');
    assert.ok(await ev(
        'document.body.innerText.includes(\'ذخیره نشد\')&&!document.body.innerText.includes(\'ذخیره شد\')'));
  });
  await test('an unavailable device dictation engine never opens a recorder or cloud', async () => {
    await init();
    await ev(
        'window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;window.qaMic=0;Object.defineProperty(navigator,\'mediaDevices\',{value:{getUserMedia(){window.qaMic++;return Promise.reject(new Error(\'synthetic\'))}},configurable:true})');
    await click('گفتار');
    assert.equal(await ev('window.qaMic'), 0);
    assert.ok(await ev('document.body.innerText.includes(\'پشتیبانی نمی‌کند\')'));
  });
  await test(
      'native bridge receives only active provider credentials and never resets an existing mode on settings sync',
      async () => {
        await init();
        await ev(
            'localStorage.setItem(\'virastar-settings-v3\',JSON.stringify({engine:\'online\',backend:\'direct-groq\',model:\'test-model\',groqApiKey:\'fixture-active\',geminiApiKey:\'fixture-unselected\',cloudflareApiToken:\'fixture-unselected\'}))');
        await go('/edit/');
        const routes = await ev('window.qaBridge');
        const r = routes.at(-1);
        assert.equal(r.backend, 'direct-groq');
        assert.equal(r.groqApiKey, 'fixture-active');
        assert.equal(r.model, 'test-model');
        assert.equal(r.geminiApiKey, '');
        assert.equal(r.cloudflareApiToken, '');
        assert.equal(r.endpoint, '');
        assert.ok(!('activeMode' in r));
      });
  await test(
      'automatic dictation with an offline writer never opens a mic or a remote route without offline Whisper',
      async () => {
        await init();
        await ev(
            'localStorage.setItem(\'virastar-settings-v3\',JSON.stringify({engine:\'offline\',backend:\'rules\',dictationEngine:\'auto\',groqApiKey:\'unused-synthetic\'}));window.dispatchEvent(new Event(\'virastar-settings-change\'));window.qaMic=0;Object.defineProperty(navigator,\'mediaDevices\',{value:{getUserMedia(){window.qaMic++;return Promise.reject(new Error(\'synthetic\'))}},configurable:true})');
        await sleep(100);
        const count = blocked.length;
        await click('گفتار');
        assert.equal(await ev('window.qaMic'), 0);
        assert.equal(blocked.length, count);
        assert.ok(await ev('document.body.innerText.includes(\'صدایی ارسال نشد\')'));
      });
  await send(
      'Emulation.setDeviceMetricsOverride', {width: 320, height: 640, deviceScaleFactor: 1, mobile: true});
  await test('narrow RTL editor; primary and navigation controls have 44px targets', async () => {
    await init();
    await input('نمونه');
    const size = await ev(
        `[...document.querySelectorAll('header a,header button,main button,nav a')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&e.closest('header,nav')||e===${
            btn('ویرایش')}).map(e=>[e.textContent.trim(),Math.round(e.getBoundingClientRect().width),Math.round(e.getBoundingClientRect().height)])`);
    assert.equal(await ev('document.documentElement.dir'), 'rtl');
    assert.equal(await ev('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.ok(
        size.every(([, w, h]) => w >= 44 && h >= 44),
        JSON.stringify(size.filter(([, w, h]) => w < 44 || h < 44)));
  });
  await test('navigation modal receives focus, traps Shift-Tab, escapes to opener', async () => {
    await init();
    await click('منو و گزینه‌های بیشتر');
    const dlg = 'document.querySelector(\'[role=dialog]\')';
    assert.ok(
        await ev(`${dlg}?.getAttribute('aria-modal')==='true' && ${dlg}.contains(document.activeElement)`));
    await send(
        'Input.dispatchKeyEvent',
        {type: 'keyDown', key: 'Tab', code: 'Tab', modifiers: 8, windowsVirtualKeyCode: 9});
    assert.ok(await ev(`${dlg}.contains(document.activeElement)`));
    await send(
        'Input.dispatchKeyEvent',
        {type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
    await sleep(100);
    assert.ok(
        await ev(`!${dlg}&&document.activeElement===${btn('منو و گزینه‌های بیشتر')}`));
  });
  await test('actual pointer at 320px can choose the final RTL menu style and type Persian', async () => {
    await init();
    const picker = 'document.querySelector(\'[aria-haspopup=dialog][aria-expanded=false]:not(header *)\')';
    async function tap(expr) {
      const point = await ev(`(()=>{const e=${
          expr};if(!e)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null})()`);
      assert.ok(point, 'target is offscreen or under another surface');
      await send('Input.dispatchMouseEvent', {type: 'mousePressed', button: 'left', clickCount: 1, ...point});
      await send(
          'Input.dispatchMouseEvent', {type: 'mouseReleased', button: 'left', clickCount: 1, ...point});
      await sleep(100);
    }
    await tap(picker);
    const last = 'document.querySelector(\'[role=dialog] button:last-child:last-of-type\')';
    const label = await ev(`${last}.innerText.trim().split('\\n')[0]`);
    await tap(last);
    assert.ok(!(await ev('!!document.querySelector(\'[role=dialog]\')')));
    assert.ok(await ev(`${picker}.textContent.includes(${q(label)})`));
    await tap('document.getElementById(\'virastar-input\')');
    await send('Input.insertText', {text: 'خانه'});
    await sleep(100);
    assert.equal(await value(), 'خانه');
  });
  await test('light/dark choice survives refresh', async () => {
    await init();
    await click('تغییر به حالت شب');
    await go('/edit/');
    assert.equal(await ev('document.documentElement.dataset.theme'), 'dark');
  });
  if (process.env.QA_EVIDENCE) {
    await mkdir(process.env.QA_EVIDENCE, {recursive: true});
    for (const [width, height] of [[320, 640], [1280, 850]]) {
      await send(
          'Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: width < 600});
      await init();
      await input('چراغی که در ایوان روشن مانده بود.');
      await click('ویرایش');
      await until(() => pending.length === 1);
      await deliver('چراغی در ایوان روشن مانده بود.');
      const {data} = await send('Page.captureScreenshot', {format: 'png'});
      await writeFile(
          path.join(process.env.QA_EVIDENCE, 'RTL-' + width + '.png'), Buffer.from(data, 'base64'));
    }
  }
} finally {
  try {
    await send('Browser.close', {}, null);
  } catch {
  };
  // CDP's inherited socket can stay referenced even after our Chromium child
  // exits. Close only this fixture's pipes and verify the child is gone before
  // disposing of its profile.
  for (const pipe of proc.stdio) pipe?.destroy();
  await sleep(200);
  if (proc.exitCode === null && proc.signalCode === null) proc.kill();
  for (let i = 0; i < 50 && proc.exitCode === null && proc.signalCode === null; i++) await sleep(100);
  assert.ok(proc.exitCode !== null || proc.signalCode !== null, 'disposable Chromium did not exit');
  await rm(profile, {recursive: true, force: true, maxRetries: 4, retryDelay: 150});
}
console.log('Failures:', fail, '; external traffic denied:', [...new Set(blocked)].length, 'hosts');
process.exitCode = fail ? 1 : 0;
