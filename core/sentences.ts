// Splits a run of prose tokens into sentences: the drill unit for prose. Shared by the
// Folger converter and the importer for your own texts, so both split alike.

import type { DrillUnit, TokenKind } from './schema.ts'

const sentenceEnd = /[.?!]$/
const closers = /^[’”'")\]]+$/

/**
 * Sentences in the token indices `idx` (in order; stage directions already left out).
 * A sentence ends at ".", "?", or "!" (with any closing quotes or brackets after it)
 * only where the next word starts with a capital or the run ends, so "What, ho? young
 * man" stays one sentence. `trim` tidies each sentence's ends, or drops it.
 */
export function splitSentences(
  idx: readonly number[],
  kind: readonly TokenKind[],
  text: readonly string[],
  trim: (from: number, to: number) => DrillUnit | null,
): DrillUnit[] {
  const out: DrillUnit[] = []
  let start = -1
  let last = -1
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j]!
    if (kind[i] === 's' && start < 0) continue
    if (start < 0) start = i
    if (kind[i] !== 's') last = i
    if (kind[i] !== 'p' || !sentenceEnd.test(text[i]!)) continue
    let k = j
    while (k + 1 < idx.length && kind[idx[k + 1]!] === 'p' && closers.test(text[idx[k + 1]!]!)) k++
    const nextWord = idx.slice(k + 1).find(n => kind[n] === 'w')
    if (nextWord !== undefined && !/^\p{Lu}/u.test(text[nextWord]!)) continue
    const u = trim(start, idx[k]!)
    if (u) out.push(u)
    start = -1
    j = k
  }
  if (start >= 0) {
    const u = trim(start, last)
    if (u) out.push(u)
  }
  return out
}
