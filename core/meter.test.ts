import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EX } from './meter-examples.ts'
import type { Example } from './meter-examples.ts'
import { describeMeter, judgeLines, lineMeter, summarizeMeter, summarySentence } from './meter.ts'
import { lineWords, unpackMarks } from './scansion.ts'
import { loadWork } from './work.ts'

const cache = new Map<string, ReturnType<typeof open>>()
function open(key: string) {
  const w = loadWork(JSON.parse(readFileSync(`libraries/${key}.json`, 'utf8')))
  const marks = JSON.parse(readFileSync(`libraries/${key}.scansion.json`, 'utf8')).lines as Record<string, string>
  const syllables = (i: number) => {
    const ws = lineWords(w, i)
    const p = ws.length ? marks[w.tokens.id[ws[0]!]!] : undefined
    return p ? unpackMarks(p).join('') : undefined
  }
  return { w, judge: (pick: (n: string) => boolean) => judgeLines(w, w.file.lines.flatMap((l, i) => (pick(l[0]) ? [i] : [])), syllables) }
}
const load = (key: string) => cache.get(key) ?? cache.set(key, open(key)).get(key)!
const share = (key: string, pick: (n: string) => boolean, foot: string, feet: number) => {
  const j = load(key).judge(pick)
  return j.filter(x => x.meter.foot === foot && x.meter.feet === feet).length / j.length
}
const range = (p: string, a: number, b: number) => (n: string) => n.startsWith(p) && Number(n.slice(p.length)) >= a && Number(n.slice(p.length)) <= b

describe('the meter of a line', () => {
  it.each([
    ['wSwSwSwSwS', 'iambic pentameter'],
    ['wSwSwSwSwSw', 'iambic pentameter, with an extra light syllable at the end (a feminine ending)'],
    ['SwwSwSwSwS', 'iambic pentameter, with the first foot turned around (strong, then weak)'],
    ['SwSwSwSw', 'trochaic tetrameter'],
    ['SwSwSwS', 'trochaic tetrameter, without its last light syllable (catalectic)'],
    ['wSwSwS', 'iambic trimeter'],
    ['wwwwwSSSSS', 'no common meter fits (10 syllables)'],
    ['', 'no common meter fits (0 syllables)'],
  ])('%s is %s', (s, name) => expect(describeMeter(lineMeter(s))).toBe(name))
})

// Verse whose meter is known. These guard the whole chain: dictionary, marks, and judgment.
describe('verse whose meter is known', () => {
  it.each([
    ['the sonnets, but for 145', 'shakespeare/sonnets', (n: string) => !n.startsWith('145.'), 'iambic', 5, 0.95],
    ['Sonnet 145', 'shakespeare/sonnets', (n: string) => n.startsWith('145.'), 'iambic', 4, 0.9],
    ['Paradise Lost', 'milton/paradise-lost', () => true, 'iambic', 5, 0.9],
    ['Venus and Adonis', 'shakespeare/venus-and-adonis', () => true, 'iambic', 5, 0.95],
    ['The Phoenix and Turtle', 'shakespeare/the-phoenix-and-turtle', () => true, 'trochaic', 4, 0.9],
    ['the witches', 'shakespeare/macbeth', range('4.1.', 4, 38), 'trochaic', 4, 0.7],
    ['Puck’s epilogue', 'shakespeare/a-midsummer-nights-dream', range('5.1.', 440, 455), 'trochaic', 4, 0.7],
    ['the lovers', 'shakespeare/a-midsummer-nights-dream', range('1.1.', 1, 257), 'iambic', 5, 0.9],
    ['Henry VI, Part 3', 'shakespeare/henry-vi-part-3', () => true, 'iambic', 5, 0.9],
  ] as const)('%s', (_n, key, pick, foot, feet, least) => expect(share(key, pick, foot, feet)).toBeGreaterThanOrEqual(least))

  it('judges a line two speakers share as one', () => {
    const { w, judge } = load('shakespeare/macbeth')
    const i = w.file.lines.findIndex(l => l[6] && l[2] !== 'p' && l[0].startsWith('1.7'))
    const n = w.file.lines[i]![0]
    const a = judge(x => x === n)
    const b = judge(x => x === w.file.lines.find(l => l[1] === w.file.lines[i]![6])![0])
    expect(a[0]!.lines.length).toBeGreaterThan(1)
    expect(b).toEqual(a)
  })
  it('says nothing about prose', () => {
    const { w, judge } = load('shakespeare/a-midsummer-nights-dream')
    const prose = new Set(w.file.lines.filter(l => l[2] === 'p').map(l => l[0]))
    expect(judge(n => prose.has(n))).toEqual([])
    expect(summarySentence(summarizeMeter([]))).toBe('No verse here to judge.')
  })
})

describe('the Meter page’s examples', () => {
  it.each(Object.entries(EX as Record<string, Example>).filter(([, e]) => e.at))('%s is in the library, word for word, and is what the page says', (_k, e) => {
    const { w, judge } = load(e.at![0])
    const l = w.file.lines.find(x => x[0] === e.at![1])!
    expect(w.text(l[3], l[4])).toBe(e.text)
    const m = judge(n => n === e.at![1])[0]!.meter
    if (e.foot) expect([m.foot, m.feet]).toEqual([e.foot, e.feet])
    if (e.note) expect(m.notes).toContain(e.note)
  })
})
