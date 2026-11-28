// One-time, resumable fetch of Alexander Schmidt's Shakespeare Lexicon (3rd ed., 1902)
// from the Perseus Digital Library, entry by entry, because its bulk downloads are broken
// (docs/SOURCES.md, section 8). Polite: one request every DELAY ms, an identifying user
// agent, backing off on 429 and 5xx. Writes sources/perseus/schmidt-1902.jsonl, one
// {"key", "letter", "xml"} per line, exactly as Perseus serves each entry.
//
//   node scripts/fetch-schmidt.ts keys [A-Z…]   discover entry keys, letter by letter
//   node scripts/fetch-schmidt.ts entries        fetch every entry not yet fetched
//   node scripts/fetch-schmidt.ts status         how far it has got
//
// The text is in the public domain; Perseus's digital edition is licensed CC BY-SA 3.0.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'

const DOC = 'Perseus:text:1999.03.0079'
const BASE = 'https://www.perseus.tufts.edu/hopper'
const UA = 'utenat-source-fetch/1.0 (one-time fetch of Schmidt\'s Shakespeare Lexicon for a free, open-source memorizing app; https://github.com/cschweda/utenat)'
const DELAY = 1500
const KEYS = 'sources/perseus/schmidt-1902.keys.json'
const OUT = 'sources/perseus/schmidt-1902.jsonl'
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
let last = 0
async function get(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const wait = last + DELAY - Date.now()
    if (wait > 0) await sleep(wait)
    last = Date.now()
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } })
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`)
      if (!res.ok) throw new Error(`HTTP ${res.status} (not retried)`)
      return await res.text()
    }
    catch (e) {
      if (String(e).includes('not retried') || attempt >= 6) throw e
      const back = Math.min(300_000, 5_000 * 2 ** attempt)
      console.log(`  ${String(e)}; waiting ${back / 1000}s`)
      await sleep(back)
    }
  }
}

const enc = (s: string) => encodeURIComponent(s).replace(/%20/g, '+')
/** Entry keys of `letter` linked from a page, in page order (links run letter, entry group, entry). */
function keysOn(html: string, letter: string): string[] {
  const re = new RegExp(`alphabetic\\+letter%3D${letter}%3Aentry\\+group%3D\\d+%3Aentry%3D([^"'&<> ]+)`, 'g')
  const out: string[] = []
  for (const m of html.matchAll(re)) {
    const k = decodeURIComponent(m[1]!.replace(/\+/g, ' '))
    if (!out.includes(k)) out.push(k)
  }
  return out
}
/** The entry groups a letter's page links to (the letter is split into numbered groups). */
function groupsOn(html: string, letter: string): number[] {
  const re = new RegExp(`alphabetic\\+letter%3D${letter}%3Aentry\\+group%3D(\\d+)`, 'g')
  return [...new Set([...html.matchAll(re)].map(m => Number(m[1])))].sort((a, b) => a - b)
}

async function discover(letters: string[]) {
  const all = existsSync(KEYS) ? JSON.parse(readFileSync(KEYS, 'utf8')) as Record<string, string[]> : {}
  for (const L of letters) {
    if (all[L]?.length) continue
    const first = await get(`${BASE}/text?doc=${enc(`${DOC}:alphabetic letter=${L}`)}`)
    const groups = groupsOn(first, L)
    const seen: string[] = []
    for (const g of groups.length ? groups : [1]) {
      const html = g === 1 && groups.length <= 1 ? first : await get(`${BASE}/text?doc=${enc(`${DOC}:alphabetic letter=${L}:entry group=${g}`)}`)
      for (const k of keysOn(html, L)) if (!seen.includes(k)) seen.push(k)
    }
    all[L] = seen
    writeFileSync(KEYS, JSON.stringify(all, null, 1))
    console.log(`${L}: ${groups.length} groups, ${seen.length} entries`)
  }
}

async function entries() {
  const all = JSON.parse(readFileSync(KEYS, 'utf8')) as Record<string, string[]>
  const done = new Set(existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map(l => (JSON.parse(l) as { key: string }).key) : [])
  let n = 0
  for (const L of LETTERS) {
    for (const key of all[L] ?? []) {
      if (done.has(key)) continue
      const xml = await get(`${BASE}/xmlchunk?doc=${enc(`${DOC}:entry=${key}`)}`)
      appendFileSync(OUT, `${JSON.stringify({ key, letter: L, xml })}\n`)
      done.add(key)
      if (++n % 100 === 0) console.log(`${new Date().toISOString()} ${done.size} entries fetched (now at ${key})`)
    }
  }
  console.log(`Done: ${done.size} entries`)
}

const [cmd, ...rest] = process.argv.slice(2)
if (cmd === 'keys') await discover(rest.length ? rest : LETTERS)
else if (cmd === 'entries') await entries()
else if (cmd === 'status') {
  const all = existsSync(KEYS) ? JSON.parse(readFileSync(KEYS, 'utf8')) as Record<string, string[]> : {}
  const total = Object.values(all).reduce((n, k) => n + k.length, 0)
  const got = existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).length : 0
  console.log(`keys: ${total} over ${Object.keys(all).length} letters; entries fetched: ${got}`)
}
else console.log('Usage: node scripts/fetch-schmidt.ts keys [letters…] | entries | status')
