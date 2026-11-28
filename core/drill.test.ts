import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { check, drillItems, mainSpeaker, missed, next, promptLine, space, startDrill, tokenView } from './drill.ts'
import type { DrillState } from './drill.ts'
import { loadWork } from './work.ts'

const work = loadWork(JSON.parse(readFileSync('libraries/shakespeare/macbeth.json', 'utf8')))
const line = (n: string) => work.line(n)!
const macbeth = work.file.speakers.findIndex(s => s[1] === 'MACBETH')

describe('drill items', () => {
  it('counts the passage’s own speaker and treats other speakers’ lines as cues', () => {
    // 1.7.28–31: Macbeth's speech, then Lady Macbeth enters and speaks.
    const from = line('1.7.25')[3]
    const to = line('1.7.33')[4]
    const items = drillItems(work, from, to, macbeth)
    const lady = items.filter(it => !it.counted)
    expect(lady.length).toBeGreaterThan(0)
    for (const it of lady) {
      const sp = work.speechAt(it.from)
      expect(work.file.speakers[work.file.speeches[sp]![0]]![1]).not.toBe('MACBETH')
    }
  })

  it('picks the speaker with the most words as the part being learned', () => {
    expect(mainSpeaker(work, line('1.7.1')[3], line('1.7.30')[4])).toBe(macbeth)
  })

  it('counts only due units in Review, keeping the rest as context', () => {
    const items = drillItems(work, line('1.7.1')[3], line('1.7.3')[4], macbeth, key => key.startsWith(work.tokens.id[line('1.7.2')[3]]!))
    expect(items.map(i => i.counted)).toEqual([false, true, false])
  })
})

describe('the two-state loop', () => {
  const items = drillItems(work, line('1.7.1')[3], line('1.7.3')[4], macbeth)

  it('says, checks, and moves on clean with Space, Space', () => {
    let s: DrillState = startDrill(items)
    expect(s).toMatchObject({ current: 0, phase: 'saying' })
    s = space(s).state
    expect(s.phase).toBe('checking')
    const r = space(s)
    expect(r.result).toBe('clean')
    expect(r.state).toMatchObject({ current: 1, phase: 'saying', revealed: 0 })
  })

  it('reveals three words per "Line!", never past the line, and counts it as a prompt', () => {
    let s = startDrill(items)
    s = promptLine(s, 3)
    expect(s.revealed).toBe(3)
    for (let k = 0; k < 5; k++) s = promptLine(s, 3)
    expect(s.revealed).toBe(items[0]!.words.length)
    const r = next(check(s))!
    expect(r.result).toBe('prompted')
  })

  it('marks a miss in either state and moves on', () => {
    const s = startDrill(items)
    expect(missed(s)!.result).toBe('missed')
    expect(missed(check(s))!.result).toBe('missed')
  })

  it('ends after the last counted unit', () => {
    let s = startDrill(items)
    for (let k = 0; k < items.length; k++) s = space(space(s).state).state
    expect(s.phase).toBe('done')
    expect(Object.values(s.results)).toEqual(['clean', 'clean', 'clean'])
  })
})

describe('what a word shows', () => {
  const items = drillItems(work, line('1.7.1')[3], line('1.7.2')[4], macbeth)
  const [a, b] = [items[0]!, items[1]!]
  const views = (s: DrillState, mode: 'hide' | 'recite', level: 1 | 2 | 3, k: number) => {
    const out: string[] = []
    for (let i = items[k]!.from; i <= items[k]!.to; i++) {
      const v = tokenView(work, s, mode, level, k, i)
      out.push(v.show === 'text' || v.show === 'muted' ? work.tokens.text[i]! : v.show === 'hidden' ? '_'.repeat(v.width) : v.show === 'initial' ? v.letter + '_'.repeat(v.width) : '')
    }
    return out.join('')
  }

  it('Recite hides the whole line, punctuation too, until "Line!" shows three words', () => {
    let s = startDrill(items)
    // Every letter of the line's ten words is a blank; spaces and punctuation are gone too.
    expect(views(s, 'recite', 1, 0)).toBe('_'.repeat('Ifitweredonewhen’tisdonethen’twerewell'.length))
    s = promptLine(s, 3)
    expect(views(s, 'recite', 1, 0)).toMatch(/^If it were ____/)
  })

  it('Hide level 1 blanks every third word and keeps punctuation', () => {
    expect(views(startDrill(items), 'hide', 1, 1)).toBe('It were ____ quickly. If ___ assassination')
  })

  it('Hide level 2 keeps first letters and punctuation', () => {
    expect(views(startDrill(items), 'hide', 2, 1)).toBe('I_ w___ d___ q______. I_ t__ a____________')
  })

  it('Hide level 2 keeps a leading apostrophe with the first letter', () => {
    expect(views(startDrill(items), 'hide', 2, 0)).toContain('’t__')
  })

  it('Hide level 3 hides everything, punctuation included', () => {
    expect(views(startDrill(items), 'hide', 3, 1)).not.toMatch(/[A-Za-z.’]/)
  })

  it('shows a unit in full once checked, and mutes units already done', () => {
    const s = check(startDrill(items))
    expect(views(s, 'recite', 1, 0)).toBe(work.text(a.from, a.to))
    const after = next(s)!.state
    expect(tokenView(work, after, 'recite', 1, 0, a.from)).toEqual({ show: 'muted' })
    expect(tokenView(work, after, 'recite', 1, 1, b.from).show).toBe('hidden')
  })
})
