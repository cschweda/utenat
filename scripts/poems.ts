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
//   - Word ids are minted once, in steps of 10, and kept in an id map committed beside
//     the sources (sources/ids/). A rebuild reuses each line's ids by matching its
//     text; only a line that is new or changed gets new ones, so ids never move.

import { createHash } from 'node:crypto'
import { tokenizeLine } from '../core/import.ts'
import { SCHEMA_VERSION } from '../core/schema.ts'
import type { DrillUnit, Line, Mark, Section, Speech, StageDirection, TokenKind, WorkFile, WorkMeta } from '../core/schema.ts'

export interface Heading { text: string, added: [number, number][] }

export interface PoemLine {
  text: string
  /** Indentation level: 0 at the poem's margin, 1 for each step in. */
  indent: number
  /** A blank line comes before this one: a new stanza or verse paragraph. */
  stanza: boolean
  /** Words the translators added, printed in italics, as [from, to) character ranges of `text`. */
  added?: [number, number][]
  /** A heading printed before this line: shown, never spoken or drilled (a psalm's title). */
  before?: Heading
  /** The editor's number in the right margin, if printed on this line. */
  margin?: number
}

export interface PoemSection {
  /** The URL segment: "1" for a book, "the-flea" for a poem. */
  label: string
  title: string
  /** 1-based index into the work's part titles. */
  part: number
  /** The number of the section's first line, when lines are numbered through the whole work (default 1). */
  first?: number
  lines: PoemLine[]
  /** A note printed after the last line: shown, never spoken or drilled (an epistle's closing note). */
  after?: Heading
  /** Prose before the first line, shown but never spoken, prompted, or counted: Paradise Lost's Arguments. */
  preface?: { heading: string, text: string }
}

/** A correction to a source, with the exact text it replaces. Applied only if that text occurs exactly once. */
export interface Fix {
  section: number
  from: string
  to: string
  why: string
}

/**
 * The Arguments to Paradise Lost (sources/wikisource/paradise-lost-1890-arguments.txt):
 * "# Book N" lines, each followed by one paragraph. Fixes are applied here, never in the file.
 */
export function extractArguments(raw: string, fixes: readonly Fix[] = []): string[] {
  const out: string[] = []
  let book = 0
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    const m = /^# Book (\d+)\b/.exec(line)
    if (m) {
      book = Number(m[1])
      if (book !== out.length + 1) throw new Error(`Arguments: Book ${book} out of order`)
      out.push('')
      continue
    }
    if (!book || line.startsWith('#') || !line.trim()) continue
    out[book - 1] = (out[book - 1] ? `${out[book - 1]} ` : '') + line.trim()
  }
  for (const f of fixes) {
    const t = out[f.section - 1] ?? ''
    const n = t.split(f.from).length - 1
    if (n !== 1) throw new Error(`Argument ${f.section}: "${f.from}" occurs ${n} times; the fix needs exactly one`)
    out[f.section - 1] = t.replace(f.from, f.to)
  }
  return out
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
export function extractParadiseLost(raw: string, removals: readonly Removal[] = [], args: readonly string[] = []): PoemSection[] {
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
    const argument = args[b]
    return { label: String(b + 1), title: `Book ${ROMAN[b]}`, part: 1, lines, ...(argument ? { preface: { heading: 'The Argument', text: argument } } : {}) }
  })
}

/** Wiki markup that is layout, not text: what extractCopyZ removes. Anything else fails the conversion. */
const COPYZ_DROP = [
  /^\s*\[\[File:[^\]]*\]\]\s*$/,
  /^\s*\{\{(AuxBox|AuxTOC)(\/s)?(\|[^{}]*)?\|?\s*(\}\})?\s*$/,
  /^\s*\{\{(AuxBox|AuxTOC|center block)\/[se][^{}]*\}\}\s*$/,
  /^\s*\{\{center block(\/s)?\|?\s*(\}\})?\s*$/,
  /^\s*(\}\})+\s*$/,
  /^\s*\{\{nop\}\}\s*$/,
]

export interface CopyZPick {
  slug: string
  title: string
  /** The plate's heading, lower case, letters and spaces only ("the tyger"). Matched in order. */
  heading: string
  part: number
}

