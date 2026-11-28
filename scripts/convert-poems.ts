// Converts the poem libraries in utenat.config.ts (Donne, Milton) from their Project
// Gutenberg plain-text sources into work files in the schema in core/schema.ts:
//
//   node scripts/convert-poems.ts
//
// How the sources are read, and every change made to them, is in docs/SOURCES.md.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { WorkFile } from '../core/schema.ts'
import utenat from '../utenat.config.ts'
import { buildPoemWork, extractGrierson, extractParadiseLost, gutenbergField } from './poems.ts'

export function convertDonne(): { data: WorkFile, warnings: string[] } {
  const lib = utenat.libraries.donne
  const w = lib.works[0]
  const file = join(lib.sourceDir, w.source)
  const raw = readFileSync(file, 'utf8')
  const { sections, warnings } = extractGrierson(raw, w.poems)
  const data = buildPoemWork(sections, {
    raw,
    parts: [...lib.parts],
    meta: {
      id: `donne/${w.slug}`,
      title: w.title,
      author: w.author,
      library: 'donne',
      kind: 'poem',
      source: { name: 'Grierson, The Poems of John Donne (1912), volume 1', format: 'gutenberg-text', file, edition: 'Gutenberg #48688', date: gutenbergField(raw, 'Release date') },
      license: lib.license,
    },
  })
  return { data, warnings }
}

export function convertParadiseLost(): { data: WorkFile, warnings: string[] } {
  const lib = utenat.libraries.milton
  const w = lib.works[0]
  const file = join(lib.sourceDir, w.source)
  const raw = readFileSync(file, 'utf8')
  const sections = extractParadiseLost(raw, w.removals)
  sections.forEach((s, b) => {
    if (s.lines.length !== w.expectLines[b]) throw new Error(`Book ${b + 1}: ${s.lines.length} lines, expected ${w.expectLines[b]}`)
  })
  const data = buildPoemWork(sections, {
    raw,
    parts: [...lib.parts],
    meta: {
      id: `milton/${w.slug}`,
      title: w.title,
      author: w.author,
      library: 'milton',
      kind: 'poem',
      source: { name: 'Paradise Lost, 1674 text, modern spelling', format: 'gutenberg-text', file, edition: 'Gutenberg #26', date: gutenbergField(raw, 'Release date') },
      license: lib.license,
    },
  })
  return { data, warnings: [] }
}

if (import.meta.main) {
  for (const [lib, convert] of [[utenat.libraries.donne, convertDonne], [utenat.libraries.milton, convertParadiseLost]] as const) {
    const { data, warnings } = convert()
    mkdirSync(lib.outDir, { recursive: true })
    const out = join(lib.outDir, `${lib.works[0].slug}.json`)
    writeFileSync(out, `${JSON.stringify(data)}\n`)
    console.log(`${out}: ${data.sections.length} sections, ${data.lines.length} lines, ${data.tok.t.length} tokens`)
    for (const w of warnings) console.log(`  note: ${w}`)
  }
}
