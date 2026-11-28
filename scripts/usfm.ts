// Reads a book of the King James Version from eBible.org's USFM into poem sections
// (scripts/poems.ts): a section per chapter, a line per verse. Any marker not listed
// here fails the conversion. What is kept and left out: docs/SOURCES.md, section 10.

import type { PoemLine, PoemSection } from './poems.ts'

/** Notes are left out with their contents; character markers are left out and their contents kept. */
const KEEP_CONTENTS = new Set(['w', 'nd', 'wj', 'tl', 'add'])
const PARAGRAPH = new Set(['p', 'q1', 'b'])
const HEADER = new Set(['id', 'ide', 'h', 'toc1', 'toc2', 'toc3', 'mt1', 'mt2'])

/** Text with its character markers resolved, spaces folded, and the translators' added words as [from, to) ranges. */
export function inline(src: string): { text: string, added: [number, number][], para: boolean } {
  let s = src.replace(/\\f [\s\S]*?\\f\*/g, '').replace(/\|[^\\]*(?=\\\+?w\*)/g, '')
  const para = s.includes('¶')
  s = s.replace(/¶/g, '')
  let text = ''
  const added: [number, number][] = []
  let open = -1
  const push = (t: string) => {
    for (const c of t.replace(/\s/g, ' ')) if (c !== ' ' || (text && !text.endsWith(' '))) text += c
  }
  const re = /\\(\+?)([a-z0-9]+)(\*?) ?/g
  let at = 0
  for (let m = re.exec(s); m; m = re.exec(s)) {
    push(s.slice(at, m.index))
    // A closing marker has no space of its own: the space after it is text.
    at = m[3] && m[0].endsWith(' ') ? re.lastIndex - 1 : re.lastIndex
    if (!KEEP_CONTENTS.has(m[2]!)) throw new Error(`Unknown marker \\${m[2]} in "${src.slice(0, 60)}"`)
    if (m[2] !== 'add') continue
    if (!m[3]) open = text.length
    else {
      if (open < 0) throw new Error(`\\add* without \\add in "${src.slice(0, 60)}"`)
      let a = open
      let b = text.length
      while (text[a] === ' ') a++
      while (b > a && text[b - 1] === ' ') b--
      if (b > a) added.push([a, b])
      open = -1
    }
  }
  push(s.slice(at))
  if (open >= 0) throw new Error(`\\add without \\add* in "${src.slice(0, 60)}"`)
  return { text: text.trimEnd(), added, para }
}

export function extractUsfm(raw: string, title: string): PoemSection[] {
  const out: PoemSection[] = []
  let cur: PoemSection | undefined
  let heading: ReturnType<typeof inline> | undefined
  // Paragraph-level markers start a line in these files; the rest of the line is theirs.
  const body = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (const piece of body.split(/\n(?=\\(?!\+|w[ *]|add|nd|wj|tl|f[ *]))/)) {
    const m = /^\\([a-z0-9]+)\s*([\s\S]*)$/.exec(piece.trim())
    if (!m) {
      if (piece.trim()) throw new Error(`${title}: text outside any marker: "${piece.slice(0, 60)}"`)
      continue
    }
    const [, name, rest] = m as unknown as [string, string, string]
    if (HEADER.has(name) && !cur) continue
    if (name === 'c') {
      if (heading) throw new Error(`${title}: a heading with nothing after it`)
      const n = Number(rest.trim())
      if (n !== out.length + 1) throw new Error(`${title}: chapter ${rest.trim()} out of order`)
      cur = { label: String(n), title: `${title === 'Psalms' ? 'Psalm' : title} ${n}`, part: 1, lines: [] }
      out.push(cur)
      continue
    }
    if (!cur) throw new Error(`${title}: \\${name} before the first chapter`)
    if (PARAGRAPH.has(name)) {
      if (rest.trim()) throw new Error(`${title} ${cur.label}: text directly under \\${name}: "${rest.slice(0, 60)}"`)
      continue
    }
    if (name === 'd' || name === 's1') {
      const h = inline(rest)
      if (heading) throw new Error(`${title} ${cur.label}: two headings together`)
      heading = h
      continue
    }
    if (name !== 'v') throw new Error(`${title} ${cur.label}: unknown marker \\${name}`)
    const v = /^(\d+)\s+([\s\S]*)$/.exec(rest)
    if (!v || Number(v[1]) !== cur.lines.length + 1) throw new Error(`${title} ${cur.label}: verse out of order: "${rest.slice(0, 40)}"`)
    const t = inline(v[2]!)
    if (!t.text) throw new Error(`${title} ${cur.label}:${v[1]} is empty`)
    const line: PoemLine = { text: t.text, indent: 0, stanza: t.para }
    if (t.added.length) line.added = t.added
    if (heading) line.before = { text: heading.text, added: heading.added }
    heading = undefined
    cur.lines.push(line)
  }
  // A heading after the last verse is the epistle's closing note.
  if (heading && cur) cur.after = { text: heading.text, added: heading.added }
  return out
}