/**
 * Songs of Innocence and of Experience from the Wikisource transcription of Copy Z
 * (sources/wikisource/blake-songs-copy-z.json): the scan pages' source, joined in order,
 * split into poems at each plate's heading. {{em}} indents a line; {{left margin|2em|…}}
 * indents a block two steps; a blank line is a stanza break; a page that ends without
 * <br> ends its stanza. The long s ({{ls}}) is printed as s. An engraved inscription set
 * right ({{right|…}}) is part of a plate's picture, not its poem, and is left out.
 */
export function extractCopyZ(json: string, picks: readonly CopyZPick[]): { sections: PoemSection[], notes: string[] } {
  const src = JSON.parse(json) as { pages: Record<string, { content: string }> }
  const poems: { heading: string, lines: PoemLine[] }[] = []
  const notes: string[] = []
  let pendingStanza = false
  let margin = 0
  for (const n of Object.keys(src.pages).map(Number).sort((a, b) => a - b)) {
    let page = src.pages[String(n)]!.content
    page = page.replace(/<noinclude>[\s\S]*?<\/noinclude>/g, '').replace(/<section [^>]*\/>/g, '').replace(/\{\{ls\}\}/g, 's').replace(/\{\{nop\}\}/g, '')
    let endedWithBr = false
    // A page that continues a stanza from the last (which ended with <br>) may open with
    // blank lines; they are the page's layout, not a stanza break.
    let continuing = !pendingStanza
    for (const rawLine of page.split('\n')) {
      let line = rawLine.replace(/&nbsp;/g, ' ')
      if (/-larger\|/.test(line)) {
        const heading = line.replace(/<br\s*\/?>/g, ' ').replace(/\{\{[^|{}]*\|/g, '').replace(/\}\}/g, '').replace(/''/g, '')
        poems.push({ heading: headingKey(heading), lines: [] })
        pendingStanza = false
        continuing = false
        continue
      }
      const right = /^\s*\{\{right\|([^{}]*)\}\}\s*$/.exec(line)
      if (right) {
        notes.push(`page ${n}: left out the inscription "${right[1]}"`)
        continue
      }
      if (/^\s*\{\{left margin\|2em\|\s*$/.test(line)) {
        margin = 2
        continue
      }
      if (margin && /^\s*\}\}\s*$/.test(line)) {
        margin = 0
        continue
      }
      if (COPYZ_DROP.some(re => re.test(line))) continue
      const cur = poems[poems.length - 1]
      if (!line.trim()) {
        if (cur?.lines.length && !continuing) pendingStanza = true
        continue
      }
      continuing = false
      if (!cur) throw new Error(`Copy Z page ${n}: text before any heading: "${line}"`)
      let indent = margin
      const em = /^\s*\{\{em(?:\|(\d+))?\}\}/.exec(line)
      if (em) {
        indent += Number(em[1] ?? 1)
        line = line.slice(em[0].length)
      }
      endedWithBr = /<br\s*\/?>\s*$/.test(line)
      line = line.replace(/<br\s*\/?>\s*$/, '').replace(/''/g, '').trim()
      if (/[{}[\]<>|]/.test(line)) throw new Error(`Copy Z page ${n}: markup left in a line: "${line}"`)
      cur.lines.push({ text: line, indent, stanza: pendingStanza && cur.lines.length > 0 })
      pendingStanza = false
    }
    // A page that ends mid-stanza ends its last line with <br>; otherwise the stanza ends with the page.
    pendingStanza = !endedWithBr
  }
  let at = 0
  const sections = picks.map((pick) => {
    while (at < poems.length && poems[at]!.heading !== pick.heading) at++
    const poem = poems[at++]
    if (!poem) throw new Error(`${pick.slug}: no plate headed "${pick.heading}" (in order)`)
    if (!poem.lines.length) throw new Error(`${pick.slug}: no lines`)
    return { label: pick.slug, title: pick.title, part: pick.part, lines: poem.lines }
  })
  return { sections, notes }
}

