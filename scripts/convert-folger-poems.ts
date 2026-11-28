// Converts Folger's XML of Shakespeare's poems (the sonnets, Venus and Adonis, Lucrece,
// The Phoenix and Turtle) into the schema in core/schema.ts:
//
//   node scripts/convert-folger-poems.ts
//
// The poems are encoded unlike the plays: no acts or speeches, a <milestone unit="line">
// per verse line, and prose front matter broken by <lb/>. Word ids are Folger's own.
// See docs/SOURCES.md, section 9.

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SCHEMA_VERSION } from '../core/schema.ts'
import type { DrillUnit, Line, Mark, Section, Speech, TokenKind, WorkFile } from '../core/schema.ts'
import { splitSentences } from '../core/sentences.ts'
import utenat from '../utenat.config.ts'
import { find, parseXml, textOf } from './xml.ts'
import type { XmlElement } from './xml.ts'

const lib = utenat.libraries.shakespeare
/** Source file → its entry in utenat.config.ts. */
export const poems: Record<string, { slug: string, title: string }> = Object.fromEntries(lib.works.filter(w => 'kind' in w).map(w => [w.source, w]))

const KINDS: Record<string, TokenKind> = { w: 'w', pc: 'p', c: 's' }
const PREFIX: Record<TokenKind, string> = { w: 'w', p: 'p', s: 'c' }
/** Headings are the section's title; a <note> is the editors'; <trailer> is the printer's FINIS or the name. */
const notText = new Set(['head', 'note', 'trailer', 'fw', 'label'])
const blocks = new Set(['ab', 'salute', 'signed', 'closer', 'opener', 'epigraph'])

