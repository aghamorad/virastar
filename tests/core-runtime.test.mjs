// Synthetic text only. Check *work*, not a machine-specific latency threshold.
import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDiffHunks, applyHunkChoices } from '../domain/diff.ts'
import { protectLiterals } from '../domain/engines/literals.ts'

test('two local edits tokenize the changed passage, not the surrounding pages', (t) => {
  const frame = 'یادداشتِ نمونهٔ PDF ۱۲. \r\n«کد 😀 A» می‌روم. '.repeat(4500)
  const before = frame + 'دو واژهٔ پیشین.' + frame
  const after = frame + 'سه واژهٔ تازه.' + frame
  let tokenizedUnits = 0
  const original = String.prototype.match
  t.mock.method(String.prototype, 'match', function (re) {
    tokenizedUnits += this.length
    return original.call(this, re)
  })
  const hunks = buildDiffHunks(before, after)
  const ids = hunks.filter(h => h.kind === 'change').map(h => h.id)
  assert.equal(ids.length, 2)
  assert.equal(applyHunkChoices(hunks, new Set()), after)
  assert.equal(applyHunkChoices(hunks, new Set(ids)), before)
  assert.equal(applyHunkChoices(hunks, new Set([ids[0]])), frame + 'دو واژهٔ تازه.' + frame)
  assert.ok(tokenizedUnits < 1000, 'tokenized UTF-16 units: ' + tokenizedUnits)
})

test('LF-only inline code does not perform backwards whole-document newline searches', (t) => {
  const prose = '  نمونه ' + '`ك۱۲`' + ' دیگر\n'
  const input = prose.repeat(2000) + '  ~~~\r\n  ك  \r\n~~~'
  let backwardSearches = 0
  const original = String.prototype.lastIndexOf
  t.mock.method(String.prototype, 'lastIndexOf', function (pattern, ...rest) {
    if (this === input && (pattern === '\r' || pattern === '\n')) backwardSearches++
    return original.call(this, pattern, ...rest)
  })
  const shield = protectLiterals(input)
  assert.equal(shield.restore(shield.text), input)
  assert.equal(shield.endsWithFence(shield.text), true)
  assert.equal(backwardSearches, 0)
})

test('fences own zero through three spaces or tabs at a real line start only', () => {
  for (const newline of ['\n', '\r', '\r\n']) for (const indent of ['', ' ', '\t ', '   ', '    ']) {
    const prefix = '«ب»' + newline + indent
    const input = prefix + '~~~lol\n  ك  \n~~~'
    const shield = protectLiterals(input)
    assert.equal(shield.restore(shield.text), input)
    assert.equal(shield.text.includes('lol'), indent.length === 4)
  }
  const adjacent = protectLiterals('«ب»  ~~~no opener\nA')
  assert.equal(adjacent.text.endsWith('~~~no opener\nA'), true)
})
