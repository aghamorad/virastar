import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import {
  ZWNJ,
  normalizeChars,
  fixPunctuation,
  fixZWNJ,
  fixSpacing,
  countPersianWords,
} from '../domain/persian.ts'
import {
  buildDiffHunks,
  applyHunkChoices,
  computeWordDiff,
  countChanges,
} from '../domain/diff.ts'

const root = path.resolve(import.meta.dirname, '..')

test('shared/modes.json has 13 valid unique Persian writing modes', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(root, 'shared/modes.json'), 'utf8'))
  assert.equal(raw.length, 13)
  const ids = new Set<string>()
  for (const m of raw) {
    assert.ok(m.id && typeof m.id === 'string')
    assert.ok(m.label && typeof m.label === 'string')
    assert.ok(m.tagline && typeof m.tagline === 'string')
    assert.ok(m.instruction && typeof m.instruction === 'string')
    assert.ok(m.group === 'practical' || m.group === 'playful')
    assert.ok(!ids.has(m.id), `duplicate mode id: ${m.id}`)
    ids.add(m.id)
  }
})

test('normalizeChars fixes Arabic ي/ك/ة and Arabic digits', () => {
  assert.equal(normalizeChars('كتاب و مدرسة ١٢٣'), 'کتاب و مدرسه ۱۲۳')
  assert.equal(normalizeChars('مي‌روم'), 'می‌روم')
})

test('fixZWNJ inserts half-space for verbs and suffixes without breaking nouns', () => {
  assert.equal(fixZWNJ('می خواهم بروم'), `می${ZWNJ}خواهم بروم`)
  assert.equal(fixZWNJ('کتاب ها و بهترین'), `کتاب${ZWNJ}ها و بهترین`)
  assert.equal(fixZWNJ('میدان و میوه'), 'میدان و میوه')
  assert.equal(fixZWNJ('می که نوشیدم'), 'می که نوشیدم')
})

test('fixPunctuation and fixSpacing enforce Persian typography', () => {
  assert.equal(fixPunctuation('سلام? "خوبی"...'), 'سلام؟ «خوبی»…')
  assert.equal(fixSpacing('سلام ، چطوری ؟ عدد ۳.۵ خوب است .'), 'سلام، چطوری؟ عدد ۳.۵ خوب است.')
  assert.equal(fixSpacing(fixPunctuation('سلام, چطوری? خوبم!')), 'سلام، چطوری؟ خوبم!')
})

test('countPersianWords counts words with ZWNJ as single words', () => {
  assert.equal(countPersianWords(`من کتاب${ZWNJ}ها را می${ZWNJ}خوانم.`), 4)
})

test('word diff computes exact spans and supports per-hunk accept/reject', () => {
  const before = 'سلام استاد من تمرین رو فرستادم'
  const after = 'سلام استاد، من تمرین را ارسال کردم'

  const spans = computeWordDiff(before, after)
  assert.equal(
    spans.filter((s) => s.kind !== 'insert').map((s) => s.text).join(''),
    before,
  )
  assert.equal(
    spans.filter((s) => s.kind !== 'delete').map((s) => s.text).join(''),
    after,
  )

  const hunks = buildDiffHunks(before, after)
  assert.ok(countChanges(hunks) >= 2)
  // Accepting everything produces `after`
  assert.equal(applyHunkChoices(hunks, new Set()), after)
  // Rejecting everything reproduces `before`
  const allIds = new Set(hunks.filter((h) => h.kind === 'change').map((h) => h.id))
  assert.equal(applyHunkChoices(hunks, allIds), before)
})
