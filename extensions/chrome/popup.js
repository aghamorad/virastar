const ENDPOINT = 'https://virastar-edit.kharkhan.workers.dev/edit';
const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const EXT_VERSION = '3.0.0';

async function init() {
  const modeSel = document.getElementById('mode');
  const input = document.getElementById('input');
  const btn = document.getElementById('go');
  const out = document.getElementById('out');
  const updateNote = document.getElementById('update-note');

  const modes = await (await fetch(chrome.runtime.getURL('modes.json'))).json();
  for (const m of modes) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = `${m.label} — ${m.tagline}`;
    modeSel.appendChild(opt);
  }

  const stored = await chrome.storage.sync.get('virastarModeId');
  if (stored.virastarModeId) modeSel.value = stored.virastarModeId;
  modeSel.addEventListener('change', () => {
    chrome.storage.sync.set({ virastarModeId: modeSel.value });
  });

  btn.addEventListener('click', async () => {
    const text = input.value.trim();
    if (!text) return;
    btn.disabled = true;
    btn.textContent = 'در حال ویرایش…';
    const mode = modes.find((m) => m.id === modeSel.value) || modes[0];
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
      const data = await r.json();
      const revised = (data?.text || data?.response || data?.choices?.[0]?.message?.content || text).trim();
      out.textContent = revised;
      await navigator.clipboard.writeText(revised);
      btn.textContent = 'کپی شد ✓';
    } catch {
      out.textContent = 'اتصال برقرار نشد.';
      btn.textContent = 'ویرایش و کپی';
    } finally {
      btn.disabled = false;
    }
  });

  // Quiet in-extension release check (redirect fallback avoids GitHub's 60 req/hr API limit)
  try {
    let tag = '';
    const r = await fetch('https://api.github.com/repos/aghamorad/virastar/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (r.ok) {
      const d = await r.json();
      tag = String(d.tag_name || '').replace(/^v/i, '');
    } else {
      const hr = await fetch('https://github.com/aghamorad/virastar/releases/latest', {
        method: 'HEAD',
        redirect: 'follow',
      });
      const finalUrl = hr.url || '';
      const idx = finalUrl.indexOf('/releases/tag/');
      if (idx >= 0) {
        tag = finalUrl.slice(idx + '/releases/tag/'.length).split('?')[0].replace(/\/+$/, '').replace(/^v/i, '');
      }
    }
    if (tag && tag !== EXT_VERSION) {
      updateNote.textContent = `نسخهٔ ${tag} موجود است`;
    }
  } catch {
    /* quiet */
  }
}

init();
