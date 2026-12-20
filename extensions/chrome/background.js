const ENDPOINT = 'https://virastar-edit.kharkhan.workers.dev/edit';
const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'virastar-edit-selection',
    title: 'ویرایش با ویراستار',
    contexts: ['selection'],
  });
});

async function rewritePersian(text, modeId = 'tashih') {
  const res = await fetch(chrome.runtime.getURL('modes.json'));
  const modes = await res.json();
  const mode = modes.find((m) => m.id === modeId) || modes[0];
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        stream: false,
        messages: [
          { role: 'system', content: `${mode.instruction}\nفقط متن نهایی فارسی را برگردان.` },
          { role: 'user', content: text },
        ],
      }),
    });
    if (r.ok) {
      const data = await r.json();
      const out =
        data?.text ||
        data?.response ||
        data?.choices?.[0]?.message?.content ||
        '';
      if (out.trim()) return { text: out.trim(), modeLabel: mode.label };
    }
  } catch {
    /* fallback below */
  }
  const fallback = text
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/([٠-٩])/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x0660 + 0x06f0))
    .replace(/(می|نمی)( +)(?![وکه])/g, '$1\u200c');
  return { text: fallback, modeLabel: `${mode.label} (آفلاین)` };
}

function showOverlay(original, revised, modeLabel) {
  const old = document.getElementById('virastar-ext-overlay');
  if (old) old.remove();

  const card = document.createElement('div');
  card.id = 'virastar-ext-overlay';
  card.dir = 'rtl';
  card.style.cssText = [
    'position:fixed',
    'bottom:20px',
    'right:20px',
    'z-index:2147483647',
    'width:min(92vw,380px)',
    'padding:16px',
    'border-radius:20px',
    'background:rgba(17,26,28,0.92)',
    'backdrop-filter:blur(22px)',
    'border:1px solid rgba(45,212,191,0.35)',
    'box-shadow:0 20px 50px rgba(0,0,0,0.45)',
    'color:#edf5f4',
    'font-family:Vazirmatn,-apple-system,sans-serif',
    'line-height:1.8',
    'font-size:14px',
  ].join(';');

  const header = document.createElement('div');
  header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-weight:700;color:#2dd4bf;font-size:12px;';
  header.textContent = `ویراستار — ${modeLabel}`;

  const close = document.createElement('button');
  close.textContent = '×';
  close.style.cssText = 'background:none;border:none;color:#96b0ad;font-size:18px;cursor:pointer;';
  close.onclick = () => card.remove();
  header.appendChild(close);

  const body = document.createElement('div');
  body.style.cssText = 'white-space:pre-wrap;margin-bottom:12px;';
  body.textContent = revised;

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px;';

  const copyBtn = document.createElement('button');
  copyBtn.textContent = 'کپی';
  copyBtn.style.cssText = 'padding:6px 14px;border-radius:999px;border:none;background:#2dd4bf;color:#06201e;font-weight:700;cursor:pointer;font-size:12px;';
  copyBtn.onclick = async () => {
    await navigator.clipboard.writeText(revised);
    copyBtn.textContent = 'کپی شد';
    setTimeout(() => card.remove(), 800);
  };

  actions.appendChild(copyBtn);
  card.append(header, body, actions);
  document.body.appendChild(card);
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'virastar-edit-selection' || !info.selectionText || !tab?.id) return;
  const { virastarModeId = 'tashih' } = await chrome.storage.sync.get('virastarModeId');
  const res = await rewritePersian(info.selectionText, virastarModeId);
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: showOverlay,
    args: [info.selectionText, res.text, res.modeLabel],
  });
});
