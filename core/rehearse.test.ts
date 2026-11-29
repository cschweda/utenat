import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { importText } from './import.ts'
import { castVoices, cueText, gapMs, isPart, parts, rehearsalItems, steps, viewAt } from './rehearse.ts'
import { loadWork } from './work.ts'

const load = (f: string) => loadWork(JSON.parse(readFileSync(`libraries/shakespeare/${f}`, 'utf8')))
const mac = load('macbeth.json')
const sec = (w: typeof mac, n: string) => w.file.sections.find(s => s[0] === n)!
const [, , , a, b] = sec(mac, '1.1')

describe('parts', () => {
  it('are those who speak, in order, each once', () => {
    expect(parts(mac, a, b).map(p => p.label)).toEqual(['FIRST WITCH', 'SECOND WITCH', 'THIRD WITCH'])
  })
  it('a line said together is everyone’s who says it', () => {
    const all = mac.file.speakers.findIndex(s => s[1] === 'ALL' && s[0].includes('WITCHES.1'))
    for (const p of parts(mac, a, b)) expect(isPart(mac, all, p.key)).toBe(true)
    expect(isPart(mac, all, 'Macbeth_Mac')).toBe(false)
  })
  it('a name of two words in a script of your own is one part', () => {
    const w = loadWork(importText('OLD MAN: Hi.\nANNA: Yes.', { id: 'mine/a', title: '', author: '', version: '', script: { names: ['OLD MAN', 'ANNA'], stage: true } }, { proseLineLength: 100, maxLength: 1000 }))
    expect(parts(w, 0, 99).map(p => p.key)).toEqual(['OLD MAN', 'ANNA'])
    expect(rehearsalItems(w, 0, 99, 'OLD MAN').map(i => i.counted)).toEqual([true, false])
  })
  it('a text with no speakers has none', () => {
    const w = loadWork(importText('A poem.', { id: 'mine/a', title: '', author: '', version: '' }, { proseLineLength: 100, maxLength: 1000 }))
    expect(parts(w, 0, 99)).toEqual([])
  })
})

describe('a run', () => {
  const [, , , x, y] = sec(mac, '1.7')
  const items = rehearsalItems(mac, x, y, 'Macbeth_Mac')
  it('full: gives every line once, in order, and takes each of your turns whole', () => {
    const all = steps(mac, items, 'full', 4).flatMap(s => (s.type === 'cue' ? [s.item] : s.items))
    expect(all).toEqual(items.flatMap((it, k) => (it.words.length ? [k] : [])))
  })
  it('mine: only yours, the same as in a full run', () => {
    expect(steps(mac, items, 'mine', 4)).toEqual(steps(mac, items, 'full', 4).filter(s => s.type === 'mine'))
  })
  it('cue: the last words before each of your turns, and nothing else', () => {
    const run = steps(mac, items, 'cue', 4)
    run.forEach((s, i) => {
      if (s.type === 'mine') return
      expect(run[i + 1]!.type).toBe('mine')
      expect(cueText(mac, items, s).match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]*)*/gu)!.length).toBeLessThanOrEqual(4)
      const whole = mac.text(items[s.item]!.from, items[s.item]!.to)
      expect(whole.endsWith(cueText(mac, items, s))).toBe(true)
    })
    expect(run.filter(s => s.type === 'mine')).toEqual(steps(mac, items, 'mine', 4))
  })
  it('in every scene of every play, for every part: nothing lost, nothing twice, some of it yours', () => {
    for (const f of readdirSync('libraries/shakespeare').filter(n => n.endsWith('.json') && !n.includes('scansion') && n !== 'famous.json')) {
      const w = load(f)
      for (const [label, , , p, q] of w.file.sections) {
        for (const part of parts(w, p, q)) {
          const its = rehearsalItems(w, p, q, part.key)
          const st = steps(w, its, 'full', 4)
          const said = st.flatMap(s => (s.type === 'cue' ? [s.item] : s.items))
          expect(said, `${f} ${label} ${part.label}`).toEqual(its.flatMap((it, k) => (it.words.length ? [k] : [])))
          if (part.words) expect(st.some(s => s.type === 'mine'), `${f} ${label} ${part.label}`).toBe(true)
        }
      }
    }
  }, 120_000)
})

describe('what is shown', () => {
  const items = rehearsalItems(mac, sec(mac, '1.7')[3], sec(mac, '1.7')[4], 'Macbeth_Mac')
  const mine = steps(mac, items, 'mine', 4)[0]!
  it('nothing of your speech until Line!, then word by word through its lines', () => {
    if (mine.type !== 'mine') throw new Error('mine')
    const first = items[mine.items[0]!]!.words.length
    expect(viewAt(items, mine, 0)).toMatchObject({ current: mine.items[0], revealed: 0, phase: 'saying' })
    expect(viewAt(items, mine, first + 2)).toMatchObject({ current: mine.items[1], revealed: 2 })
    expect(viewAt(items, mine, 99_999)).toMatchObject({ current: mine.items.at(-1) })
  })
  it('at the end, everything', () => expect(viewAt(items, undefined, 0).phase).toBe('done'))
})

describe('time and voices', () => {
  it('a longer speech is given longer, and a faster pace shorter', () => {
    const s = { wordsPerMinute: 150, extraMs: 1000 }
    expect([gapMs(0, s, 1), gapMs(150, s, 1), gapMs(150, s, 2)]).toEqual([1000, 61_000, 31_000])
  })
  it('no two speakers sound alike while there are turns left', () => {
    const c = castVoices(['a', 'b', 'c'], 15)
    expect(new Set(c.map(x => JSON.stringify(x))).size).toBe(15)
    expect(castVoices([], 3)).toEqual([])
  })
})