/** "''The'' Tyger." → "the tyger": a heading reduced to letters and spaces, for matching. */
export function headingKey(h: string): string {
  return h.toLowerCase().replace(/[’']/g, '').replace(/[^a-z]+/g, ' ').trim()
}

/**
 * A poem kept as plain text: comment lines start with "#", every other line is a line
 * of the poem, and a blank line is a stanza break. Leading spaces indent, two per step.
 */
export function extractPlainPoem(raw: string, pick: { slug: string, title: string, part: number }): PoemSection {
  const lines: PoemLine[] = []
  let blank = false
  for (const src of raw.replace(/\r\n?/g, '\n').split('\n')) {
    if (src.startsWith('#')) continue
    if (!src.trim()) {
      blank = lines.length > 0
      continue
    }
    lines.push({ text: src.trim(), indent: Math.floor(/^ */.exec(src)![0].length / 2), stanza: blank })
    blank = false
  }
  if (!lines.length) throw new Error(`${pick.slug}: empty`)
  return { label: pick.slug, title: pick.title, part: pick.part, lines }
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
  /** The source files' bytes, for the hash. */
  raw: string
  parts: string[]
  /** The committed id map, or undefined to mint every id afresh. */
  ids?: IdMap
}

/**
 * The id map: for each section, its pieces of text in order (each line, and any heading
 * or preface, as `key`) with the id of the piece's first token. The piece's tokens are
 * that id, +10, +20, …; `next` is the first id never handed out.
 */
export interface IdMap {
  _about?: string
  next: number
  sections: Record<string, [key: string, first: number][]>
}

/** Pairs old and new keys in order, longest common subsequence: new index → old index. */
function matchKeys(old: string[], now: string[]): Map<number, number> {
  const n = old.length
  const m = now.length
  const dp = new Int32Array((n + 1) * (m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * (m + 1) + j] = old[i] === now[j] ? dp[(i + 1) * (m + 1) + j + 1]! + 1 : Math.max(dp[(i + 1) * (m + 1) + j]!, dp[i * (m + 1) + j + 1]!)
    }
  }
  const out = new Map<number, number>()
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (old[i] === now[j]) out.set(j++, i++)
    else if (dp[(i + 1) * (m + 1) + j]! >= dp[i * (m + 1) + j + 1]!) i++
    else j++
  }
  return out
}

