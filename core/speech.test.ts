import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import utenat from '../utenat.config.ts'
import { chunks, respeller } from './speech.ts'
import { loadWork } from './work.ts'

const work = loadWork(JSON.parse(readFileSync('libraries/shakespeare/macbeth.json', 'utf8')))
const respell = respeller(utenat.voice)
const line = (n: string) => work.line(n)!

describe('respelling for the voice', () => {
  it('respells elisions as whole words, with either apostrophe', () => {
    expect(respell('It were done quickly. If th’ assassination')).toBe('It were done quickly. If the assassination')
    expect(respell("O'er the hills, i' the night")).toBe('ore the hills, in the night')
    expect(respell('’Tis done, then ’twere well')).toBe('tiz done, then twer well')
  })

  it('prefers the longer form, and leaves words that merely contain a form alone', () => {
    expect(respell('o’er')).toBe('ore')
    expect(respell('mother’s brother')).toBe('mother’s brother')
    expect(respell('thy throne')).toBe('thy throne')
  })

  it('sounds a final -èd as its own syllable', () => {
    expect(respell('the heat-oppressèd brain')).toBe('the heat-oppress-ed brain')
  })
})

describe('chunks', () => {
  it('reads a passage one verse line at a time, with the printed text kept apart from what is said', () => {
    const cs = chunks(work, line('1.7.1')[3], line('1.7.3')[4], respell)
    expect(cs.map(c => c.text)).toEqual([
      'If it were done when ’tis done, then ’twere well',
      'It were done quickly. If th’ assassination',
      'Could trammel up the consequence and catch',
    ])
    expect(cs[1]!.say).toBe('It were done quickly. If the assassination')
    expect(cs.map(c => c.lines.map(l => work.file.lines[l]![0]))).toEqual([['1.7.1'], ['1.7.2'], ['1.7.3']])
  })

  it('notes each chunk’s speaker, so the voice can change with it', () => {
    const cs = chunks(work, line('1.1.1')[3], line('1.1.4')[4], respell)
    const names = cs.map(c => work.file.speakers[c.speaker]![1])
    expect(names).toEqual(['FIRST WITCH', 'FIRST WITCH', 'SECOND WITCH', 'SECOND WITCH'])
  })

  it('reads prose a sentence at a time, highlighting every line a sentence crosses', () => {
    const cs = chunks(work, line('2.3.1')[3], line('2.3.2')[4], respell)
    expect(cs[0]!.text).toBe('Here’s a knocking indeed!')
    expect(cs[1]!.text).toBe('If a man were porter of hell gate, he should have old turning the key.')
    expect(cs[1]!.lines.length).toBeGreaterThan(1)
  })

  it('reads a turned-under row with the line it finishes, and never a stage direction', () => {
    const cs = chunks(work, line('2.1.45')[3], line('2.1.46')[4], respell)
    expect(cs.map(c => c.text)).toEqual(['The handle toward my hand? Come, let me clutch thee.'])
    const scene = work.section('1.2')!
    const all = chunks(work, scene[3], scene[4], respell).map(c => c.text).join(' ')
    expect(all).not.toContain('The Captain is led off')
  })
})