export function convertFolgerPoem(xml: string, o: { file: string, sha256: string, slug: string, title: string }): WorkFile {
  const root = parseXml(xml)
  const body = find(root, 'body')
  if (!body) throw new Error(`${o.file}: no <body>`)
  const kind: TokenKind[] = []
  const num: number[] = []
  const text: string[] = []
  const sections: Section[] = []
  const sectionTitles: string[] = []
  const partTitles: string[] = []
  const lines: Line[] = []
  const units: DrillUnit[] = []
  const speeches: Speech[] = []
  const marks: Mark[] = []

  // The section, line, and stanza being read.
  let start = -1
  let label = ''
  let verse = false
  let from = -1
  let count = 0
  let stanza = false
  let opensStanza = false

  const closeLine = () => {
    let a = from
    let b = kind.length - 1
    from = -1
    if (a < 0) return
    while (a <= b && kind[a] === 's') a++
    while (b >= a && kind[b] === 's') b--
    if (a > b) return
    if (opensStanza && count > 0) marks.push(['stanza', a, a])
    opensStanza = false
    lines.push([`${label}.${++count}`, lines.length + 1, verse ? 'v' : 'p', a, b, 0, 0, 0])
    if (verse) units.push([a, b])
  }
  const closeSection = () => {
    closeLine()
    if (start < 0 || start >= kind.length) return
    const end = kind.length - 1
    sections[sections.length - 1]!.splice(3, 2, start, end)
    speeches.push([0, start, end])
    if (!verse) {
      const idx = Array.from({ length: end - start + 1 }, (_, i) => start + i)
      units.push(...splitSentences(idx, kind, text, (a, b) => {
        while (a <= b && kind[a] === 's') a++
        while (b >= a && kind[b] === 's') b--
        return a <= b ? [a, b] : null
      }))
    }
    start = -1
  }
  const open = (l: string, title: string, part: string, isVerse: boolean) => {
    closeSection()
    if (!partTitles.includes(part)) partTitles.push(part)
    sections.push([l, partTitles.indexOf(part) + 1, sections.length + 1, 0, 0])
    sectionTitles.push(title)
    start = kind.length
    label = l
    verse = isVerse
    count = 0
    from = -1
    opensStanza = false
  }

  const walk = (el: XmlElement) => {
    for (const c of el.children) {
      if (typeof c === 'string') continue
      const k = KINDS[c.name]
      if (k) {
        const t = textOf(c)
        if (t === '') continue
        if (k === 's' && t !== ' ') throw new Error(`${o.file}: space token ${c.attrs['xml:id']} holds ${JSON.stringify(t)}`)
        const id = c.attrs['xml:id']
        if (!id || id[0] !== PREFIX[k]) throw new Error(`${o.file}: unexpected id ${id} on <${c.name}>`)
        if (start < 0) throw new Error(`${o.file}: ${id} is outside every section`)
        if (from < 0) {
          if (verse && k !== 's') throw new Error(`${o.file}: ${id} is outside every line`)
          from = kind.length
        }
        kind.push(k)
        num.push(Number(id.slice(1)))
        text.push(t)
        continue
      }
      if (c.name === 'milestone') {
        if (c.attrs.unit === 'stanza') stanza = true
        else if (c.attrs.unit === 'line') {
          closeLine()
          from = kind.length
          // A stanza marker comes just before its first line's marker.
          opensStanza = stanza
          stanza = false
        }
        continue
      }
      if (c.name === 'app') {
        // Only a reading marked #lemma is the current text.
        for (const r of c.children) if (typeof r !== 'string' && (r.attrs.wit ?? '').split(/\s+/).includes('#lemma')) walk(r)
        continue
      }
      // The Phoenix and Turtle's "Threnos" heads the rest of the poem: a section of its own.
      if (c.name === 'label') {
        const title = textOf(c).trim()
        open(title.toLowerCase(), title, partTitles.at(-1)!, true)
        continue
      }
      if (notText.has(c.name)) continue
      if (c.name === 'div2') {
        const n = c.attrs.n!
        const pilgrim = /^\[(\d+)\]$/.exec(n)
        if (pilgrim) open(`${pilgrim[1]}-pilgrim`, `Sonnet ${pilgrim[1]} (1599)`, 'From The Passionate Pilgrim', true)
        else open(n, `Sonnet ${n}`, 'The Sonnets', true)
        walk(c)
        continue
      }
      if (c.name === 'div1') {
        const type = c.attrs.type
        const hasSections = c.children.some(x => typeof x !== 'string' && x.name === 'div2')
        if (type) open(type, type[0]!.toUpperCase() + type.slice(1), 'Before the poem', false)
        else if (!hasSections) open(o.slug, o.title, 'The poem', true)
        walk(c)
        continue
      }
      // Prose front matter: a printed line ends at <lb/> and at the end of a block.
      if (c.name === 'lb') {
        if (!verse) closeLine()
        continue
      }
      if (!verse && blocks.has(c.name)) closeLine()
      walk(c)
      if (!verse && blocks.has(c.name)) closeLine()
    }
  }
  walk(body)
  closeSection()

  const publication = find(root, 'publicationStmt')
  return {
    schema: SCHEMA_VERSION,
    work: {
      id: `shakespeare/${o.slug}`, title: o.title, author: 'William Shakespeare', library: 'shakespeare', kind: 'poem',
      source: { name: 'Folger Digital Texts', format: 'folger-xml', file: o.file, edition: find(root, 'edition')?.attrs.n ?? '', date: publication ? textOf(find(publication, 'date')!).trim() : '', sha256: o.sha256 },
      license: lib.license,
    },
    speakers: [['', '']],
    tok: { k: kind.join(''), id: num.map((n, i) => (i === 0 ? n : n - num[i - 1]!)), t: text.filter((_, i) => kind[i] !== 's') },
    sections, sectionTitles, partTitles, lines, speeches, stage: [], units, marks, markLabels: {},
  }
}

export function convertPoemFile(file: string): WorkFile {
  const buf = readFileSync(join(lib.sourceDir, file))
  const w = poems[file]
  if (!w) throw new Error(`No entry for ${file} in utenat.config.ts`)
  return convertFolgerPoem(buf.toString('utf8'), { file, sha256: createHash('sha256').update(buf).digest('hex'), slug: w.slug, title: w.title })
}

if (import.meta.main) {
  for (const file of Object.keys(poems)) {
    const data = convertPoemFile(file)
    writeFileSync(join(lib.outDir, `${poems[file]!.slug}.json`), `${JSON.stringify(data)}\n`)
    console.log(`${poems[file]!.slug}: ${data.sections.length} sections, ${data.lines.length} lines, ${data.units.length} drill units`)
  }
}
