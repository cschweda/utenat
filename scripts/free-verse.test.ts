import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadWork } from '../core/work.ts'
import utenat from '../utenat.config.ts'
import { extractWasteLand, extractWhitman, fixWhitman } from './free-verse.ts'

describe('The Waste Land', () => {
  const raw = readFileSync('sources/eliot/pg1321.txt', 'utf8')
  const { sections, margins } = extractWasteLand(raw)
  const all = sections.flatMap(s => s.lines.map(l => l.text))
  it('has its five parts and 434 lines, and every line of the source between its ends', () => {
    expect(sections.map(s => [s.first, s.lines.length])).toEqual([[1, 76], [77, 96], [173, 139], [312, 10], [322, 113]])
    const body = raw.replace(/\r/g, '').split('\n')
    const from = body.findIndex(l => l.includes('April is the cruellest'))
    const to = body.findIndex(l => l.includes('Shantih    shantih'))
    const want = body.slice(from, to + 1).filter(l => l.trim() && !/^\s+(II|III|IV|V)\. [A-Z ]+$/.test(l)).map(l => l.replace(/\s{3,}\d+\s*$/, '').replace(/_/g, '').trim())
    expect(all).toEqual(want)
  })
  it('is numbered as the edition prints until 350; the edition is one behind from 360', () => {
    expect(margins.filter(([n, p]) => n !== (p >= 360 ? p + 1 : p))).toEqual([])
  })
  it('is numbered through the poem in the library, with the epigraph shown and never drilled', () => {
    const w = loadWork(JSON.parse(readFileSync('libraries/eliot/the-waste-land.json', 'utf8')))
    const at = (n: string) => {
      const l = w.file.lines.find(x => x[0].endsWith(`.${n}`))!
      return w.text(l[3], l[4])
    }
    expect(at('1')).toBe('April is the cruellest month, breeding')
    expect(at('30')).toBe('I will show you fear in a handful of dust.')
    expect(at('434')).toBe('Shantih shantih shantih')
    const e = w.file.stage[0]!
    expect(w.tokens.text.slice(e[2], e[3] + 1).join('')).toContain('ἀποθανεῖν θέλω')
    expect(w.file.units.length).toBe(434)
  })
})

describe('Whitman', () => {
  const raw = readFileSync('sources/gutenberg/pg1322.txt', 'utf8')
  const picks = utenat.libraries.whitman.works[0]!.poems
  // As the source has them, for the checks against it; then with the recorded corrections.
  const asPrinted = extractWhitman(raw, picks)
  const sections = fixWhitman(asPrinted, utenat.libraries.whitman.works[0]!.fixes)
  const get = (s: string) => sections.find(x => x.label === s)!
  it('joins a wrapped line into one, and keeps the sections’ numbers apart from the lines', () => {
    expect(get('crossing-brooklyn-ferry').lines.slice(0, 2).map(l => l.text)).toEqual(['Flood-tide below me! I see you face to face!', 'Clouds of the west—sun there half an hour high—I see you also face to face.'])
    const heads = (s: string) => get(s).lines.flatMap(l => (l.before ? [l.before.text] : []))
    for (const [s, n] of [['song-of-myself', 52], ['song-of-the-open-road', 15], ['crossing-brooklyn-ferry', 9], ['lilacs', 16]] as const) expect(heads(s), s).toEqual(Array.from({ length: n }, (_, i) => String(i + 1)))
  })
  it('loses and adds nothing: each poem’s words are the source’s, in order', () => {
    const body = raw.replace(/\r/g, '')
    for (const p of picks) {
      const i = body.indexOf(`\n${p.heading}\n`)
      const rest = body.slice(i + p.heading.length + 2)
      const end = rest.search(/\n\S/)
      const words = (s: string) => s.replace(/^\s{4,}\d+\s*$/gm, '').replace(/--/g, '—').replace(/[_\s]/g, '')
      expect(asPrinted.find(x => x.label === p.slug)!.lines.map(l => l.text).join('').replace(/\s/g, ''), p.slug).toBe(words(end < 0 ? rest : rest.slice(0, end)))
    }
  })
  it('has as many lines as the poems have, so no wrap is read as a line nor a line as a wrap', () => {
    const n = Object.fromEntries(sections.map(s => [s.label, s.lines.length]))
    expect(n).toMatchObject({ 'song-of-myself': 1346, 'out-of-the-cradle': 183, 'lilacs': 206, 'o-captain': 24, 'noiseless-patient-spider': 10, 'learnd-astronomer': 8 })
    expect(get('o-captain').lines.slice(4, 8).map(l => l.indent)).toEqual([2, 3, 4, 5])
  })
  it('corrects the transcription where it drops or misreads words', () => {
    const text = (s: string) => get(s).lines.map(l => l.text).join('\n')
    expect(text('crossing-brooklyn-ferry')).toContain('my nighest name as I approach?')
    expect(text('song-of-the-open-road')).toContain('I can repeat over to men and women')
    expect(text('lilacs')).toContain('the high-spread sky are fitting')
    expect(text('song-of-myself')).not.toContain('Thruster')
    expect(() => fixWhitman(asPrinted, [{ slug: 'lilacs', from: 'no such words', to: 'x' }])).toThrow('matches 0 lines')
  })
  it('opens and closes each of the great poems where it should', () => {
    const ends = (s: string) => [get(s).lines[0]!.text, get(s).lines.at(-1)!.text]
    expect(ends('lilacs')).toEqual(['When lilacs last in the dooryard bloom’d,', 'There in the fragrant pines and the cedars dusk and dim.'])
    expect(ends('song-of-the-open-road')[1]).toBe('Shall we stick by each other as long as we live?')
    expect(ends('song-of-myself')).toEqual(['I celebrate myself, and sing myself,', 'I stop somewhere waiting for you.'])
    expect(ends('o-captain')[1]).toBe('Fallen cold and dead.')
  })
})
