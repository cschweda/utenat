// The meter of verse lines, judged from their stress marks (core/scansion.ts): the
// suggested ones, or yours where you changed them. Framework-free. Approximate, as the
// marks are: the result says what a line fits best, and says so when it fits nothing.

import type { Work } from './work.ts'

export type Foot = 'iambic' | 'trochaic'

export interface LineMeter {
  /** undefined: the line fits neither pattern well enough to name. */
  foot?: Foot
  /** Strong beats in the pattern: 5 is a pentameter. */
  feet: number
  syllables: number
  /** What departs from the plain pattern, in order of importance. */
  notes: ('feminine' | 'inverted' | 'catalectic' | 'extra')[]
}

const NAMES = ['', 'monometer', 'dimeter', 'trimeter', 'tetrameter', 'pentameter', 'hexameter', 'heptameter', 'octameter']
export const meterName = (foot: Foot, feet: number) => `${foot} ${NAMES[feet] ?? `${feet}-beat line`}`

/** Judges one line from its syllables ("wSwSwSwSwS"), the words' marks run together. */
export function lineMeter(syllables: string): LineMeter {
  const s = syllables.replace(/[^wS]/g, '')
  const n = s.length
  const odd = (from: string) => [...from].filter((c, i) => c !== (i % 2 ? 'S' : 'w')).length
  const even = (from: string) => [...from].filter((c, i) => c !== (i % 2 ? 'w' : 'S')).length
  type Try = LineMeter & { off: number }
  const tries: Try[] = []
  const t = (foot: Foot, feet: number, notes: LineMeter['notes'], off: number) => tries.push({ foot, feet, syllables: n, notes, off })
  if (n >= 2) {
    const inv = s.startsWith('Sw')
    const body = (x: string) => (inv ? odd(`wS${x.slice(2)}`) : odd(x))
    const invNote: LineMeter['notes'] = inv ? ['inverted'] : []
    if (n % 2 === 0) t('iambic', n / 2, invNote, body(s) + (inv ? 0.5 : 0))
    else if (s.endsWith('w')) t('iambic', (n - 1) / 2, ['feminine', ...invNote], body(s) + (inv ? 0.5 : 0) + 0.25)
    if (n % 2 === 0) t('trochaic', n / 2, [], even(s))
    else if (s.endsWith('S')) t('trochaic', (n + 1) / 2, ['catalectic'], even(s))
    // A regular line with one syllable more than the pattern has: usually one a speaker runs together.
    if (n >= 9) {
      for (let k = 1; k < n - 1; k++) {
        if (s[k] !== 'w' || (s[k - 1] !== 'w' && s[k + 1] !== 'w')) continue
        const cut = s.slice(0, k) + s.slice(k + 1)
        const m = cut.length
        const ci = cut.startsWith('Sw')
        const off = (ci ? odd(`wS${cut.slice(2)}`) : odd(cut)) + (ci ? 0.5 : 0) + 1
        if (m % 2 === 0) t('iambic', m / 2, ['extra', ...(ci ? ['inverted' as const] : [])], off)
        else if (cut.endsWith('w')) t('iambic', (m - 1) / 2, ['feminine', 'extra', ...(ci ? ['inverted' as const] : [])], off + 0.25)
      }
    }
  }
  // A trochaic line of five beats or more, or an iambic one of six, is rare in English verse.
  for (const x of tries) x.off += x.foot === 'trochaic' && x.feet >= 5 ? 2 : x.feet === 6 ? 0.5 : 0
  const best = tries.sort((a, b) => a.off - b.off)[0]
  // More than about a quarter of its syllables off the pattern: not named.
  // Those rare forms are far more often a line misread than a line written so: never named.
  if (!best || best.off > Math.max(1, n * 0.25) || (best.foot === 'trochaic' && best.feet >= 5) || best.feet >= 8) return { feet: [...s].filter(c => c === 'S').length, syllables: n, notes: [] }
  const { off: _off, ...m } = best
  return m
}

