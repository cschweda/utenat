// Reads the Yale Shakespeare's glosses and notes (sources/yale, Wikisource wikitext) and ties
// each to the words of our text it explains: libraries/shakespeare-notes/<work>.json. A gloss
// is kept only if its words are found in order in Folger's text and its footnote agrees about
// the act, scene, and line; anything else is left out, never guessed (docs/SOURCES.md, 12).
//
//   node scripts/yale.ts

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { align } from '../core/align.ts'
import { loadWork } from '../core/work.ts'
import type { Work } from '../core/work.ts'
import { yaleVolumes } from './yale-volumes.ts'
import type { YaleVolume } from './yale-volumes.ts'

export interface NotesFile {
  schema: 1
  work: string
  source: { title: string, editor: string, year: number, url: string, license: string, licenseUrl: string, usOnly: boolean }
  /** [first word id, last word id, gloss, index into `notes` or -1] */
  glosses: [from: string, to: string, gloss: string, note: number][]
  notes: string[]
}

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 }

/** A word as both editions would spell it: letters only, without the marks they differ on. */
export function norm(w: string): string {
  const x = w.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')
  return x.replace(/([^aeiou])ed$/, '$1d').replace(/our(s?|d|ing|able)$/, 'or$1').replace(/^i$/, 'i')
}
const words = (s: string) => s.replace(/[’‘]/g, '\'').replace(/[-—–\s]+/g, ' ').split(' ').map(norm).filter(Boolean)

