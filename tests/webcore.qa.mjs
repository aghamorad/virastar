// Synthetic, offline, zero credentials. Run: node --test tests/webcore.qa.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
registerHooks({
  resolve(s, ctx, next) {
    if (s.endsWith('package.json')) return { ...next(s, ctx), importAttributes: { type: 'json' } }
    if (s.startsWith('.') && !/\.[a-z]+$/i.test(s)) return next(s + '.ts', ctx)
    return next(s, ctx)
  },
})
const { runEdit, DEFAULT_SETTINGS, settingsForModelChoice } = await import('../domain/engine.ts')
const { getMode } = await import('../domain/modes.ts')
const { editOffline } = await import('../domain/engines/offline.ts')
const { cleanOutput, brokenReasons } = await import('../domain/engines/editing.ts')
const { fixZWNJ, normalizeChars, countPersianWords, fixPunctuation } = await import('../domain/persian.ts')
const { buildDiffHunks, applyHunkChoices } = await import('../domain/diff.ts')
const src = 'این متن نمونه است.'
const mode = getMode('tashih')
const json = (o) => Response.json(o)
function mock(t, fn = () => json({ output: src })) {
  const calls = []
  t.mock.method(globalThis, 'fetch', (url, opts) => {
    calls.push({ url: String(url), opts })
    return Promise.resolve(fn(url, opts))
  })
  return calls
}
globalThis.window = { setTimeout, clearTimeout }
test('correction preserves deliberate register and ambiguous dictionary words', () => {
  for (const s of ['کتاب را بخوان.', 'در میان مردم.', 'بیان مسئله.', 'گفت: «یه کم صبر کن!»', 'بابا رفت.']) {
    assert.equal(editOffline(s, mode).output, s)
  }
})
test('real diacritics, hamza, ezafe survive basic character normalization', () => {
  for (const s of ['تأثیر مؤلف', 'خانهٔ من', 'عَلَم و عِلم', 'عمداً و مثلاً']) assert.equal(normalizeChars(s), s)
})
test('prefix needs a true left boundary and a known verb, not any following noun', () => {
  for (const s of ['آدمی دانا', 'تمامی مردم', 'می ناب', 'می گرم', 'نظامی رفت', 'می و مستی']) {
    assert.equal(fixZWNJ(s), s)
  }
  for (
    const [a, b] of [['می رفت', 'می‌رفت'], ['نمی نوشتم', 'نمی‌نوشتم'], ['می کنند', 'می‌کنند'], [
      'نمیبینم',
      'نمی‌بینم',
    ]]
  ) assert.equal(fixZWNJ(a), b)
})
test('orthography does not eat hard returns', () => assert.equal(fixPunctuation('سلام\n\n?'), 'سلام\n\n?'))
test('word count excludes punctuation, bare joiners, digits', () => {
  assert.equal(countPersianWords('، ؟ ؛ ۱۲۳ ‌'), 0)
  assert.equal(countPersianWords('کتاب‌ها،خانهٔ ما'), 3)
})
test('formal mode preserves proper nouns with interjection prefixes and Latin sentences', () => {
  const s = editOffline('خبر رسید. PDF 24. خبری هست.', getMode('rasmi')).output
  for (const x of ['خبر رسید.', 'PDF 24.', 'خبری هست.']) assert.ok(s.includes(x), s)
})
test('non-Persian and blank text are byte preserved, no provider called', async (t) => {
  const calls = mock(t)
  for (const s of ['', ' \t\r\n ', '  hello 👋  ']) {
    const r = await runEdit(s, 'tashih', DEFAULT_SETTINGS)
    assert.equal(r.output, s)
    assert.equal(r.changed, 0)
  }
  assert.equal(calls.length, 0)
})
test('cleaner preserves genuine quotes, repeated leads and both speakers', () => {
  for (
    const s of [
      '«این یک نقل قول طولانی است» و بعد ادامه داد.',
      'گفت و رفت ولی پدرش گفت و رفت و هرگز برنگشت.',
      '«بمان.»',
      '«بمان»\n«چرا؟»',
      'از این در برو تا باز از این در بیایی.',
      'ما به تهران رفتیم و ما به تهران برگشتیم.',
    ]
  ) assert.equal(cleanOutput(s, s), s)
})
test('semantic anchors are numeric tokens, not substrings and match with multiplicity', () => {
  for (const [a, b] of [['بخش ۱۲', 'بخش ۱۲۰'], ['۱۲ و ۱۲', '۱۲'], ['مبلغ ١٢٫٥', 'مبلغ ۱۲٫۶']]) {
    assert.ok(brokenReasons(b, a, mode).includes('numbers'))
  }
  assert.ok(!brokenReasons('مبلغ 12.5', 'مبلغ ١٢٫٥', mode).includes('numbers'))
})
test('existing multilingual names and deliberate quoted prompt language survive validation', () => {
  for (const s of ['عنوان 本 و نامه', 'عبارت «لطفاً متن خود را بفرستید» همین‌جاست.']) {
    assert.deepEqual(brokenReasons(s, s, mode), [])
  }
})
test('every subset of independent hunks is reversible, with stable context on long text', () => {
  const frame = 'پژوهش 👨‍👩‍👧‍👦.\r\n'.repeat(1600),
    a = frame + 'اول خوب و دوم بد.' + frame,
    b = frame + 'اول عالی و دوم بهتر.' + frame
  const h = buildDiffHunks(a, b), ids = h.filter((x) => x.kind === 'change').map((x) => x.id)
  assert.equal(ids.length, 2)
  for (let mask = 0; mask < 4; mask++) {
    const rejects = new Set(ids.filter((_, i) => mask & (1 << i)))
    assert.equal(
      applyHunkChoices(h, rejects),
      frame + 'اول ' + (mask & 1 ? 'خوب' : 'عالی') + ' و دوم ' + (mask & 2 ? 'بد.' : 'بهتر.') + frame,
    )
  }
  for (const s of ['a', 'سلام', '💡'.repeat(50000)]) {
    for (const [x, y] of [['', s], [s, '']]) {
      const k = buildDiffHunks(x, y)
      assert.equal(applyHunkChoices(k, new Set()), y)
      assert.equal(applyHunkChoices(k, new Set(k.map((v) => v.id))), x)
    }
  }
})
for (
  const [name, settings] of Object.entries({
    'uninstalled offline model': settingsForModelChoice('local-qwen-0.5b', DEFAULT_SETTINGS),
    'retired local model': { ...DEFAULT_SETTINGS, localModel: 'removed' },
    'unknown model choice': settingsForModelChoice('retired-option', DEFAULT_SETTINGS),
    'missing local endpoint': { ...DEFAULT_SETTINGS, backend: 'local-ollama', customEndpoint: ' ' },
    'missing custom Worker': { ...DEFAULT_SETTINGS, backend: 'custom-worker', endpoint: ' ' },
    'default address pretending to be custom Worker': settingsForModelChoice('custom-worker', DEFAULT_SETTINGS),
    'legacy rules with online flag': { ...DEFAULT_SETTINGS, backend: 'rules' },
    'invalid direct Gemini': { ...DEFAULT_SETTINGS, backend: 'direct-gemini' },
    'invalid direct Groq': { ...DEFAULT_SETTINGS, backend: 'direct-groq' },
    'incomplete BYO credentials': {
      ...DEFAULT_SETTINGS,
      backend: 'byo-cloudflare',
      cloudflareAccountId: 'fixture',
    },
    'unsupported backend': { ...DEFAULT_SETTINGS, backend: 'removed' },
  })
) {
  test(name + ' fails closed WITHOUT dispatch', async (t) => {
    const c = mock(t)
    const r = await runEdit(src, 'tashih', settings)
    assert.equal(c.length, 0)
    assert.equal(r.engine, 'offline')
  })
}
test('local base, /v1 and completion endpoint all use the same local route without redirect', async (t) => {
  const c = mock(t, () => json({ choices: [{ message: { content: src } }] }))
  for (const path of ['', '/v1/', '/v1/chat/completions/']) {
    const r = await runEdit(src, 'tashih', {
      ...DEFAULT_SETTINGS,
      backend: 'local-ollama',
      customEndpoint: 'http://127.0.0.1:8000' + path,
    })
    assert.equal(r.output, src)
    assert.equal(c.at(-1).url, 'http://127.0.0.1:8000/v1/chat/completions')
    assert.equal(c.at(-1).opts.redirect, 'error')
  }
})
test('explicit local route never dispatches public / unsupported destinations', async (t) => {
  const c = mock(t)
  for (
    const ep of [
      'https://public.invalid/v1',
      'file:///tmp/not-an-endpoint',
      'https://u:p@localhost/v1',
      'http://localhost/v1?to=other',
      '//public.invalid/v1',
    ]
  ) {
    const r = await runEdit(src, 'tashih', { ...DEFAULT_SETTINGS, backend: 'local-ollama', customEndpoint: ep })
    assert.equal(r.engine, 'offline')
  }
  assert.equal(c.length, 0)
})
test('direct response guard rejects lost numbers, refusals and invalid output on ALL direct engines', async (t) => {
  const c = mock(
    t,
    () =>
      json({
        choices: [{ message: { content: 'متن دیگری است.' } }],
        candidates: [{ content: { parts: [{ text: 'متن دیگری است.' }] } }],
      }),
  )
  for (const backend of ['direct-groq', 'direct-gemini', 'local-ollama']) {
    const r = await runEdit('بهای آن ۱۳۰ تومان بود.', 'tashih', {
      ...DEFAULT_SETTINGS,
      backend,
      groqApiKey: 'fixture',
      geminiApiKey: 'fixture',
    })
    assert.equal(r.engine, 'offline')
    assert.ok(r.output.includes('۱۳۰'))
  }
  assert.equal(c.length, 3)
})
function sse(text) {
  return new Response(text, { headers: { 'Content-Type': 'text/event-stream' } })
}
for (
  const [name, wire] of Object.entries({
    'truncated before done': 'data: {"text":"این متن"}\n\n',
    'invalid event': 'data: {"text":"این متن"}\n\ndata: {no JSON}\n\ndata: {"done":true}\n\n',
    'nonstring delta':
      'data: {"choices":[{"delta":{"content":{"bad":1}}}]}\n\ndata: {"text":"این متن"}\n\ndata: {"done":true}\n\n',
    'explicit length limit':
      'data: {"text":"این متن"}\n\ndata: {"choices":[{"finish_reason":"length"}]}\n\ndata: [DONE]\n\n',
  })
) {
  test('malformed response: ' + name, async (t) => {
    mock(t, () => sse(wire))
    const r = await runEdit(src, 'tashih', DEFAULT_SETTINGS)
    assert.equal(r.engine, 'offline')
    assert.equal(r.output, src)
  })
}
test('CRLF, split Persian UTF8 and OpenAI DONE in a still-open stream', async (t) => {
  let cancelled = false
  const bytes = new TextEncoder().encode(
    'data: ' + JSON.stringify({ text: src }) + '\r\n\r\ndata: [DONE]\r\n\r\n',
  )
  mock(t, () =>
    sse(
      new ReadableStream({
        start(c) {
          for (const b of bytes) c.enqueue(Uint8Array.of(b))
          setTimeout(() => {
            if (!cancelled) c.close()
          }, 30)
        },
        cancel() {
          cancelled = true
        },
      }),
    ))
  const r = await runEdit(src, 'tashih', DEFAULT_SETTINGS)
  assert.equal(r.output, src)
  assert.ok(cancelled)
})
test('pre-cancelled or superseded edits cannot render partials/finals or switch to rules', async (t) => {
  const ac = new AbortController()
  let release
  let first = true
  const partials = []
  const c = mock(t, () => first ? json({ output: src }) : new Promise((r) => release = r))
  ac.abort()
  await assert.rejects(runEdit(src, 'tashih', DEFAULT_SETTINGS, () => {}, ac.signal), { name: 'AbortError' })
  assert.equal(c.length, 0)
  first = false
  const ac2 = new AbortController()
  const p = runEdit(src, 'tashih', DEFAULT_SETTINGS, (x) => partials.push(x), ac2.signal)
  ac2.abort()
  release(json({ output: src }))
  await assert.rejects(p, { name: 'AbortError' })
  assert.deepEqual(partials, [])
  assert.equal(c.length, 1)
})
const { transcribeAudioBlob } = await import('../domain/engines/speech.ts')
const blob = new Blob(['synthetic non-audio fixture'], { type: 'audio/webm' })
const wh = { engine: 'whisper-cloud', endpoint: DEFAULT_SETTINGS.endpoint }
for (
  const [name, opts] of Object.entries({
    'device': { engine: 'device' },
    'unresolved auto': { engine: 'auto' },
    'unsupported': { engine: 'retired' },
    'missing Groq': { engine: 'groq-whisper' },
    'missing Gemini': { engine: 'gemini-audio' },
    'unconfigured personal Worker': { workerBackend: 'custom-worker', endpoint: '' },
    'partial BYO': { workerBackend: 'byo-cloudflare', cloudflareAccountId: 'fixture' },
    'wrong BYO relay': {
      workerBackend: 'byo-cloudflare',
      endpoint: 'https://unrelated.invalid',
      cloudflareAccountId: 'fixture',
      cloudflareApiToken: 'fixture',
    },
  })
) {
  test('speech ' + name + ' never uploads audio', async (t) => {
    const c = mock(t, () => json({ text: src }))
    await assert.rejects(transcribeAudioBlob(blob, { ...wh, ...opts }))
    assert.equal(c.length, 0)
  })
}
test('speech sends ONLY explicitly selected credentials to their intended recipient', async (t) => {
  const c = mock(t, () => json({ text: src }))
  const keys = {
    cloudflareAccountId: 'fixture-id',
    cloudflareApiToken: 'fixture-cf',
    geminiApiKey: 'fixture-g',
    groqApiKey: 'fixture-q',
  }
  for (
    const obj of [wh, { ...wh, workerBackend: 'byo-cloudflare' }, {
      ...wh,
      workerBackend: 'custom-worker',
      endpoint: 'https://mine.invalid',
    }]
  ) {
    await transcribeAudioBlob(blob, { ...obj, ...keys })
    const headers = new Headers(c.at(-1).opts.headers)
    assert.equal(headers.get('X-Gemini-Key'), null)
    assert.equal(headers.get('X-CF-Api-Token'), obj.workerBackend === 'byo-cloudflare' ? 'fixture-cf' : null)
    assert.equal(c.at(-1).opts.redirect, 'error')
  }
})
test('speech cancellation before dispatch and missing transcription payload', async (t) => {
  const c = mock(t, () => json({ status: 'ok' }))
  const ac = new AbortController()
  ac.abort()
  await assert.rejects(transcribeAudioBlob(blob, { ...wh, signal: ac.signal }), { name: 'AbortError' })
  assert.equal(c.length, 0)
  await assert.rejects(transcribeAudioBlob(blob, wh))
  assert.equal(c.length, 1)
})
test('valid JSON, Persian paragraph and user quote survive one hosted synthetic roundtrip', async (t) => {
  const sample = '«یک جملهٔ فارسی»\n\nاین جملهٔ دوم است.'
  const c = mock(t, () => json({ output: sample }))
  const r = await runEdit(sample, 'tashih', DEFAULT_SETTINGS)
  assert.equal(r.engine, 'online')
  assert.equal(r.output, sample)
  assert.equal(c.length, 1)
})
test('update refresh never deletes offline model caches or other apps’ registrations', async (t) => {
  const removed = []
  const touched = []
  let reload = 0
  const caches = {
    keys: async () => ['model-cache', 'notes', 'another-app'],
    delete: async (k) => {
      removed.push(k)
      return true
    },
  }
  const version='9.1.1', releaseUrl='https://github.com/aghamorad/virastar/releases/tag/v'+version
  const oldBase=process.env.NEXT_PUBLIC_BASE_PATH
  process.env.NEXT_PUBLIC_BASE_PATH='/virastar'
  t.mock.method(globalThis, 'fetch', (url) => {
    assert.equal(String(url),'/virastar/version.json')
    return json({version,tag:'v'+version,releaseUrl})
  })
  const keys = ['window', 'caches', 'navigator']
  const originals = keys.map((k) => Object.getOwnPropertyDescriptor(globalThis, k))
  const fixture = {
    window: {
      location: {
        origin:'https://example.invalid', href:'https://example.invalid/virastar/',
        reload() {
          reload++
        },
      },
      caches,
    },
    caches,
    navigator: {
      serviceWorker: {
        getRegistration: async (scope) => {assert.equal(scope,'https://example.invalid/virastar/'); return {scope, update: async () => touched.push('self')} },
        getRegistrations: async () =>
          ['self', 'neighbor'].map((k) => ({ update: async () => touched.push(k) })),
      },
    },
  }
  try {
    for (const k of keys) Object.defineProperty(globalThis, k, { configurable: true, value: fixture[k] })
    const { installInAppUpdate } = await import('../domain/updates.ts')
    const result=await installInAppUpdate({version,releaseUrl,apkUrl:'',assetName:'virastar.apk',checksumsUrl:''})
    assert.equal(result.ok,true)
    assert.deepEqual(removed, [])
    assert.deepEqual(touched, ['self'])
    assert.equal(reload, 1)
  } finally {
    if(oldBase===undefined)delete process.env.NEXT_PUBLIC_BASE_PATH;else process.env.NEXT_PUBLIC_BASE_PATH=oldBase
    keys.forEach((k, i) =>
      originals[i] ? Object.defineProperty(globalThis, k, originals[i]) : delete globalThis[k]
    )
  }
})
test('real numeric contrasts, not accidental added numbers, survive the checker', () => {
  assert.ok(brokenReasons('صفحهٔ ۱۲ و ۳۱', 'صفحهٔ ۱۲', mode).includes('numbers'))
  assert.deepEqual(brokenReasons('بهای آن ۱۳۰ تومان بود.', 'بهای آن 130 تومان بود.', mode), [])
})
test('diff property controls: individual hunk toggles and reverse toggles on 250 mixed-script pairs', () => {
  let seed = 4271
  function next(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  const tokens = ['الف', ' ٔ', '۱۲', '👩🏽‍💻', '\r\n', 'عِلم', '\u200d', '\u200c', 'ای', '!', '東京', '\u2066', 'PDF']
  const text = () => Array.from({ length: next(45) }, () => tokens[next(tokens.length)]).join('')
  for (let i = 0; i < 250; i++) {
    const a = text(), b = text(), h = buildDiffHunks(a, b), changes = h.filter((x) => x.kind === 'change')
    const all = new Set(changes.map((x) => x.id))
    assert.equal(applyHunkChoices(h, all), a)
    assert.equal(applyHunkChoices(h, new Set()), b)
    for (const x of changes) {
      const reject = new Set([x.id])
      const off = h.findIndex((y) => y.id === x.id)
      const start = h.slice(0, off).reduce((n, y) => n + y.after.length, 0)
      assert.equal(applyHunkChoices(h, reject), b.slice(0, start) + x.before + b.slice(start + x.after.length))
    }
  }
})

test('offline correction preserves existing quotation text and fixes outside it', () => {
  const a = '  \t«  كتاب و ي و می رفت  !! «مرة» »، او كتاب می خواند  \r\n'
  const expected = '  \t«  كتاب و ي و می رفت  !! «مرة» »، او کتاب می‌خواند.  \r\n'
  assert.equal(editOffline(a, mode).output, expected)
})
test('offline register change preserves long quotations and intentional internal punctuation', () => {
  const literal = '«  خیلی خوبه!!\r\n میخوام برم و كتاب بخوانم...»'
  const input = `این نقل است: ${literal}. ممنونم.`
  const output = editOffline(input, getMode('rasmi')).output
  assert.ok(output.includes(literal), output)
  assert.ok(!output.includes('ممنونم'), output)
})
test('offline correction never changes standalone literals, outer whitespace, or fenced lines', () => {
  for (
    const literal of [
      '«كتاب و ي»',
      '`می رفت و كتاب ...`',
      '```fa\r\n  كد  مي رفت   \r\n```',
      '~~~fa\n  ي و ك و ١٢ -- ...\n~~~~',
      'https://example.invalid/كتاب?ك=١٢&ي=...#مرة',
      '«این «نقل» است»',
    ]
  ) {
    const s = ` \t${literal}\r\n  `
    for (const m of [mode, getMode('rasmi'), getMode('taarof')]) {
      assert.equal(editOffline(s, m).output, s)
    }
  }
})
test('offline correction preserves URLs and inline code without corrupting unprotected text', () => {
  const url = 'https://example.invalid/كتاب?ك=١٢&ي=...#مرة'
  const code = '``مقدار  = `ي` ...``'
  assert.equal(editOffline(`كتاب  ${url} و ${code}  مي رود`, mode).output, `کتاب ${url} و ${code} می‌رود.`)
  assert.equal(editOffline(`نشانی: ${url}`, mode).output, `نشانی: ${url}`)
  assert.equal(editOffline(`نمونه: ${code}`, mode).output, `نمونه: ${code}`)
})
test('offline correction preserves fenced code within prose, including comments and indentation', () => {
  const fenced = '  ```fa\r\n   # كتاب !!    \r\n   x = "ي  مي رود"\r\n  ```'
  const input = `كتاب مي رود.\r\n${fenced}\r\nبعد كتاب می خواند`
  assert.equal(editOffline(input, mode).output, `کتاب می‌رود.\r\n${fenced}\r\nبعد کتاب می‌خواند.`)
  assert.equal(editOffline(`كتاب:\n${fenced}`, mode).output, `کتاب:\n${fenced}`)
})
test('offline correction keeps unclosed literal safe and cannot mutate placeholder-like input', () => {
  const literal = '«كتاب و ي و می رود'
  assert.equal(editOffline(`كتاب  ${literal}`, mode).output, `کتاب ${literal}`)
  const sentinel = '\uE000VIRASTAR_LITERAL_0_0\uE001'
  const input = `${sentinel} كتاب «كتاب» كتاب`
  assert.equal(editOffline(input, mode).output, `${sentinel} کتاب «كتاب» کتاب.`)
})
test('ordinary unquoted Persian punctuation and proofread joining remain intact', () => {
  assert.equal(editOffline('  كتاب ها مي روند? \n', mode).output, '  کتاب‌ها می‌روند؟ \n')
})

test('terminal quote question punctuation never gets a spurious sentence dot', () => {
  assert.equal(editOffline('او نوشت «كتاب و ي»?', mode).output, 'او نوشت «كتاب و ي»?')
})
test('fenced blocks remain valid if a register adds prose at the end', () => {
  const fenced = '~~~fa\nكتاب  مي رود!!\n~~~'
  const output = editOffline(`می‌خواهم بگویم.\n${fenced}`, getMode('taarof')).output
  const end = output.indexOf(fenced) + fenced.length
  assert.ok(output.includes(fenced), output)
  assert.ok(end === output.length || output.slice(end).startsWith('\n'), output)
})
