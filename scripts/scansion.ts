// Writes the suggested stress marks for every verse line of every bundled work, beside
// it: libraries/<library>/<work>.scansion.json (core/scansion.ts; CMUdict in
// sources/cmudict, BSD license). Each line is keyed by its first word's id, so the marks
// survive a rebuild of the text. Prose has no marks.
//
//   node scripts/scansion.ts          (pnpm scansion; a test fails if a file is stale)

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { lineWords, packMarks, parseCmudict, scanLine } from '../core/scansion.ts'
import { loadWork } from '../core/work.ts'
import type { Work } from '../core/work.ts'
import utenat from '../utenat.config.ts'

export const METHOD = 'cmudict-meter-2'

export interface ScansionFile {
  schema: 1
  work: string
  method: string
  /** First word id of a verse line → its marks, packed (core/scansion.ts). */
  lines: Record<string, string>
}


export function scanWork(work: Work, dict = loadDict()): ScansionFile {
  const lines: Record<string, string> = {}
  work.file.lines.forEach((l, k) => {
    if (l[2] === 'p') return
    const words = lineWords(work, k)
    if (!words.length) return
    lines[work.tokens.id[words[0]!]!] = packMarks(scanLine(dict, words.map(i => work.tokens.text[i]!)))
  })
  return { schema: 1, work: work.file.work.id, method: METHOD, lines }
}

let dictCache: ReturnType<typeof parseCmudict> | undefined
export function loadDict() {
  return (dictCache ??= parseCmudict(readFileSync('sources/cmudict/cmudict.dict', 'utf8')))
}

/** Every bundled work, as [library, outDir, slug]. */
export function bundled(): [string, string, string][] {
  return Object.entries(utenat.libraries).filter(([, l]) => !('prose' in l) && !('unmetered' in l)).flatMap(([lib, l]) => (l.works as readonly { slug: string }[]).map(w => [lib, l.outDir, w.slug] as [string, string, string]))
}

if (import.meta.main) {
  for (const [lib, dir, slug] of bundled()) {
    const work = loadWork(JSON.parse(readFileSync(join(dir, `${slug}.json`), 'utf8')))
    const file = scanWork(work)
    writeFileSync(join(dir, `${slug}.scansion.json`), `${JSON.stringify(file)}\n`)
    console.log(`${lib}/${slug}: ${Object.keys(file.lines).length} verse lines`)
  }
}
