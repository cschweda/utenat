// Reads poems out of Project Gutenberg plain-text editions and builds a work in the
// schema in core/schema.ts. Used by scripts/convert-poems.ts; tested in poems.test.ts.
//
// The rules are the converter's for the plays (docs/SOURCES.md):
//   - The words and punctuation are never changed. Gutenberg marks italics with
//     underscores; those are typography, not text, and are dropped. Line numbers in
//     the right margin are the editor's, not the poet's, and are dropped too (they
//     are checked against the count instead).
//   - A fix to the source is never silent: each is listed in utenat.config.ts with the
//     exact text it removes, and the conversion fails if that text is not where the
//     fix says.
//   - Word ids are minted from each word's place (poem, line, position), so they stay
//     the same on every rebuild of the same text.

import { createHash } from 'node:crypto'
import { tokenizeLine } from '../core/import.ts'
import { SCHEMA_VERSION } from '../core/schema.ts'
import type { DrillUnit, Line, Mark, Section, Speech, TokenKind, WorkFile, WorkMeta } from '../core/schema.ts'

export interface PoemLine {
  text: string
  /** Indentation level: 0 at the poem's margin, 1 for each step in. */
  indent: number
  /** A blank line comes before this one: a new stanza or verse paragraph. */
  stanza: boolean
  /** The editor's number in the right margin, if printed on this line. */
  margin?: number
}

export interface PoemSection {
  /** The URL segment: "1" for a book, "the-flea" for a poem. */
  label: string
  title: string
  /** 1-based index into the work's part titles. */
  part: number
  lines: PoemLine[]
}

const START = /^\*\*\* START OF THE PROJECT GUTENBERG EBOOK/
const END = /^\*\*\* END OF THE PROJECT GUTENBERG EBOOK/

/** The text between Gutenberg's start and end markers, as lines without carriage returns. */
export function gutenbergBody(raw: string): string[] {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  const a = lines.findIndex(l => START.test(l))
  const b = lines.findIndex(l => END.test(l))
  if (a < 0 || b < 0) throw new Error('Not a complete Project Gutenberg text: the start or end marker is missing')
  return lines.slice(a + 1, b)
}

