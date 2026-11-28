// Converts the poem libraries in utenat.config.ts (every library whose works have a
// `format`: Donne, Milton, Blake) into work files in the schema in core/schema.ts:
//
//   node scripts/convert-poems.ts
//
// Word ids come from the committed id map in sources/ids/ and are only ever added to.
// How each source is read, and every change made to one, is in docs/SOURCES.md.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { WorkFile } from '../core/schema.ts'
import utenat from '../utenat.config.ts'
import type { CopyZPick, Fix, IdMap, PoemPick, PoemSection, Removal } from './poems.ts'
import { extractWasteLand, extractWhitman, fixWhitman } from './free-verse.ts'
import type { WhitmanFix } from './free-verse.ts'
import { extractUsfm } from './usfm.ts'
import { buildPoemWork, extractArguments, extractCopyZ, extractGrierson, extractParadiseLost, extractPlainPoem, gutenbergField } from './poems.ts'

interface PoemWorkConfig {
  format: 'grierson' | 'paradise-lost' | 'copy-z' | 'plain' | 'usfm' | 'waste-land' | 'whitman'
  source: string
  slug: string
  title: string
  author: string
  parts: readonly string[]
  poems?: readonly (PoemPick | CopyZPick | { slug: string, title: string, file: string, part: number })[]
  expectLines?: readonly number[]
  /** A book of the Bible: its chapters and verses. */
  expect?: readonly number[]
  removals?: readonly Removal[]
  /** Whitman: corrections to the transcription. */
  fixes?: readonly WhitmanFix[]
  arguments?: { file: string, fixes: readonly Fix[] }
}
interface PoemLibrary { sourceDir: string, outDir: string, license: string, works: readonly PoemWorkConfig[] }

/** The poem libraries: those whose works name a format the poem converter reads. */
export function poemLibraries(): [string, PoemLibrary][] {
  return (Object.entries(utenat.libraries) as [string, { works: readonly object[] }][])
    .filter(([, l]) => l.works.every(w => 'format' in w))
    .map(([id, l]) => [id, l as unknown as PoemLibrary])
}

export const idMapPath = (library: string, slug: string) => `sources/ids/${library}-${slug}.json`

export interface Converted { data: WorkFile, ids: IdMap, changed: boolean, notes: string[] }

/** Converts one work. Reads its committed id map; writes nothing. */
export function convertWork(library: string, slug: string): Converted {
  const lib = Object.fromEntries(poemLibraries())[library]
  const w = lib?.works.find(x => x.slug === slug)
  if (!lib || !w) throw new Error(`No poem work ${library}/${slug} in utenat.config.ts`)
  const file = join(lib.sourceDir, w.source)
  let raw = readFileSync(file, 'utf8')
  let sections: PoemSection[]
  const notes: string[] = []
  let source: { name: string, edition: string, date: string }

  if (w.format === 'grierson') {
    const r = extractGrierson(raw, w.poems as PoemPick[])
    sections = r.sections
    notes.push(...r.warnings)
    source = { name: 'Grierson, The Poems of John Donne (1912), volume 1', edition: 'Gutenberg #48688', date: gutenbergField(raw, 'Release date') }
  }
  else if (w.format === 'paradise-lost') {
    const args = w.arguments ? readFileSync(w.arguments.file, 'utf8') : ''
    sections = extractParadiseLost(raw, w.removals, w.arguments ? extractArguments(args, w.arguments.fixes) : [])
    sections.forEach((s, b) => {
      if (w.expectLines && s.lines.length !== w.expectLines[b]) throw new Error(`Book ${b + 1}: ${s.lines.length} lines, expected ${w.expectLines[b]}`)
    })
    raw += args
    source = { name: 'Paradise Lost, 1674 text, modern spelling; Arguments from an 1890 reprint', edition: 'Gutenberg #26; Wikisource', date: gutenbergField(raw, 'Release date') }
  }
  else if (w.format === 'copy-z') {
    const r = extractCopyZ(raw, w.poems as CopyZPick[])
    sections = r.sections
    notes.push(...r.notes)
    source = { name: 'Songs of Innocence and of Experience, Copy Z (1826)', edition: 'Wikisource transcription', date: '2026-11-28' }
  }
  else if (w.format === 'waste-land') {
    sections = extractWasteLand(raw).sections
    source = { name: 'The Waste Land (1922)', edition: 'Gutenberg #1321', date: gutenbergField(raw, 'Release date') }
  }
  else if (w.format === 'whitman') {
    sections = fixWhitman(extractWhitman(raw, w.poems as PoemPick[]), w.fixes ?? [])
    source = { name: 'Leaves of Grass', edition: 'Gutenberg #1322', date: gutenbergField(raw, 'Release date') }
  }
  else if (w.format === 'usfm') {
    sections = extractUsfm(raw, w.title)
    const got = [sections.length, sections.reduce((n, s) => n + s.lines.length, 0)]
    if (String(got) !== String(w.expect)) throw new Error(`${w.title}: ${got} chapters and verses, expected ${w.expect}`)
    source = { name: 'King James Version (1769 text)', edition: 'eBible.org eng-kjv', date: '2026-11-28' }
  }
  else {
    const picks = w.poems as { slug: string, title: string, file: string, part: number }[]
    const texts = picks.map(p => readFileSync(join(lib.sourceDir, p.file), 'utf8'))
    sections = picks.map((p, k) => extractPlainPoem(texts[k]!, p))
    raw = texts.join('\n')
    source = { name: 'Wikisource transcriptions (docs/SOURCES.md)', edition: 'Wikisource', date: '2026-11-28' }
  }

  const mapFile = idMapPath(library, slug)
  const ids = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')) as IdMap : undefined
  const built = buildPoemWork(sections, {
    raw,
    parts: [...w.parts],
    ids,
    meta: {
      id: `${library}/${slug}`,
      title: w.title,
      author: w.author,
      library,
      kind: 'poem',
      source: { ...source, format: w.format === 'usfm' ? 'usfm' : w.format === 'copy-z' || w.format === 'plain' ? 'wikisource' : 'gutenberg-text', file },
      license: lib.license,
    },
  })
  return { ...built, notes }
}

if (import.meta.main) {
  mkdirSync('sources/ids', { recursive: true })
  for (const [library, lib] of poemLibraries()) {
    for (const w of lib.works) {
      const { data, ids, changed, notes } = convertWork(library, w.slug)
      mkdirSync(lib.outDir, { recursive: true })
      const out = join(lib.outDir, `${w.slug}.json`)
      writeFileSync(out, `${JSON.stringify(data)}\n`)
      if (changed) writeFileSync(idMapPath(library, w.slug), `${JSON.stringify(ids, null, 0).replace(/\],\[/g, '],\n[')}\n`)
      console.log(`${out}: ${data.sections.length} sections, ${data.lines.length} lines${changed ? '; id map updated' : ''}`)
      for (const n of notes) console.log(`  note: ${n}`)
    }
  }
}
