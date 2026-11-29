import { describe, expect, it } from 'vitest'
import { keepIds, matchTokens, planEdit } from './edit.ts'
import type { Saved } from './edit.ts'
import { importText } from './import.ts'
import { unitKey } from './ranges.ts'
import { loadWork } from './work.ts'
import type { Work } from './work.ts'

const S = { proseLineLength: 100, maxLength: 200_000 }
const base = { id: 'mine/abcdefgh', title: 'T', author: '' }
const make = (raw: string, names?: string[]) => loadWork(importText(raw, { ...base, version: raw, ...(names ? { script: { names, stage: true } } : {}) }, S))
function edit(old: Work, raw: string, next?: number, names?: string[]): { now: Work, next: number } {
  const k = keepIds(old, next)
  const now = loadWork(importText(raw, { ...base, version: raw, ids: k.ids, ...(names ? { script: { names, stage: true } } : {}) }, S))
  return { now, next: k.next() }
}
const idOf = (w: Work, t: string) => w.tokens.id[w.tokens.text.indexOf(t)]!
const none: Saved = { passages: [], beats: [], notes: [], confusions: [], recordings: [], reviews: [], scansion: [] }
const RAW = 'The first line.\nThe second line here.\nA third, and last.'
const P = (w: Work, a: string, b: string, more = {}) => ({ id: 'p', title: 'P', from: idOf(w, a), to: idOf(w, b), ...more })

describe('ids through an edit', () => {
  it('stay with every word that stays, through changes before, inside, and after', () => {
    const old = make(RAW)
    const { now } = edit(old, 'A new opening.\nThe first line.\nThe second bright line here.\nA third, and last. Indeed.')
    for (const t of ['first', 'second', 'here', 'third', 'last']) expect(idOf(now, t), t).toBe(idOf(old, t))
  })
  it('are never used twice in a text, nor again after their word is gone', () => {
    const old = make(RAW)
    const a = edit(old, `${RAW}\nextra`)
    const extra = idOf(a.now, 'extra')
    const b = edit(a.now, RAW, a.next)
    const c = edit(b.now, `${RAW}\nother`, b.next)
    expect(idOf(c.now, 'other')).not.toBe(extra)
    for (const w of [a.now, b.now, c.now]) expect(new Set(w.tokens.id).size).toBe(w.tokens.id.length)
  })
  it('an edit that changes nothing changes no id', () => {
    const old = make(RAW)
    expect(edit(old, RAW).now.tokens.id).toEqual(old.tokens.id)
  })
  it('a mark changed for another keeps its place', () => {
    const old = make(RAW)
    const { now } = edit(old, RAW.replace('line.', 'line!'))
    expect(unitKey(now, 0)).toBe(unitKey(old, 0))
  })
  it('random edits: what is kept is the same word, in the same order, and ids are unique', () => {
    let seed = 11
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let k = 0; k < 200; k++) {
      let ls = Array.from({ length: 6 }, () => Array.from({ length: 5 }, () => 'abcdefgh'[rnd(8)]!).join(' '))
      let w = make(ls.join('\n'))
      let next: number | undefined
      for (let e = 0; e < 4; e++) {
        ls = [...ls]
        const i = rnd(ls.length)
        if (rnd(3) === 0) ls.splice(i, 1, ...Array.from({ length: rnd(3) }, () => 'x y!'))
        else ls[i] = ls[i]!.split(' ').map(x => (rnd(3) ? x : 'abcdefgh'[rnd(8)]!)).join(' ')
        if (!ls.join('').trim()) ls = ['z']
        const r = edit(w, ls.join('\n'), next)
        const at = r.now.tokens.id.map(id => w.indexOf(id)).filter((x): x is number => x !== undefined)
        expect(at).toEqual([...at].sort((x, y) => x - y))
        r.now.tokens.id.forEach((id, j) => {
          const o = w.indexOf(id)
          if (o !== undefined && r.now.tokens.kind[j] !== 'p') expect(r.now.tokens.text[j]).toBe(w.tokens.text[o])
        })
        expect(new Set(r.now.tokens.id).size).toBe(r.now.tokens.id.length)
        w = r.now
        next = r.next
      }
    }
  })
  it('a long text is matched in good time, and nearly all of it kept', () => {
    const ls = Array.from({ length: 4000 }, (_, i) => `line ${i} has words of its own ${i * 7 % 13}`)
    const a = ls.join('\n').split(/(\s)/)
    const b = ls.filter((_, i) => i % 50).map((l, i) => (i % 40 ? l : `${l} more`)).join('\n').split(/(\s)/)
    const t = performance.now()
    const m = matchTokens(a, b)
    expect(performance.now() - t).toBeLessThan(5000)
    expect([...m].filter(x => x >= 0).length / b.length).toBeGreaterThan(0.95)
  })
})

