// Literal source excerpts and machine-readable strings are not editable prose.
// Shield them from deterministic rules, not from the author's review diff.
// The placeholders are generated per input and never exposed in the result.

function inlineEnd(text: string, from: number, run: string): number {
  const ticks = /`+/g
  ticks.lastIndex = from + run.length
  for (let match: RegExpExecArray | null; (match = ticks.exec(text));) {
    if (match[0].length === run.length) return ticks.lastIndex
  }
  // An incomplete code span in a draft is still literal up to the line end.
  const lineEnd = text.slice(from).search(/[\r\n]/)
  return lineEnd < 0 ? text.length : from + lineEnd
}

function quoteEnd(text: string, from: number): number {
  const marks = /[«»]|`+/g
  marks.lastIndex = from + 1
  let depth = 1
  for (let match: RegExpExecArray | null; (match = marks.exec(text));) {
    if (match[0] === '«') depth++
    else if (match[0] === '»') {
      if (--depth === 0) return marks.lastIndex
    } else marks.lastIndex = inlineEnd(text, match.index, match[0])
  }
  // An unmatched opening quote is probably an excerpt still being typed.
  return text.length
}

// A fence may own at most three indentation characters. Inspect those
// neighbours only; searching for both LF and CR from every inline span
// rescans the whole prefix in an ordinary LF-only document.
function fenceStart(text: string, pos: number, cursor: number): number | undefined {
  let i = pos
  while (pos - i < 3 && i > cursor && (text[i - 1] === ' ' || text[i - 1] === '\t')) i--
  if (i === 0 || text[i - 1] === '\n' || text[i - 1] === '\r') return i
  return undefined
}

function fenceEnd(text: string, from: number, run: string): number {
  const close = new RegExp(`^[ \\t]{0,3}${run[0]}{${run.length},}[ \\t]*(?=\\r?$)`, 'gm')
  close.lastIndex = from + run.length
  return close.exec(text) ? close.lastIndex : text.length
}

export function protectLiterals(input: string) {
  let serial = 0
  let prefix = `\uE000VIRASTAR_LITERAL_${serial}_`
  while (input.includes(prefix)) prefix = `\uE000VIRASTAR_LITERAL_${++serial}_`
  const marker = (id: number) => `${prefix}${id}\uE001`
  const markerPattern = new RegExp(`${prefix}(\\d+)\uE001`, 'g')
  const values: string[] = []
  const parts: string[] = []
  const trigger = /«|`+|~{3,}|(?:https?:\/\/|ftp:\/\/|file:\/\/|mailto:|www\.)/gi
  let cursor = 0
  for (let match: RegExpExecArray | null; (match = trigger.exec(input));) {
    let start = match.index
    const run = match[0]
    let end: number
    if (run === '«') end = quoteEnd(input, start)
    else if (run[0] === '`' || run[0] === '~') {
      const line = run.length >= 3 ? fenceStart(input, start, cursor) : undefined
      if (line !== undefined) {
        start = line
        end = fenceEnd(input, match.index, run)
      } else if (run[0] === '`') end = inlineEnd(input, start, run)
      else continue
    } else {
      // A URL's Unicode path, percent escapes, query and fragment are data.
      // Keep ambiguous terminal punctuation too rather than silently alter it.
      const tail = input.slice(start).match(/^[^\s<>«»"'\x60]+/u)
      end = start + (tail?.[0].length ?? run.length)
    }
    parts.push(input.slice(cursor, start), marker(values.length))
    values.push(input.slice(start, end))
    cursor = end
    trigger.lastIndex = end
  }
  parts.push(input.slice(cursor))
  return {
    text: parts.join(''),
    endsWithLiteral: (text: string) =>
      text.endsWith('\uE001') &&
      values.some((_, i) => text.endsWith(marker(i))),
    startsWithFence: (text: string) =>
      values.length > 0 && text.startsWith(marker(0)) &&
      /^[ \t]*(?:`{3,}|~{3,})/.test(values[0]),
    endsWithFence: (text: string) => {
      const i = values.findIndex((_, id) => text.endsWith(marker(id)))
      return i >= 0 && /^[ \t]*(?:`{3,}|~{3,})/.test(values[i])
    },
    restore: (text: string) => text.replace(markerPattern, (token, id) => values[Number(id)] ?? token),
  }
}