export interface MeterSummary {
  lines: number
  /** Named meters by how many lines have them, most first. */
  counts: { foot: Foot, feet: number, lines: number }[]
  unnamed: number
  /** The meter of at least 60% of the lines, if one has that many. */
  main?: { foot: Foot, feet: number, lines: number }
}

export function summarizeMeter(lines: readonly LineMeter[]): MeterSummary {
  const by = new Map<string, { foot: Foot, feet: number, lines: number }>()
  let unnamed = 0
  for (const l of lines) {
    if (!l.foot) {
      unnamed++
      continue
    }
    const k = `${l.foot}${l.feet}`
    const e = by.get(k) ?? { foot: l.foot, feet: l.feet, lines: 0 }
    e.lines++
    by.set(k, e)
  }
  const counts = [...by.values()].sort((a, b) => b.lines - a.lines)
  const main = counts[0] && counts[0].lines >= lines.length * 0.6 ? counts[0] : undefined
  return { lines: lines.length, counts, unnamed, ...(main ? { main } : {}) }
}

/**
 * The verse lines among `lines`, judged: a line shared between speakers, or turned under
 * onto a second row, is judged whole, once. Prose and lines with no marks are passed over.
 */
export function judgeLines(work: Work, lines: readonly number[], syllables: (line: number) => string | undefined): { lines: number[], meter: LineMeter }[] {
  const file = work.file.lines
  const byFtln = new Map(file.map((l, i) => [l[1], i]))
  const turnedFrom = new Map<number, number>()
  file.forEach((l, i) => {
    const host = l[7] ? byFtln.get(l[7]) : undefined
    if (host !== undefined) turnedFrom.set(host, i)
  })
  const back = (i: number): number | undefined => byFtln.get(file[i]![7] || file[i]![5])
  const seen = new Set<number>()
  const out: { lines: number[], meter: LineMeter }[] = []
  for (const start of lines) {
    if (!file[start] || file[start]![2] === 'p' || seen.has(start)) continue
    let first = start
    for (let p = back(first), k = 0; p !== undefined && k < 12; p = back(first), k++) first = p
    const chain: number[] = []
    for (let i: number | undefined = first, k = 0; i !== undefined && k < 12; k++) {
      chain.push(i)
      i = turnedFrom.get(i) ?? byFtln.get(file[i]![6])
    }
    chain.forEach(i => seen.add(i))
    const parts = chain.map(syllables)
    if (parts.some(x => x === undefined)) continue
    out.push({ lines: chain, meter: lineMeter(parts.join('')) })
  }
  return out
}

const NOTE: Record<LineMeter['notes'][number], string> = {
  feminine: 'with an extra light syllable at the end (a feminine ending)',
  inverted: 'with the first foot turned around (strong, then weak)',
  catalectic: 'without its last light syllable (catalectic)',
  extra: 'with one syllable more than the pattern, probably run together when spoken',
}
/** "iambic pentameter, with the first foot turned around (strong, then weak)" */
export function describeMeter(m: LineMeter): string {
  if (!m.foot) return `no common meter fits (${m.syllables} syllables)`
  return [meterName(m.foot, m.feet), ...m.notes.map(n => NOTE[n])].join(', ')
}
/** What a stretch of verse is in, in a sentence. */
export function summarySentence(s: MeterSummary): string {
  if (!s.lines) return 'No verse here to judge.'
  const pct = (n: number) => `${Math.round(100 * n / s.lines)}%`
  if (s.lines === 1) return s.counts[0] ? `This line is ${meterName(s.counts[0].foot, s.counts[0].feet)}.` : 'No common meter fits this line.'
  if (s.main) return `${s.main.lines === s.lines ? 'All' : 'Mostly'} ${meterName(s.main.foot, s.main.feet)}: ${s.main.lines} of ${s.lines} verse lines (${pct(s.main.lines)}).`
  const top = s.counts.slice(0, 2).map(c => `${meterName(c.foot, c.feet)} (${pct(c.lines)})`)
  return top.length ? `No one meter: ${top.join(' and ')} are the most common of ${s.lines} verse lines.`.replace(/^(No one meter: \S+ \S+ \(\d+%\)) are/, '$1 is') : `No common meter fits these ${s.lines} lines.`
}
