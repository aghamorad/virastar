// Word-level diff engine for Persian prose.
// Tokenizes text into words, punctuation, and whitespace so half-spaces (ZWNJ)
// and RTL punctuation stay intact, then builds compact change hunks for
// inline review with per-hunk accept/reject.

export type DiffTokenKind = 'equal' | 'insert' | 'delete'

export interface DiffSpan {
  kind: DiffTokenKind
  text: string
}

export interface DiffHunk {
  id: number
  kind: 'equal' | 'change'
  before: string
  after: string
}

const TOKEN_RE = /(\s+|[\p{L}\p{M}\p{N}\u200C]+|[^\s])/gu

export function tokenizePersian(text: string): string[] {
  if (!text) return []
  return text.match(TOKEN_RE) ?? [text]
}

/**
 * Computes a word-level diff between `before` and `after`.
 * Falls back to a single replace span for very large inputs to keep the UI
 * bounded in memory; shared leading and trailing context remains reviewable.
 */
export function computeWordDiff(before: string, after: string): DiffSpan[] {
  if (before === after) {
    return before ? [{ kind: 'equal', text: before }] : []
  }
  // Detach common source slices only at known token boundaries. Do not
  // materialize token arrays, or a chain of tiny strings, for unchanged pages.
  // Never let suffix matching consume a code unit already matched by prefix:
  // repeated tokens must keep the original prefix-first tie breaking.
  // With no whitespace there is no interior space boundary to detach.
  if (!/\s/.test(before)) return diffMiddle(before, after)
  const length = Math.min(before.length, after.length)
  let prefix = 0
  while (prefix < length && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix++
  let suffix = 0
  while (suffix < length - prefix &&
         before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)) suffix++
  prefix = detachableContext(before, after, prefix, false)
  suffix = detachableContext(before, after, suffix, true)
  const spans = diffMiddle(before.slice(prefix, before.length - suffix), after.slice(prefix, after.length - suffix))
  if (prefix) {
    const text = before.slice(0, prefix)
    if (spans[0]?.kind === 'equal') spans[0].text = text + spans[0].text
    else spans.unshift({kind: 'equal', text})
  }
  if (suffix) {
    const text = before.slice(before.length - suffix)
    const last = spans[spans.length - 1]
    if (last?.kind === 'equal') last.text += text
    else spans.push({kind: 'equal', text})
  }
  return spans
}

// Whitespace transitions are boundaries for every token class, including
// surrogate pairs, combining marks, numerals and Persian half-spaces.
function spaceBoundary(text: string, index: number): boolean {
  return index === 0 || index === text.length || /\s/.test(text[index - 1]) !== /\s/.test(text[index])
}

// If a common edge ends inside a long run (e.g. a pasted identifier),
// leave it to the full tokenizer instead of walking the run twice. This
// lookaround bounds only the shortcut, never the text or the review.
function detachableContext(before: string, after: string, common: number, atEnd: boolean): number {
  const minimum = Math.max(0, common - 64)
  for (let count = common; count > minimum; count--) {
    if (spaceBoundary(before, atEnd ? before.length - count : count) &&
        spaceBoundary(after, atEnd ? after.length - count : count)) return count
  }
  return 0
}

function diffMiddle(before: string, after: string): DiffSpan[] {
  const a = tokenizePersian(before)
  const b = tokenizePersian(after)

  // Trim shared prefix and suffix first for speed and clean boundaries.
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }

  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  const m = midA.length
  const n = midB.length

  // Bound the *changed middle*, not the whole document. For independent
  // edits surrounded by thousands of identical words preserve review context.
  if (!m || !n || m * n > 160_000) {
    const pieces: DiffSpan[] = [
      {kind:'equal',text:a.slice(0,start).join('')},
      {kind:'delete',text:midA.join('')},
      {kind:'insert',text:midB.join('')},
      {kind:'equal',text:a.slice(endA).join('')},
    ]
    return pieces.filter(p => p.text.length > 0)
  }

  // One bounded allocation also handles very uneven insert/delete lengths.
  const stride = n + 1
  const dp = new Uint32Array((m + 1) * stride)
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (midA[i] === midB[j]) {
        dp[i * stride + j] = dp[(i + 1) * stride + j + 1] + 1
      } else {
        dp[i * stride + j] = dp[(i + 1) * stride + j] >= dp[i * stride + j + 1] ? dp[(i + 1) * stride + j] : dp[i * stride + j + 1]
      }
    }
  }

  const spans: DiffSpan[] = []
  const push = (kind: DiffTokenKind, text: string) => {
    if (!text) return
    const prev = spans[spans.length - 1]
    if (prev && prev.kind === kind) {
      prev.text += text
    } else {
      spans.push({ kind, text })
    }
  }

  for (let k = 0; k < start; k++) push('equal', a[k])

  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (midA[i] === midB[j]) {
      push('equal', midA[i])
      i++
      j++
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
      push('delete', midA[i])
      i++
    } else {
      push('insert', midB[j])
      j++
    }
  }
  while (i < m) push('delete', midA[i++])
  while (j < n) push('insert', midB[j++])

  for (let k = endA; k < a.length; k++) push('equal', a[k])
  return spans
}

/**
 * Groups consecutive delete/insert spans into reviewable hunks so users can
 * accept or reject each change individually without corrupting spacing.
 */
export function buildDiffHunks(before: string, after: string): DiffHunk[] {
  const spans = computeWordDiff(before, after)
  const hunks: DiffHunk[] = []
  let nextId = 1

  for (let i = 0; i < spans.length; i++) {
    const cur = spans[i]
    if (cur.kind === 'equal') {
      hunks.push({ id: nextId++, kind: 'equal', before: cur.text, after: cur.text })
      continue
    }
    let delText = ''
    let insText = ''
    while (i < spans.length && spans[i].kind !== 'equal') {
      if (spans[i].kind === 'delete') delText += spans[i].text
      else insText += spans[i].text
      i++
    }
    i--
    hunks.push({ id: nextId++, kind: 'change', before: delText, after: insText })
  }
  return hunks
}

/** Reconstructs the text with rejected hunk IDs reverted to `before`. */
export function applyHunkChoices(hunks: DiffHunk[], rejectedIds: ReadonlySet<number>): string {
  return hunks
    .map((h) => (h.kind === 'equal' || rejectedIds.has(h.id) ? h.before : h.after))
    .join('')
}

/** Returns the number of substantive change hunks. */
export function countChanges(hunks: DiffHunk[]): number {
  return hunks.filter((h) => h.kind === 'change').length
}