/** Wikitext as plain text, or undefined if it holds a template this does not know. */
export function plain(src: string): string | undefined {
  let s = src.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<br ?\/?>/g, ' ').replace(/<\/?(section|nowiki|i|b|em|small)[^>]*>/g, '')
  for (let k = 0; k < 4; k++) {
    s = s
      .replace(/\{\{anchor[^{}]*\|('''[^{}]*''')\}\}/g, '$1')
      .replace(/\{\{anchor\+?\|[^{}|]*(?:\|([^{}]*))?\}\}/g, (_, t?: string) => t ?? '')
      .replace(/\{\{(?:'|’)\}\}/g, '’').replace(/\{\{(?:"|")\}\}/g, '"')
      .replace(/\{\{(?:\.\.\.|…|ellipsis)[^{}]*\}\}/g, '…')
      .replace(/\{\{(?:gap|nop|dhr|pline|rule|-)[^{}]*\}\}/g, ' ')
      .replace(/\{\{(?:sc|asc|small-caps|smaller|larger|fine|nowrap|hws|lang\|[a-z]+|greek missing|uc|fqm)\|([^{}|]*)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{hwe\|[^{}|]*\|([^{}|]*)\}\}/g, '')
      .replace(/\{\{(?:SIC|sic)\|([^{}|]*)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{tooltip\|([^{}|]*)\|[^{}]*\}\}/g, '$1')
  }
  s = s.replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1').replace(/\[https?:\S+ ([^\]]*)\]/g, '$1').replace(/'''?/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&mdash;/g, '—')
  if (/[{}[\]]{2}|<[a-z/]|\{\||\|\}/i.test(s)) return undefined
  return s.replace(/\s+/g, ' ').trim()
}

interface Row { act: number, scene: number, line: number, text: string, anchor?: string }
interface Tip { from: number, to: number, shown: string, gloss: string, page: number }

/** A volume's words in order, its glosses as ranges of them, its footnote rows by page, and its long notes by anchor. */
export function readVolume(pages: [n: number, text: string][]): { words: string[], tips: Tip[], rows: Map<number, Row[]>, notes: Map<string, string> } {
  const out: string[] = []
  const tips: Tip[] = []
  const rows = new Map<number, Row[]>()
  const notes = new Map<string, string>()
  let last = ''
  for (const [n, raw] of pages) {
    // The long notes at the end: paragraphs headed by the place they explain.
    if (/(?:'''\s*)?\{\{anchor\+?\|[^{}|]*\|(?:''')?\s*(?:[IVX]+\. ?(?:[ivx]+|[a-z]+)\.? ?\d|(?:Sonnet )?\d|Prol|Ind|Epil)/.test(raw)) {
      for (const para of raw.replace(/<noinclude>[\s\S]*?<\/noinclude>/g, '').split(/\n\s*\n/)) {
        // A centered heading ends the notes: what follows is an appendix.
        if (/^\s*\{\{c\|/.test(para)) {
          last = ''
          continue
        }
        const a = /^\s*(?:''')?\{\{anchor\+?\|([^{}|]+)\|/.exec(para)
        const t = plain(para)
        if (a && t) notes.set(last = a[1]!, t.replace(/^(?:[IVX]+\. ?[ivx][ivx.]*\.? ?|(?:Prol|Ind|Epil)[a-z]*\. ?)?(?:\d+(?:[,–\-. ]+|ff?\. ?))+(?:ff?\. )?(?:S\. ?d\. ?)?\s*/, ''))
        else if (a) last = ''
        else if (t && last) notes.set(last, `${notes.get(last)} ${t}`)
      }
      continue
    }
    const body = raw.replace(/<noinclude>[\s\S]*?<\/noinclude>/g, '')
    const list: Row[] = []
    for (const m of body.matchAll(/<section begin="Notes ([^"]*)" ?\/>([\s\S]*?)(?=<section end|$)/g)) {
      const at = /^([IVX]+)\.? ?(?:(\d+|[ivx]+)\.?)?/i.exec(m[1]!.trim())
      const act = at ? ROMAN[at[1]!.toLowerCase()] ?? 0 : 0
      const scene = at?.[2] ? (/\d/.test(at[2]) ? Number(at[2]) : ROMAN[at[2].toLowerCase()] ?? 0) : 0
      for (const r of m[2]!.split(/<br ?\/?>/)) {
        const x = /'''\s*(\d+)[^']*'''\s*([\s\S]*)$/.exec(r)
        // A row with no number is another gloss on the line above it; so is one after a gap.
        for (const part of (x ? x[2]! : r).split(/\{\{gap[^{}]*\}\}|\{\{em[^{}]*\}\}|&emsp;/)) {
          const line = x ? Number(x[1]) : list.at(-1)?.line
          if (line === undefined || !plain(part)?.replace(/[^a-z]/gi, '')) continue
          list.push({ act, scene, line, text: part, anchor: /#([^|\]]+)/.exec(part)?.[1] })
        }
      }
    }
    if (list.length) rows.set(n, [...(rows.get(n) ?? []), ...list])
    const text = body.split(/<section begin="Notes /)[0]!
    if (!/\{\{pline|\{\{tooltip|\{\{dent|\{\{ppoem/.test(text)) continue
    for (const part of text.split(/(\{\{tooltip\|(?:[^{}]|\{\{(?:[^{}]|\{\{[^{}]*\}\})*\}\})*\}\})/)) {
      const g = /^\{\{tooltip\|((?:[^{}|]|\{\{[^{}]*\}\})*)\|([\s\S]*)\}\}$/.exec(part)
      // Words printed across a line break keep the hyphen; a word broken at one is one word.
      const src = (g ? g[1]! : part)
        .replace(/\{\{(?:c|rh|float right|right|overfloat left|overfloat right)\|(?:[^{}]|\{\{(?:[^{}]|\{\{[^{}]*\}\})*\}\})*\}\}/g, ' ')
        .replace(/\{\{[^{}]*\}\}/g, t => plain(t) ?? ' ')
        .replace(/<[^>]+>/g, ' ').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
        .replace(/''[A-Z1-9][^'\n]{0,24}''\./g, ' ').replace(/\[?''\[?[^'\n]{0,160}''\]?/g, t => (g ? t : ' '))
        .replace(/([a-z])-\s*\n\s*([a-z])/g, '$1$2').replace(/([a-z])- +\{?\n/g, '$1')
      const w = words(src)
      if (g && w.length) {
        const gloss = plain(g[2]!)
        if (gloss) tips.push({ from: out.length, to: out.length + w.length, shown: plain(g[1]!) ?? g[1]!, gloss, page: n })
      }
      out.push(...w)
    }
  }
  return { words: out, tips, rows, notes }
}

export interface Result { file: NotesFile, stats: { glosses: number, kept: number, noRow: number, unfound: number, elsewhere: number, long: number, sample: string[] } }

const same = (a: string, b: string) => a.replace(/[^a-z]/gi, '').toLowerCase() === b.replace(/[^a-z]/gi, '').toLowerCase()

export function convertVolume(v: YaleVolume, pages: [number, string][], work: Work): Result {
  const y = readVolume(pages)
  // Folger's spoken words; a hyphenated word is its parts, all at one token.
  const fw: string[] = []
  const ft: number[] = []
  for (let i = 0; i < work.tokens.kind.length; i++) {
    if (work.tokens.kind[i] !== 'w' || work.isStage(i)) continue
    for (const w of words(work.tokens.text[i]!)) {
      fw.push(w)
      ft.push(i)
    }
  }
  const at = align(y.words, fw)
  const loose = (s: string) => s.replace(/(.)\1/g, '$1')
  const stats = { glosses: 0, kept: 0, noRow: 0, unfound: 0, elsewhere: 0, long: 0, sample: [] as string[] }
  const file: NotesFile = {
    schema: 1, work: `shakespeare/${v.slug}`,
    source: { title: `The Yale Shakespeare: ${v.title}`, editor: v.editor, year: v.year, url: `https://en.wikisource.org/wiki/${encodeURIComponent(`${v.title} (${v.year}) Yale`.replace(/ /g, '_'))}`, license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', usOnly: v.died > 1955 },
    glosses: [], notes: [],
  }
  const noteAt = new Map<string, number>()
  const used = new Map<number, number>()
  for (const t of y.tips) {
    stats.glosses++
    // Its footnote row: the next on its page that says the same.
    const list = y.rows.get(t.page) ?? []
    let k = used.get(t.page) ?? 0
    while (k < list.length) {
      const said = plain(list[k]!.text) ?? ''
      if (same(said, `${t.shown}${t.gloss}`) || same(said, t.gloss) || (said.length > 3 && same(said.replace(/^[^:]*:/, ''), t.gloss) && norm(said.split(':')[0]!).slice(0, 3) === norm(t.shown).slice(0, 3))) break
      k++
    }
    // One row can point at the note for two words ("Graymalkin! Paddock; cf. n.").
    const shared = k >= list.length && /^cf\. ?n/i.test(t.gloss) ? list.findIndex(r => /cf\. ?n/i.test(plain(r.text) ?? '') && norm(plain(r.text) ?? '').includes(norm(t.shown))) : -1
    if (shared >= 0) k = (used.get(t.page) ?? 1) - 1
    const row = shared >= 0 ? list[shared] : list[k]
    if (!row) {
      stats.noRow++
      continue
    }
    used.set(t.page, k + 1)
    // Its words in our text: each matched, one after another; else the one place between the
    // matched words around it where they are found, letters only.
    let a = at[t.from]!
    let b = at[t.to - 1]!
    const whole = a >= 0 && b - a === t.to - t.from - 1 && Array.from({ length: t.to - t.from }, (_, i) => at[t.from + i] === a + i).every(Boolean)
    if (!whole) {
      let p = t.from - 1
      while (p >= 0 && at[p]! < 0) p--
      let q = t.to
      while (q < at.length && at[q]! < 0) q++
      const lo = p >= 0 ? at[p]! + 1 : 0
      const hi = q < at.length ? at[q]! : fw.length
      const want = loose(y.words.slice(t.from, t.to).join(''))
      const hits: [number, number][] = []
      if (hi - lo <= 40) for (let i = lo; i < hi; i++) for (let j = i; j < Math.min(hi, i + t.to - t.from + 3); j++) if (loose(fw.slice(i, j + 1).join('')) === want) hits.push([i, j])
      if (hits.length !== 1) {
        stats.unfound++
        continue
      }
      [a, b] = hits[0]!
    }
    const from = ft[a]!
    const to = ft[b]!
    const sp = work.speechAt(from)
    // The footnote must agree about the place. Editions count prose lines and divide scenes
    // a little differently, so the scene may be one off and the line some way off.
    const sec = work.file.sections.find(s => s[3] <= from && from <= s[4])
    const line = Number(work.file.lines[work.lineAt(from)]?.[0].split('.').pop())
    const scenes = v.slug === 'sonnets' ? row.act === 0 : !!sec && row.act === sec[1] && (row.scene === sec[2] ? Math.abs(line - row.line) <= 12 + row.line * 0.2 : Math.abs(row.scene - sec[2]) === 1)
    const place = v.slug === 'sonnets' ? Math.abs(line - row.line) <= 1 : /^\d+\.\d+$/.test(sec?.[0] ?? '') ? scenes : true
    if (!place || sp < 0 || work.speechAt(to) !== sp) {
      stats.elsewhere++
      if (stats.sample.length < 6) stats.sample.push(`${t.shown} = ${t.gloss} | footnote ${row.act}.${row.scene}.${row.line} | ours ${sec?.[0]} line ${line}`)
      continue
    }
    let note = -1
    const long = row.anchor ? y.notes.get(row.anchor) : undefined
    if (long) {
      if (!noteAt.has(row.anchor!)) {
        noteAt.set(row.anchor!, file.notes.length)
        file.notes.push(long)
      }
      note = noteAt.get(row.anchor!)!
      stats.long++
    }
    // "Cf. n." only points at the long note: without one there is nothing to show.
    const gloss = t.gloss.replace(/[;,]?\s*\(?cf\. ?n\.?\)?$/i, '').trim()
    if (!gloss && note < 0) continue
    file.glosses.push([work.tokens.id[from]!, work.tokens.id[to]!, gloss, note])
    stats.kept++
  }
  return { file, stats }
}

/** The Sonnets mark no words in the text: each footnote row names its sonnet, line, and words. */
export function convertSonnets(v: YaleVolume, pages: [number, string][], work: Work): Result {
  const { notes } = readVolume(pages)
  const base = convertVolume(v, [], work)
  const { file, stats } = base
  const seen = new Set<string>()
  const noteAt = new Map<string, number>()
  for (const [, raw] of pages) {
    for (const m of raw.replace(/<noinclude>[\s\S]*?<\/noinclude>/g, '').matchAll(/<section begin="Sonnet (\d+)" ?\/>([\s\S]*?)<section end/g)) {
      let line = 0
      for (const part of m[2]!.split(/<br ?\/?>|\{\{gap[^{}]*\}\}/)) {
        const x = /^\s*'''\s*(\d+)[^']*'''\s*([\s\S]*)$/.exec(part)
        if (x) line = Number(x[1])
        else if (!/''/.test(part) || !line) continue
        const said = plain(x ? x[2]! : part)
        const row = /^(.+?)\s*[:;]\s*(.+)$/.exec(said ?? '')
        if (!row) continue
        stats.glosses++
        const l = work.file.lines.find(y => y[0] === `${m[1]}.${line}`)
        const want = words(row[1]!).join('')
        const toks: number[] = []
        if (l) for (let i = l[3]; i <= l[4]; i++) if (work.tokens.kind[i] === 'w') toks.push(i)
        const hits: [number, number][] = []
        for (let i = 0; i < toks.length; i++) for (let j = i; j < toks.length; j++) if (want && words(toks.slice(i, j + 1).map(k => work.tokens.text[k]!).join(' ')).join('') === want) hits.push([toks[i]!, toks[j]!])
        if (hits.length !== 1) {
          stats.unfound++
          continue
        }
        const anchor = /#([^|\]]+)/.exec(part)?.[1]
        const long = anchor ? notes.get(anchor) : undefined
        if (long && !noteAt.has(anchor!)) noteAt.set(anchor!, file.notes.push(long) - 1)
        const gloss = row[2]!.replace(/[;,]?\s*\(?cf\. ?n\.?\)?$/i, '').trim()
        const note = long ? noteAt.get(anchor!)! : -1
        const g: NotesFile['glosses'][number] = [work.tokens.id[hits[0]![0]]!, work.tokens.id[hits[0]![1]]!, gloss, note]
        if ((!gloss && note < 0) || seen.has(String(g))) continue
        seen.add(String(g))
        file.glosses.push(g)
        stats.kept++
      }
    }
  }
  return base
}

export const convert = (v: YaleVolume, pages: [number, string][], work: Work): Result => (v.slug === 'sonnets' ? convertSonnets : convertVolume)(v, pages, work)

export function volumePages(slug: string): [number, string][] | undefined {
  const f = `sources/yale/${slug}.json`
  if (!existsSync(f)) return undefined
  const s = JSON.parse(readFileSync(f, 'utf8')) as { last: number, pages: Record<string, { text: string } | null> }
  if (!s.last || Object.keys(s.pages).length < s.last) return undefined
  return Object.entries(s.pages).filter(([, p]) => p).map(([n, p]) => [Number(n), p!.text] as [number, string]).sort((a, b) => a[0] - b[0])
}

export const OUT = 'libraries/shakespeare-notes'

if (import.meta.main) {
  mkdirSync(OUT, { recursive: true })
  for (const v of yaleVolumes) {
    const pages = volumePages(v.slug)
    if (!pages) {
      console.log(`${v.slug}: not fetched yet`)
      continue
    }
    const work = loadWork(JSON.parse(readFileSync(`libraries/shakespeare/${v.slug}.json`, 'utf8')))
    const { file, stats } = convert(v, pages, work)
    writeFileSync(`${OUT}/${v.slug}.json`, `${JSON.stringify(file)}\n`)
    console.log(`${v.slug}: ${stats.kept} of ${stats.glosses} glosses (${Math.round(100 * stats.kept / Math.max(1, stats.glosses))}%), ${file.notes.length} long notes; left out: ${stats.noRow} no footnote, ${stats.unfound} words not found, ${stats.elsewhere} elsewhere`)
    if (process.argv.includes('-v')) stats.sample.forEach(x => console.log('   ', x))
  }
}
