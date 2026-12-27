const ENDPOINT = 'https://virastar-edit.kharkhan.workers.dev/edit';
// Protect existing literal quotations, Markdown code and URL text rather than
// "repairing" source spellings or addresses. Unclosed delimiters are treated
// conservatively: keep the rest untouched rather than guess it is prose.
function normalizeUnquotedLetters(text) {
  const marker = /«|`+|^[ \t]{0,3}~{3,}|(?:[a-z][a-z0-9+.-]*:\/\/|mailto:|www\.)[^\s<>"'«»`]+/gmi;
  const normalize = value => value.replace(/ك/g,'ک').replace(/ي/g,'ی');
  let result = '', offset = 0, match;
  while ((match = marker.exec(text)) !== null) {
    const start = match.index;
    result += normalize(text.slice(offset, start));
    const token = match[0];
    let end = marker.lastIndex;
    if (token === '«') {
      let depth = 1;
      while (depth && end < text.length) {
        const c = text[end++];
        if (c === '«') depth++;
        else if (c === '»') depth--;
      }
    } else if (token.startsWith('`') || token.trimStart().startsWith('~')) {
      const delimiter = token.trimStart()[0];
      const width = token.trimStart().length;
      const lineStart = text.lastIndexOf('\n', start - 1) + 1;
      const fenced = width >= 3 && /^[ \t]{0,3}$/.test(text.slice(lineStart, start));
      const runs = delimiter === '`' ? /`+/g : /~+/g;
      runs.lastIndex = end;
      let close;
      end = text.length;
      while ((close = runs.exec(text)) !== null) {
        if (fenced) {
          const closeLine = text.lastIndexOf('\n', close.index - 1) + 1;
          const trailing = text.slice(runs.lastIndex).match(/^[ \t]*(?:\r?\n|$)/);
          if (close[0].length >= width && trailing && /^[ \t]{0,3}$/.test(text.slice(closeLine, close.index))) {
            end = runs.lastIndex;
            break;
          }
        } else if (close[0].length === width) {
          end = runs.lastIndex;
          break;
        }
      }
    }
    result += text.slice(start, end);
    offset = marker.lastIndex = end;
  }
  return result + normalize(text.slice(offset));
}
async function init() {
  const get = id => document.getElementById(id);
  const modeSel=get('mode'),input=get('input'),btn=get('go'),out=get('out'),copy=get('copy'),status=get('status');
  get('version').textContent = 'v' + chrome.runtime.getManifest().version;
  const fail = message => { status.textContent=message; };
  const modes = await (await fetch(chrome.runtime.getURL('modes.json'))).json();
  for (const m of modes) {
    const opt=document.createElement('option'); opt.value=m.id; opt.textContent=m.label+' — '+m.tagline; modeSel.appendChild(opt);
  }
  const stored=await chrome.storage.local.get('virastarModeId');
  if (modes.some(m=>m.id===stored.virastarModeId)) modeSel.value=stored.virastarModeId;
  let revision=0;
  let reviewed='';
  let active;
  function retire() {
    if (!active) return;
    const previous=active;
    active=undefined;
    clearTimeout(previous.timer);
    previous.controller.abort();
    btn.disabled=false;
  }
  function invalidate() { retire(); revision++; reviewed=''; out.textContent=''; copy.disabled=true; status.textContent=''; }
  addEventListener('pagehide', invalidate);
  input.addEventListener('input',invalidate);
  modeSel.addEventListener('change',()=> {invalidate();void chrome.storage.local.set({virastarModeId:modeSel.value});});
  // Explicit, limited device-only alternative: no network call, no guessed
  // verb boundaries, no wholesale conversion of Arabic or multilingual names.
  get('local').addEventListener('click',()=>{
    const text=input.value;
    invalidate();
    if (!text.trim() || text.length>20_000) return fail('متنی بین ۱ تا ۲۰ هزار نویسه وارد کنید.');
    reviewed=normalizeUnquotedLetters(text);
    out.textContent=reviewed;copy.disabled=false;
    status.textContent=reviewed===text?'متن نیازی به یکدست‌سازی نداشت.':'فقط ک و ی یکدست شدند؛ هیچ متنی فرستاده نشد.';
  });
  btn.addEventListener('click',async()=>{
    const text=input.value;
    invalidate();
    if (!text.trim() || text.length>20_000) return fail('متنی بین ۱ تا ۲۰ هزار نویسه وارد کنید.');
    const current=revision,mode=modes.find(m=>m.id===modeSel.value)||modes[0];
    const system=mode.instruction+'\nفقط متن نهایی را برگردان.';
    if (system.length+text.length>20_000) return fail('متن برای این سبک کمی طولانی است؛ آن را در دو بخش ویرایش کنید.');
    const job={controller:new AbortController()};
    active=job;
    job.timer=setTimeout(()=>job.controller.abort(),45_000);
    btn.disabled=true;status.textContent='در حال ویرایش…';
    try {
      const response=await fetch(ENDPOINT,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:job.controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({backend:'workersai',stream:false,
          messages:[{role:'system',content:system},{role:'user',content:text}]})});
      if (!response.ok) throw Error();
      const data=await response.json(),revised=data?.choices?.[0]?.message?.content;
      if (typeof revised!=='string' || !revised.trim()) throw Error();
      if (current!==revision || active!==job) return;
      if (job.controller.signal.aborted) throw Error();
      reviewed=revised;out.textContent=revised;copy.disabled=false;
      status.textContent=revised===text?'متن بدون تغییر برگشت.':'ویرایش آماده است؛ متن را بررسی کنید.';
    } catch { if (current===revision) fail('ویرایش انجام نشد. متن اصلی دست‌نخورده است.'); }
    finally { clearTimeout(job.timer); if (active===job) {active=undefined;btn.disabled=false;} }
  });
  copy.addEventListener('click',async()=>{
    if (!reviewed) return;
    try {await navigator.clipboard.writeText(reviewed);status.textContent='متن ویرایش‌شده کپی شد.';}
    catch {fail('کپی انجام نشد؛ متن را انتخاب و دستی کپی کنید.');}
  });
  if (location.hash) {
    const claimedRevision=revision;
    try {
      const result=await chrome.runtime.sendMessage({claim:location.hash.slice(1)});
      if (claimedRevision===revision) {
        if (typeof result?.text==='string' && result.text) input.value=result.text;
        else fail('متن انتخاب‌شده در دسترس نیست. تا ۲۰ هزار نویسه انتخاب کنید یا متن را اینجا بچسبانید.');
      }
    } catch { if (claimedRevision===revision) fail('انتخاب را دوباره انجام دهید یا متن را اینجا بچسبانید.'); }
  }
}
init().catch(()=>{document.getElementById('status').textContent='ویراستار آماده نشد. صفحه را دوباره باز کنید.';});