/** Gutenberg's metadata line ("Release date: …"), or "". */
export function gutenbergField(raw: string, field: string): string {
  return new RegExp(`^${field}:\\s*(.+)$`, 'm').exec(raw)?.[1]?.trim() ?? ''
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

export interface Removal {
  /** 1-based book (or poem) number and line number, counted in the source as it stands. */
  section: number
  line: number
  /** The exact text of the line removed. */
  text: string
  why: string
}

/**
 * Paradise Lost from Gutenberg #26: twelve books, each headed "Book I" and so on. A
 * verse paragraph starts on an indented line, as the book prints it.
 */
export function extractParadiseLost(raw: string, removals: readonly Removal[] = []): PoemSection[] {
  const body = gutenbergBody(raw)
  const heads = body.flatMap((l, i) => (/^Book [IVXL]+$/.test(l.trim()) && !/^\s/.test(l) ? [i] : []))
  // The table of contents lists the books too, indented; the headings are not.
  if (heads.length !== 12) throw new Error(`Expected 12 book headings, found ${heads.length}`)
  const end = body.findIndex(l => /^Transcriber/.test(l.trim()))
  return heads.map((h, b) => {
    if (body[h]!.trim() !== `Book ${ROMAN[b]}`) throw new Error(`Book ${b + 1}: heading reads "${body[h]!.trim()}"`)
    const stop = heads[b + 1] ?? (end > 0 ? end : body.length)
    const lines: PoemLine[] = []
    for (const src of body.slice(h + 1, stop)) {
      if (!src.trim()) continue
      const spaces = /^ */.exec(src)![0].length
      lines.push({ text: clean(src), indent: spaces > 0 ? 1 : 0, stanza: false })
    }
    for (const r of removals.filter(x => x.section === b + 1).sort((x, y) => y.line - x.line)) {
      const at = lines[r.line - 1]
      if (at?.text !== r.text) throw new Error(`Book ${b + 1} line ${r.line}: expected "${r.text}" to remove, found "${at?.text}"`)
      lines.splice(r.line - 1, 1)
    }
    return { label: String(b + 1), title: `Book ${ROMAN[b]}`, part: 1, lines }
  })
}

export interface PoemPick {
  slug: string
  title: string
  /** The heading line exactly as the source prints it, flush left ("_The Flea._", "X."). */
  heading: string
  /** Look for the heading only after this flush-left line ("_Holy Sonnets._"). */
  after?: string
  /** 1-based index into the library's parts. */
  part: number
}

/**
 * Poems from Grierson's Donne (Gutenberg #48688). A poem is a flush-left heading, any
 * flush-left subtitle lines, then its lines, indented, until Grierson's notes (indented,
 * in square brackets) or the next flush-left heading.
 */
export function extractGrierson(raw: string, picks: readonly PoemPick[]): { sections: PoemSection[], warnings: string[] } {
  const body = gutenbergBody(raw)
  const warnings: string[] = []
  const flush = (l: string) => l.trim() !== '' && !/^\s/.test(l)
  const sections = picks.map((pick) => {
    let from = 0
    if (pick.after) {
      from = body.findIndex(l => flush(l) && l.trim() === pick.after)
      if (from < 0) throw new Error(`${pick.slug}: "${pick.after}" not found`)
    }
    const h = body.findIndex((l, i) => i > from && flush(l) && l.trim() === pick.heading)
    if (h < 0) throw new Error(`${pick.slug}: heading "${pick.heading}" not found`)

    let i = h + 1
    while (i < body.length && (!body[i]!.trim() || flush(body[i]!))) i++ // subtitles and blank lines
    const raws: { src: string, stanza: boolean }[] = []
    let blank = false
    for (; i < body.length; i++) {
      const src = body[i]!
      if (!src.trim()) {
        blank = true
        continue
      }
      if (flush(src) || src.trim().startsWith('[')) break
      raws.push({ src, stanza: blank && raws.length > 0 })
      blank = false
    }
    if (!raws.length) throw new Error(`${pick.slug}: no lines after "${pick.heading}"`)
    const lead = (s: string) => /^ */.exec(s)![0].length
    const base = Math.min(...raws.map(r => lead(r.src)))
    const lines = raws.map(({ src, stanza }) => {
      const m = /^(.*?\S)\s{3,}(\d+)\s*$/.exec(src)
      const text = clean(m ? m[1]! : src)
      if (/[[\]{}^*<>|]/.test(text)) throw new Error(`${pick.slug}: a line holds editorial markup: "${text}"`)
      return { text, indent: Math.round((lead(src) - base) / 2), stanza, ...(m ? { margin: Number(m[2]) } : {}) }
    })
    lines.forEach((l, k) => {
      if (l.margin !== undefined && l.margin !== k + 1) warnings.push(`${pick.slug}: line ${k + 1} carries the margin number ${l.margin}`)
    })
    return { label: pick.slug, title: pick.title, part: pick.part, lines }
  })
  return { sections, warnings }
}

/** The line as printed: margin and italic underscores gone, runs of spaces kept for the tokenizer to fold. */
function clean(src: string): string {
  return src.trim().replace(/_/g, '')
}

export interface BuildOptions {
  meta: Omit<WorkMeta, 'source'> & { source: Omit<WorkMeta['source'], 'sha256'> }
  /** The source file's bytes, for its hash. */
  raw: string
  parts: string[]
}

/** Builds the work file. Every line is a drill unit; each poem (or book) is one section and one speech. */
export function buildPoemWork(sections: PoemSection[], o: BuildOptions): WorkFile {
  const kind: TokenKind[] = []
  const ids: number[] = []
  const text: string[] = []
  const out = { sections: [] as Section[], lines: [] as Line[], speeches: [] as Speech[], units: [] as DrillUnit[], marks: [] as Mark[] }
  let ftln = 0
  const inPart = new Map<number, number>()
  sections.forEach((sec, s) => {
    const secFrom = kind.length
    sec.lines.forEach((ln, k) => {
      const from = kind.length
      const toks = tokenizeLine(ln.text)
      if (toks.length >= 100) throw new Error(`${sec.label} line ${k + 1}: too many tokens for the id scheme`)
      toks.forEach((t, p) => {
        kind.push(t.kind)
        text.push(t.text)
        ids.push((s + 1) * 1_000_000 + (k + 1) * 100 + p)
      })
      const to = kind.length - 1
      ftln++
      out.lines.push([`${sec.label}.${k + 1}`, ftln, 'v', from, to, 0, 0, 0])
      out.units.push([from, to])
      if (ln.stanza && k > 0) out.marks.push(['stanza', from, from])
      if (ln.indent > 0) out.marks.push([`indent${Math.min(ln.indent, 6)}`, from, to])
    })
    const n = (inPart.get(sec.part) ?? 0) + 1
    inPart.set(sec.part, n)
    out.sections.push([sec.label, sec.part, n, secFrom, kind.length - 1])
    out.speeches.push([0, secFrom, kind.length - 1])
  })
  const delta = ids.map((id, i) => (i === 0 ? id : id - ids[i - 1]!))
  return {
    schema: SCHEMA_VERSION,
    work: { ...o.meta, source: { ...o.meta.source, sha256: createHash('sha256').update(o.raw).digest('hex') } },
    speakers: [['', '']],
    tok: { k: kind.join(''), id: delta, t: text.filter((_, i) => kind[i] !== 's') },
    sections: out.sections,
    sectionTitles: sections.map(s => s.title),
    partTitles: o.parts,
    lines: out.lines,
    speeches: out.speeches,
    stage: [],
    units: out.units,
    marks: out.marks,
    markLabels: {
      stanza: 'A blank line in the source: a new stanza or verse paragraph',
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [`indent${n}`, `Indented ${n} step${n > 1 ? 's' : ''}, as the source prints it`])),
    },
  }
}