describe('what an edit does to what is saved', () => {
  it('nothing, when its words are the same', () => {
    const old = make(RAW)
    const { now } = edit(old, `Before.\n${RAW.replace('here.', 'here!')}`)
    const plan = planEdit(old, now, { ...none, passages: [P(old, 'second', 'last')], reviews: old.file.units.map((_, u) => ({ unitKey: unitKey(old, u) })) })
    expect(plan.moved.passages).toEqual([{ id: 'p', from: idOf(old, 'second'), to: idOf(old, 'last'), whole: true }])
    expect([plan.reset, plan.rekeyed, plan.lost.passages]).toEqual([[], [], []])
  })
  it('a passage whose end goes is shortened to the words left; one with none left is lost', () => {
    const old = make(RAW)
    const { now } = edit(old, 'The first line.\nThe second line here.')
    const plan = planEdit(old, now, { ...none, passages: [P(old, 'second', 'last'), { ...P(old, 'third', 'last'), id: 'q' }], notes: [{ id: 'n', from: idOf(old, 'third'), to: idOf(old, 'third') }] })
    expect(plan.moved.passages).toMatchObject([{ id: 'p', whole: false }])
    expect(now.indexOf(plan.moved.passages[0]!.to)).toBeDefined()
    expect([plan.lost.passages, plan.lost.notes]).toEqual([['q'], ['n']])
  })
  it('only the lines whose words change start again', () => {
    const old = make(RAW)
    const { now } = edit(old, RAW.replace('second', 'other'))
    const keys = old.file.units.map((_, u) => unitKey(old, u))
    expect(planEdit(old, now, { ...none, reviews: keys.map(unitKey => ({ unitKey })) }).reset).toEqual([keys[1]])
  })
  it('a line’s progress follows it when only its punctuation is new', () => {
    const old = make('One two')
    const { now } = edit(old, 'One two.')
    const k = unitKey(old, 0)
    expect(planEdit(old, now, { ...none, reviews: [{ unitKey: k }] }).rekeyed).toEqual([{ from: k, to: unitKey(now, 0) }])
  })
  it('a recording of a line that changes is lost, and the others are not', () => {
    const old = make(RAW)
    const { now } = edit(old, RAW.replace('second', 'other'))
    const clip = (u: number) => ({ id: `r${u}`, passageId: 'p', from: old.tokens.id[old.file.units[u]![0]]!, to: old.tokens.id[old.file.units[u]![1]]! })
    expect(planEdit(old, now, { ...none, recordings: [clip(0), clip(1), clip(2)] }).lost.recordings).toEqual(['r1'])
  })
  it('a beat moves to the next word left, and goes if that is past its passage', () => {
    const old = make(RAW)
    const { now } = edit(old, 'The first line.\nsecond line here.')
    const beat = (id: string, t: string) => ({ id, passageId: 'p', from: idOf(old, t), to: idOf(old, t) })
    const plan = planEdit(old, now, { ...none, passages: [P(old, 'first', 'here')], beats: [beat('a', 'first'), beat('b', 'third')] })
    expect(plan.moved.beats.map(b => b.id)).toEqual(['a'])
    expect(plan.lost.beats).toEqual(['b'])
  })
  it('a part is followed by its name when the speakers come in another order', () => {
    const old = make('ANNA: One.\nBEN: Two.', ['ANNA', 'BEN'])
    const { now } = edit(old, 'BEN: Zero.\nANNA: One.\nBEN: Two.', undefined, ['ANNA', 'BEN'])
    expect(planEdit(old, now, { ...none, passages: [P(old, 'One', 'Two', { speaker: 1 })] }).parts).toEqual([{ id: 'p', speaker: 0 }])
  })
  it('reading a text as a script takes the names out and keeps every other word', () => {
    const old = make('ANNA\nHello there.\nBEN\nHi.')
    const { now } = edit(old, 'ANNA\nHello there.\nBEN\nHi.', undefined, ['ANNA', 'BEN'])
    expect(now.tokens.text).not.toContain('ANNA')
    for (const t of ['Hello', 'there', 'Hi']) expect(idOf(now, t)).toBe(idOf(old, t))
  })
})
