// Converts the fetched entries of Schmidt's Shakespeare-Lexicon (sources/perseus, not in the
// repository) into small files by first two letters: libraries/lexicon/<ab>.json.
//
//   node scripts/lexicon.ts        fails unless every entry has been fetched
//   node scripts/lexicon.ts --part convert what there is, to look at (never publish it)

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { lexChunk, lexKey } from '../core/lexicon.ts'
import type { LexEntry } from '../core/lexicon.ts'

const SOURCE = 'sources/perseus/schmidt-1902.jsonl'
const KEYS = 'sources/perseus/schmidt-1902.keys.json'
export const OUT = 'libraries/lexicon'
/** Tags dropped with their contents kept; anything else fails the conversion. */
const KNOWN = new Set(['cit', 'quote', 'bibl', 'emph', 'hi', 'foreign', 'pb', 'orth', 'gap', 'sic', 'corr'])

const text = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

/**
 * Where Perseus gives the citation before over again, after other words of the same sense, it
 * has written it over the line number in the print ("Tp. I, 1, 7" for "37"). The number is
 * lost, so the citation, which is wrong there, becomes [?].
 */
export function markLost(sense: string): string {
  const bibls = [...sense.matchAll(/<bibl [^>]*>([^<]*)<\/bibl>/g)]
  let out = ''
  let at = 0
  bibls.forEach((b, i) => {
    const before = bibls[i - 1]
    const between = before ? sense.slice(before.index + before[0].length, b.index).replace(/<[^>]+>/g, '') : ''
    // A lettered or numbered sense between them may well cite the same place again.
    const lost = before && before[1] === b[1] && !/(?:^|\s|\()[a-z0-9]{1,2}\)/.test(between)
    out += sense.slice(at, b.index) + (lost ? '[?]' : b[0])
    at = b.index + b[0].length
  })
  return out + sense.slice(at)
}

export function convertEntry(xml: string): LexEntry {
  const body = /<entryFree[^>]*>([\s\S]*)<\/entryFree>/.exec(xml)?.[1]
  if (body === undefined) throw new Error('No entry')
  for (const [, t] of body.matchAll(/<([a-zA-Z0-9]+)/g)) if (t !== 'lb' && !KNOWN.has(t!)) throw new Error(`Unknown tag <${t}>`)
  const head = text((/<orth[^>]*>([\s\S]*?)<\/orth>/.exec(body)?.[1] ?? '').replace(/<[^>]+>/g, '')).replace(/[,.;:]+$/, '')
  const senses: string[] = []
  // Perseus gives the entry's citations twice over: a second copy right after the first is dropped.
  const once = body.replace(/(<bibl [^>]*>([^<]*)<\/bibl>(?:<\/cit>)?\.?)(?:\s*<bibl [^>]*>\2<\/bibl>)+/g, '$1')
  for (const part of once.split(/<lb ?\/>/)) {
    const t = text(markLost(part).replace(/<pb[^>]*>/g, '').replace(/<[^>]+>/g, '')).replaceAll('<*>', '[?]')
    if (!t) continue
    // A part that only carries on the one before (a line break in the print) joins it.
    if (senses.length && !/^(?:\(?[a-z0-9]{1,2}\)|[A-Z]?[a-z]*\.? ?\d\))/.test(t)) senses[senses.length - 1] += ` ${t}`
    else senses.push(t)
  }
  return { head, senses }
}

if (import.meta.main) {
  const rows = readFileSync(SOURCE, 'utf8').trim().split('\n').map(l => JSON.parse(l) as { key: string, xml: string })
  const keys = JSON.parse(readFileSync(KEYS, 'utf8')) as Record<string, string[]>
  const want = new Set(Object.values(keys).flat())
  const have = new Set(rows.map(r => r.key))
  const missing = [...want].filter(k => !have.has(k))
  if (missing.length && !process.argv.includes('--part')) throw new Error(`${missing.length} entries are not fetched yet`)
  const chunks = new Map<string, Record<string, LexEntry[]>>()
  const bad: string[] = []
  for (const r of rows) {
    let e: LexEntry
    try {
      e = convertEntry(r.xml)
    }
    catch (x) {
      bad.push(`${r.key}: ${(x as Error).message}`)
      continue
    }
    const k = lexKey(e.head) || lexKey(r.key)
    const c = chunks.get(lexChunk(k)) ?? {}
    ;(c[k] ??= []).push(e)
    chunks.set(lexChunk(k), c)
  }
  const out = process.argv.includes('--part') ? process.argv.at(-1)! : OUT
  mkdirSync(out, { recursive: true })
  // Every chunk is written afresh; the license file stays.
  for (const f of readdirSync(out)) if (f.endsWith('.json')) rmSync(`${out}/${f}`)
  for (const [c, e] of chunks) writeFileSync(`${out}/${c}.json`, `${JSON.stringify(e)}\n`)
  console.log(`${rows.length - bad.length} entries in ${chunks.size} files; ${missing.length} not fetched; ${bad.length} refused`)
  bad.slice(0, 10).forEach(b => console.log('  ', b))
}
