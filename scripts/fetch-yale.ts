// One-time, resumable fetch of the Yale Shakespeare volumes from Wikisource, page by page
// as wikitext, for their glosses and notes (docs/SOURCES.md, section 12). One request every
// DELAY ms, backing off when asked to. Writes sources/yale/<slug>.json. Run again to resume.
//
//   node scripts/fetch-yale.ts            fetch what is missing
//   node scripts/fetch-yale.ts status     how far it has got

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { yaleVolumes } from './yale-volumes.ts'

const UA = 'source-fetch/1.0 (one-time, rate-limited fetch)'
const DELAY = 3500
const BATCH = 10
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export interface YaleSource { index: string, last: number, pages: Record<string, { rev: number, text: string } | null> }

async function api(params: Record<string, string>): Promise<Record<string, never>> {
  const url = `https://en.wikisource.org/w/api.php?${new URLSearchParams({ ...params, format: 'json', formatversion: '2', maxlag: '5' })}`
  for (let attempt = 0; attempt < 8; attempt++) {
    await sleep(attempt ? DELAY * 2 ** attempt : DELAY)
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } })
      const t = await r.text()
      if (r.ok && t.startsWith('{')) {
        const j = JSON.parse(t)
        if (!j.error) return j
      }
      const wait = Number(r.headers.get('retry-after'))
      if (wait > 0) await sleep(Math.min(wait, 600) * 1000)
    }
    catch { /* tried again below */ }
  }
  throw new Error('Wikisource kept refusing; run again later to resume')
}

const file = (slug: string) => `sources/yale/${slug}.json`
const load = (slug: string, index: string): YaleSource => (existsSync(file(slug)) ? JSON.parse(readFileSync(file(slug), 'utf8')) : { index, last: 0, pages: {} })

if (process.argv[2] === 'status') {
  let done = 0
  for (const v of yaleVolumes) {
    const s = load(v.slug, v.index)
    if (s.last && Object.keys(s.pages).length >= s.last) done++
  }
  console.log(`${done} of ${yaleVolumes.length} volumes complete`)
}
else {
  for (const v of yaleVolumes) {
    const s = load(v.slug, v.index)
    if (!s.last) {
      const d = await api({ action: 'query', titles: `File:${v.index}`, prop: 'imageinfo', iiprop: 'size' }) as unknown as { query: { pages: { imageinfo?: { pagecount?: number }[] }[] } }
      s.last = d.query.pages[0]?.imageinfo?.[0]?.pagecount ?? 0
      if (!s.last) throw new Error(`${v.index}: no page count`)
    }
    const missing = () => Array.from({ length: s.last }, (_, i) => String(i + 1)).filter(n => !(n in s.pages))
    for (let want = missing(); want.length; want = missing()) {
      const batch = want.slice(0, BATCH)
      const d = await api({ action: 'query', titles: batch.map(n => `Page:${v.index}/${n}`).join('|'), prop: 'revisions', rvprop: 'content|ids', rvslots: 'main' }) as unknown as { query: { pages: { title: string, missing?: boolean, revisions?: { revid: number, slots: { main: { content: string } } }[] }[] } }
      let got = 0
      for (const p of d.query.pages) {
        const n = p.title.split('/').pop()!
        const r = p.revisions?.[0]
        // A page with no revision in the answer may only have been cut off: asked for again.
        if (r) s.pages[n] = { rev: r.revid, text: r.slots.main.content }
        else if (p.missing) s.pages[n] = null
        else continue
        got++
      }
      if (!got) throw new Error(`${v.slug}: pages ${batch.join(', ')} came back empty`)
      writeFileSync(file(v.slug), `${JSON.stringify(s)}\n`)
    }
    console.log(`${new Date().toISOString()} ${v.slug}: ${s.last} pages`)
  }
}