/** Builds the work file and its id map. Every line is a drill unit; each poem (or book) is one section and one speech. */
export function buildPoemWork(sections: PoemSection[], o: BuildOptions): { data: WorkFile, ids: IdMap, changed: boolean } {
  const kind: TokenKind[] = []
  const ids: number[] = []
  const text: string[] = []
  const out = { sections: [] as Section[], lines: [] as Line[], speeches: [] as Speech[], units: [] as DrillUnit[], marks: [] as Mark[], stage: [] as StageDirection[] }
  const map: IdMap = { _about: 'Word ids for this work (scripts/poems.ts). Committed: a rebuild reuses them, so saved passages keep pointing at the same words. Regenerated by `pnpm convert`; never edit by hand.', next: o.ids?.next ?? 10, sections: {} }
  let changed = !o.ids
  let ftln = 0
  const inPart = new Map<number, number>()

  /** The first id of each piece of a section, reusing the old map's where the text is unchanged. */
  const firstIds = (label: string, pieces: { key: string, tokens: number }[]): number[] => {
    const old = o.ids?.sections[label] ?? []
    const matched = matchKeys(old.map(e => e[0]), pieces.map(p => p.key))
    const firsts = pieces.map((p, j) => {
      const k = matched.get(j)
      if (k !== undefined) return old[k]![1]
      changed = true
      const id = map.next
      map.next += 10 * Math.max(1, p.tokens)
      return id
    })
    if (old.length !== matched.size) changed = true
    map.sections[label] = pieces.map((p, j) => [p.key, firsts[j]!])
    return firsts
  }
  const push = (src: string, first: number) => {
    tokenizeLine(src).forEach((t, p) => {
      kind.push(t.kind)
      text.push(t.text)
      ids.push(first + 10 * p)
    })
  }

  /** Marks the tokens of character ranges of the piece that starts at token `from`. */
  const markAdded = (from: number, ranges: readonly [number, number][]) => {
    for (const [a, b] of ranges) {
      let at = 0
      let first = -1
      let last = -1
      for (let i = from; i < kind.length; i++) {
        if (at < b && at + text[i]!.length > a) {
          if (first < 0) first = i
          last = i
        }
        at += text[i]!.length
      }
      if (first < 0) throw new Error('An added range covers no token')
      out.marks.push(['added', first, last])
    }
  }

  sections.forEach((sec) => {
    const secFrom = kind.length
    const pieces = [
      ...(sec.preface ? [{ key: `\u0001heading ${sec.preface.heading}`, tokens: tokenizeLine(sec.preface.heading).length }, { key: `\u0001preface ${sec.preface.text}`, tokens: tokenizeLine(sec.preface.text).length }] : []),
      ...sec.lines.flatMap(l => [
        ...(l.before ? [{ key: `\u0001heading ${l.before.text}`, tokens: tokenizeLine(l.before.text).length }] : []),
        { key: l.text, tokens: tokenizeLine(l.text).length },
      ]),
      ...(sec.after ? [{ key: `\u0001after ${sec.after.text}`, tokens: tokenizeLine(sec.after.text).length }] : []),
    ]
    const firsts = firstIds(sec.label, pieces)
    let piece = 0
    if (sec.preface) {
      const h = kind.length
      push(sec.preface.heading, firsts[piece++]!)
      out.stage.push([`SD ${sec.label}.0.1`, 'label', h, kind.length - 1, 0])
      const a = kind.length
      push(sec.preface.text, firsts[piece++]!)
      out.stage.push([`SD ${sec.label}.0.2`, 'argument', a, kind.length - 1, 0])
    }
    const heading = (h: Heading, n: string) => {
      const a = kind.length
      push(h.text, firsts[piece++]!)
      out.stage.push([n, 'label', a, kind.length - 1, 0])
      markAdded(a, h.added)
    }
    sec.lines.forEach((ln, k) => {
      if (ln.before) heading(ln.before, `SD ${sec.label}.${k}.1`)
      const from = kind.length
      push(ln.text, firsts[piece++]!)
      const to = kind.length - 1
      markAdded(from, ln.added ?? [])
      ftln++
      out.lines.push([`${sec.label}.${(sec.first ?? 1) + k}`, ftln, 'v', from, to, 0, 0, 0])
      out.units.push([from, to])
      if (ln.stanza && k > 0) out.marks.push(['stanza', from, from])
      if (ln.indent > 0) out.marks.push([`indent${Math.min(ln.indent, 6)}`, from, to])
    })
    if (sec.after) heading(sec.after, `SD ${sec.label}.${sec.lines.length}.1`)
    const n = (inPart.get(sec.part) ?? 0) + 1
    inPart.set(sec.part, n)
    out.sections.push([sec.label, sec.part, n, secFrom, kind.length - 1])
    out.speeches.push([0, secFrom, kind.length - 1])
  })
  if (new Set(ids).size !== ids.length) throw new Error('Two tokens share an id: the id map is damaged')
  if (Object.keys(o.ids?.sections ?? {}).some(l => !(l in map.sections))) changed = true
  const delta = ids.map((id, i) => (i === 0 ? id : id - ids[i - 1]!))
  const data: WorkFile = {
    schema: SCHEMA_VERSION,
    work: { ...o.meta, source: { ...o.meta.source, sha256: createHash('sha256').update(o.raw).digest('hex') } },
    speakers: [['', '']],
    tok: { k: kind.join(''), id: delta, t: text.filter((_, i) => kind[i] !== 's') },
    sections: out.sections,
    sectionTitles: sections.map(s => s.title),
    partTitles: o.parts,
    lines: out.lines,
    speeches: out.speeches,
    stage: out.stage,
    units: out.units,
    marks: out.marks,
    markLabels: {
      stanza: 'A blank line in the source: a new stanza or verse paragraph',
      ...(out.marks.some(m => m[0] === 'added') ? { added: 'A word the translators added, printed in italics' } : {}),
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [`indent${n}`, `Indented ${n} step${n > 1 ? 's' : ''}, as the source prints it`])),
    },
  }
  return { data, ids: map, changed }
}
