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

const TOKEN_RE = /(\s+|[\u0600-\u06FF\u200C]+|[A-Za-z0-9]+|[^\s\u0600-\u06FF\u200CA-Za-z0-9])/gu

export function tokenizePersian(text: string): string[] {
  if (!text) return []
  return text.match(TOKEN_RE) ?? [text]
}

/**
 * Computes a word-level diff between `before` and `after`.
 * Falls back to a single replace span for very large inputs to keep the UI
 * instantaneously responsive with zero main-thread stalls.
 */
export function computeWordDiff(before: string, after: string): DiffSpan[] {
  if (before === after) {
    return before ? [{ kind: 'equal', text: before }] : []
  }
  const a = tokenizePersian(before)
  const b = tokenizePersian(after)

  if (a.length * b.length > 160_000) {
    return [
      ...(before ? [{ kind: 'delete' as const, text: before }] : []),
      ...(after ? [{ kind: 'insert' as const, text: after }] : []),
    ]
  }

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

  const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (midA[i] === midB[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1]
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
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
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
