// Reads The Waste Land (Gutenberg #1321) and poems from Leaves of Grass (#1322) into poem
// sections (scripts/poems.ts). What is kept and changed: docs/SOURCES.md, section 11.

import { gutenbergBody } from './poems.ts'
import type { PoemLine, PoemSection } from './poems.ts'

const lead = (s: string) => /^ */.exec(s)![0].length
const italics = (s: string) => s.replace(/_/g, '')

const PARTS = [['I', 'The Burial of the Dead', 'the-burial-of-the-dead'], ['II', 'A Game of Chess', 'a-game-of-chess'], ['III', 'The Fire Sermon', 'the-fire-sermon'], ['IV', 'Death by Water', 'death-by-water'], ['V', 'What the Thunder Said', 'what-the-thunder-said']] as const

/**
 * The five parts, the lines numbered through the poem, as it is cited. The numbers the
 * source prints are returned as `margins`, for the test to compare.
 */
export function extractWasteLand(raw: string): { sections: PoemSection[], margins: [line: number, printed: number][] } {
  const body = gutenbergBody(raw)
  const at: number[] = []
  // The editor's two notes on readings end the poem.
  const end = body.findIndex(l => /^\s*Line 415 aetherial\]/.test(l))
  if (end < 0) throw new Error('The end of the poem was not found')
  // The headings appear in the contents, then over each part.
  PARTS.forEach(([n, t], k) => {
    const all = body.flatMap((l, i) => (l.trim() === `${n}. ${t.toUpperCase()}` && i < end ? [i] : []))
    if (all.length !== 2) throw new Error(`Part ${n}: ${all.length} headings, expected 2`)
    at[k] = all[1]!
  })
  const front = body.slice(body.findIndex(l => l.includes('Nam Sibyllam')), at[0]).map(l => italics(l.trim())).filter(Boolean)
  if (front.length !== 5) throw new Error(`The epigraph and dedication have ${front.length} lines, expected 5`)
  const margins: [number, number][] = []
  let n = 0
  const sections = PARTS.map(([num, title, label], k): PoemSection => {
    const lines: PoemLine[] = []
    let blank = false
    const first = n + 1
    for (const src of body.slice(at[k]! + 1, at[k + 1] ?? end)) {
      if (!src.trim()) {
        blank = lines.length > 0
        continue
      }
      n++
      const m = /^(.*?\S)\s{3,}(\d+)\s*$/.exec(src)
      if (m) margins.push([n, Number(m[2])])
      lines.push({ text: italics((m ? m[1]! : src).trim()), indent: Math.floor((lead(src) - 2) / 5), stanza: blank })
      blank = false
    }
    return { label, title: `${num}. ${title}`, part: 1, first, lines, ...(k ? {} : { preface: { heading: front.slice(0, 3).join(' '), text: front.slice(3).join(' ') } }) }
  })
  return { sections, margins }
}

export interface WhitmanFix { slug: string, from?: string, to?: string, drop?: string, join?: string }

/** Applies the recorded corrections; each must match exactly one line. */
export function fixWhitman(sections: PoemSection[], fixes: readonly WhitmanFix[]): PoemSection[] {
  return sections.map((s) => {
    let lines = s.lines
    for (const f of fixes.filter(x => x.slug === s.label)) {
      const what = f.from ?? f.drop ?? f.join!
      const hits = lines.flatMap((l, i) => (f.from !== undefined ? (l.text.includes(what) ? [i] : []) : l.text === what ? [i] : []))
      if (hits.length !== 1 || (f.from !== undefined && lines[hits[0]!]!.text.split(what).length !== 2)) throw new Error(`${s.label}: the fix "${what}" matches ${hits.length} lines`)
      const at = hits[0]!
      if (f.from !== undefined) lines = lines.map((l, i) => (i === at ? { ...l, text: l.text.replace(what, () => f.to!) } : l))
      else if (f.join !== undefined) lines = lines.flatMap((l, i) => (i === at ? [] : i === at - 1 ? [{ ...l, text: `${l.text} ${what}` }] : [l]))
      else {
        // A dropped line's stanza break passes to the line after it.
        const gone = lines[at]!
        if (gone.before) throw new Error(`${s.label}: the dropped line carries a heading`)
        lines = lines.flatMap((l, i) => (i === at ? [] : i === at + 1 && gone.stanza ? [{ ...l, stanza: true }] : [l]))
      }
    }
    return { ...s, lines }
  })
}

/** A poem of Leaves of Grass: unindented heading, lines at two spaces, a wrapped line's rest at six, section numbers alone. */
export function extractWhitman(raw: string, picks: readonly { slug: string, title: string, heading: string, part: number, indented?: boolean }[]): PoemSection[] {
  const body = gutenbergBody(raw)
  return picks.map((p) => {
    const at = body.flatMap((l, i) => (l.trim() === p.heading && lead(l) === 0 ? [i] : []))
    if (at.length !== 1) throw new Error(`${p.slug}: "${p.heading}" heads ${at.length} poems`)
    const lines: PoemLine[] = []
    let blank = false
    let number: string | undefined
    for (const src of body.slice(at[0]! + 1)) {
      if (!src.trim()) {
        blank = lines.length > 0
        continue
      }
      if (lead(src) === 0) break // the next heading
      if (/^\s{4,}\d+\s*$/.test(src)) {
        number = src.trim()
        continue
      }
      const t = italics(src.trim()).replace(/--/g, '—')
      if (/[[\]{}<>|*]/.test(t)) throw new Error(`${p.slug}: a line holds editorial markup: "${t}"`)
      // A poem whose lines are truly indented ("O Captain!") has no wrapped lines to join.
      if (!p.indented && lead(src) >= 6 && !blank && number === undefined && lines.length) {
        const l = lines[lines.length - 1]!
        // A word is never broken at the wrap, but a compound can be, at its hyphen; so can a dash.
        l.text += (/[-—]$/.test(l.text) ? '' : ' ') + t
        continue
      }
      lines.push({ text: t, indent: p.indented ? Math.ceil((lead(src) - 2) / 2) : 0, stanza: blank || number !== undefined, ...(number !== undefined ? { before: { text: number, added: [] } } : {}) })
      number = undefined
      blank = false
    }
    if (!lines.length) throw new Error(`${p.slug}: empty`)
    return { label: p.slug, title: p.title, part: p.part, lines }
  })
}
