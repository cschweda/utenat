import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { notesOn } from '../core/libraries.ts'
import { loadWork } from '../core/work.ts'
import utenat from '../utenat.config.ts'
import type { NotesFile } from './yale.ts'
import { convert, convertVolume, OUT, plain, volumePages } from './yale.ts'
import { yaleVolumes } from './yale-volumes.ts'

const load = (slug: string) => loadWork(JSON.parse(readFileSync(`libraries/shakespeare/${slug}.json`, 'utf8')))
const notes = (slug: string) => JSON.parse(readFileSync(`${OUT}/${slug}.json`, 'utf8')) as NotesFile
const at = (slug: string, line: string, words: string) => {
  const w = load(slug)
  const l = w.file.lines.find(x => x[0] === line)!
  return notes(slug).glosses.filter(g => w.indexOf(g[0])! >= l[3] && w.indexOf(g[0])! <= l[4] && w.text(w.indexOf(g[0])!, w.indexOf(g[1])!) === words)
}

describe.each(yaleVolumes.map(v => [v.slug, v] as const))('the notes on %s', (slug, v) => {
  const w = load(slug)
  const f = notes(slug)
  it('are tied to words that are there, spoken by one speaker, in one section', () => {
    expect(f.glosses.length).toBeGreaterThan(100)
    for (const [a, b, text, n] of f.glosses) {
      const i = w.indexOf(a)!
      const j = w.indexOf(b)!
      expect(i, a).toBeLessThanOrEqual(j)
      expect(w.isStage(i) || w.isStage(j)).toBe(false)
      expect(w.speechAt(i)).toBe(w.speechAt(j))
      expect(text !== '' || n >= 0).toBe(true)
      expect(n).toBeLessThan(f.notes.length)
    }
  })
  it('keep the first word of each long note whole, without its line number', () => {
    for (const t of f.notes) expect(t).not.toMatch(/^(?:\d|[IVX]+\. ?[ivx]+\.)/)
    if (slug === 'hamlet') expect(f.notes.some(t => t.startsWith('fat weed.'))).toBe(true)
  })
  it('hold plain text, with no wiki markup or HTML left in them', () => {
    for (const t of [...f.glosses.map(g => g[2]), ...f.notes]) expect(t).not.toMatch(/\{\{|\}\}|\[\[|\]\]|''|<[a-z/]|\{\||&[a-z]+;/i)
  })
  it('credit the editor, the year, Wikisource and its license, and say where they are US-only', () => {
    expect(f.source).toMatchObject({ editor: v.editor, year: v.year, license: 'CC BY-SA 4.0', usOnly: v.died > 1955 })
    expect(f.source.url).toMatch(/^https:\/\/en\.wikisource\.org\/wiki\//)
    expect(v.year).toBeLessThan(1931)
  })
})

describe('glosses checked by hand against the Yale text', () => {
  it.each([
    ['macbeth', '1.1.3', 'hurly-burly’s', undefined],
    ['macbeth', '1.5.6', 'missives', 'messengers'],
    ['macbeth', '1.7.3', 'trammel up', 'fetter, hinder'],
    ['macbeth', '2.1.58', 'dudgeon', 'hilt'],
    ['macbeth', '5.8.24', 'palter', 'play tricks'],
  ])('%s %s “%s”', (slug, line, words, gloss) => {
    const g = at(slug, line, words)
    if (gloss) expect(g.map(x => x[2])).toEqual([gloss])
    else expect(g.length).toBeLessThanOrEqual(1)
  })
})

// The source pages are too large to keep in the repository; where they are, the checks run on them.
describe.skipIf(!existsSync('sources/yale/macbeth.json'))('the second check, on the source itself', () => {
  const v = yaleVolumes[0]!
  const pages = existsSync('sources/yale/macbeth.json') ? volumePages('macbeth')! : []
  const run = (p: [number, string][]) => convertVolume(v, p, load('macbeth')).stats
  it('rejects glosses whose footnotes say another act', () => {
    const good = run(pages)
    const bad = run(pages.map(([n, t]) => [n, t.replace(/begin="Notes I{1,3}\. /g, 'begin="Notes V. ')]))
    expect(good.kept).toBeGreaterThan(400)
    expect(bad.elsewhere).toBeGreaterThan(200)
  })
  it('rejects glosses whose footnotes say a line far off', () => {
    const bad = run(pages.map(([n, t]) => [n, t.replace(/'''(\d+)'''/g, (_, d: string) => `'''${Number(d) + 400}'''`)]))
    expect(bad.kept).toBeLessThan(40)
  })
  it('keeps nothing when the text is another play’s', () => {
    const s = convertVolume(v, pages, load('the-tempest')).stats
    expect(s.kept).toBeLessThan(s.glosses * 0.02)
  })
  it('is current (run `node scripts/yale.ts` if not)', () => {
    expect(JSON.stringify(convert(v, pages, load('macbeth')).file)).toBe(readFileSync(`${OUT}/macbeth.json`, 'utf8').trim())
  })
})

describe.skipIf(!existsSync('sources/yale/sonnets.json'))('the Sonnets, whose rows alone name the words', () => {
  const v = yaleVolumes.find(x => x.slug === 'sonnets')!
  const pages = existsSync('sources/yale/sonnets.json') ? volumePages('sonnets')! : []
  it('keeps almost nothing when the rows name another sonnet', () => {
    const good = convert(v, pages, load('sonnets')).stats.kept
    const bad = convert(v, pages.map(([n, t]) => [n, t.replace(/begin="Sonnet (\d+)"/g, (_, d: string) => `begin="Sonnet ${(Number(d) % 154) + 1}"`)]), load('sonnets')).stats.kept
    expect(good).toBeGreaterThan(500)
    expect(bad).toBeLessThan(good * 0.1)
  })
})

describe('reading the markup', () => {
  it('makes plain text of it, and refuses what it does not know', () => {
    expect(plain('\'\'Gray-malkin\'\' is [[:w:Cat|a cat]].{{gap}}')).toBe('Gray-malkin is a cat.')
    expect(plain('{{unheard of|x}}')).toBeUndefined()
  })
})

describe('switching notes off', () => {
  const all = yaleVolumes.map(v => v.slug)
  it('takes off one play’s, or every one, and fails on a name that has none', () => {
    expect(notesOn(all, ['hamlet'])).toEqual(all.filter(s => s !== 'hamlet'))
    expect(notesOn(all, ['*'])).toEqual([])
    expect(() => notesOn(all, ['hamlte'])).toThrow('has no notes')
    expect(utenat.scholarlyNotesOff).toBeInstanceOf(Array)
  })
})
