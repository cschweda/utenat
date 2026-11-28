import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lineMarks, sectionIndex, sectionName, sectionRows } from '../core/layout.ts'
import { drillItems } from '../core/drill.ts'
import { loadWork } from '../core/work.ts'
import utenat from '../utenat.config.ts'
import { convertWork, poemLibraries } from './convert-poems.ts'
import { buildPoemWork, extractArguments, extractParadiseLost } from './poems.ts'
import type { PoemSection } from './poems.ts'

const milton = convertWork('milton', 'paradise-lost').data
const donne = { data: convertWork('donne', 'poems').data, warnings: convertWork('donne', 'poems').notes }
const songs = loadWork(convertWork('blake', 'songs').data)
const blakePoems = loadWork(convertWork('blake', 'poems').data)
const pl = loadWork(milton)
const poems = loadWork(donne.data)
const lineText = (w: typeof pl, n: string) => {
  const l = w.line(n)!
  return w.text(l[3], l[4])
}

describe('Paradise Lost', () => {
  it('has twelve books with the 1674 line counts, 10,565 lines in all', () => {
    expect(milton.sections.map(s => s[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'])
    expect(milton.sectionTitles![3]).toBe('Book IV')
    expect(milton.lines.length).toBe(10565)
  })

  it('begins, turns, and ends where the poem does', () => {
    expect(lineText(pl, '1.1')).toBe('Of Man’s first disobedience, and the fruit')
    expect(lineText(pl, '1.26')).toBe('And justify the ways of God to men.')
    expect(lineText(pl, '1.263')).toBe('Better to reign in Hell than serve in Heaven.')
    expect(lineText(pl, '12.649')).toBe('Through Eden took their solitary way.')
  })

  it('leaves out the line the transcription repeats by mistake in Book III, and only that', () => {
    expect(lineText(pl, '3.34')).toBe('So were I equall’d with them in renown,')
    expect(lineText(pl, '3.35')).toBe('Blind Thamyris, and blind Maeonides,')
  })

  it('fails rather than remove the wrong line', () => {
    const raw = readFileSync('sources/gutenberg/pg26.txt', 'utf8')
    expect(() => extractParadiseLost(raw, [{ section: 3, line: 36, text: 'Thy sovran command, that Man should find grace;', why: '' }])).toThrow(/expected/)
  })

  it('starts each verse paragraph indented, as the book prints it', () => {
    const { indent } = lineMarks(pl)
    expect(indent.get(pl.line('1.27')![3])).toBe(1) // "Say first—for Heaven hides nothing from thy view,"
    expect(indent.has(pl.line('1.1')![3])).toBe(false)
  })
})

describe('Donne', () => {
  it('converts every poem in the selection, in order, with nothing left over', () => {
    const picks = utenat.libraries.donne.works[0].poems
    expect(donne.data.sections.map(s => s[0])).toEqual(picks.map(p => p.slug))
    expect(donne.data.sectionTitles).toEqual(picks.map(p => p.title))
    expect(donne.data.sections.length).toBeGreaterThanOrEqual(50)
  })

  it('has each poem’s length from its stanza form', () => {
    const lines = (slug: string) => { const [, , , a, b] = poems.file.sections[sectionIndex(poems, slug)]!; return poems.file.lines.filter(l => l[3] >= a && l[4] <= b).length }
    expect(lines('the-flea')).toBe(27) // 3 × 9
    expect(lines('the-canonization')).toBe(45) // 5 × 9
    expect(lines('a-valediction-forbidding-mourning')).toBe(36) // 9 × 4
    expect(lines('satyre-iii')).toBe(110)
    for (const s of poems.file.sections.filter(s => s[1] === 4)) expect(lines(s[0]), s[0]).toBe(14)
  })

  it('keeps the words exactly, in Grierson’s spelling, without the source’s italic marks or margin numbers', () => {
    expect(lineText(poems, 'the-flea.1')).toBe('Marke but this flea, and marke in this,')
    expect(lineText(poems, 'the-flea.5')).toBe('Thou know\'st that this cannot be said') // Grierson's straight apostrophe, kept
    expect(lineText(poems, 'death-be-not-proud.1')).toBe('Death be not proud, though some have called thee')
    expect(donne.data.tok.t.some(t => t.includes('_'))).toBe(false)
  })

  it('keeps stanzas and indentation', () => {
    const { indent, stanza } = lineMarks(poems)
    const [, , , a, b] = poems.file.sections[sectionIndex(poems, 'the-flea')]!
    const flea = poems.file.lines.filter(l => l[3] >= a && l[4] <= b)
    expect(flea.filter(l => stanza.has(l[3])).map(l => l[0])).toEqual(['the-flea.10', 'the-flea.19'])
    expect(flea.map(l => indent.get(l[3]) ?? 0).slice(0, 9)).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1])
  })

  it('notes where Grierson’s margin number disagrees with the count, rather than trusting either silently', () => {
    expect(donne.warnings).toEqual(['a-valediction-forbidding-mourning: line 36 carries the margin number 35'])
  })

  it('names each poem by its title', () => {
    expect(sectionName(poems, sectionIndex(poems, 'batter-my-heart'))).toBe('Holy Sonnet XIV: Batter my heart')
    expect(poems.file.partTitles![poems.file.sections[sectionIndex(poems, 'batter-my-heart')]![1] - 1]).toBe('Holy Sonnets')
  })
})

describe('Paradise Lost: the Arguments', () => {
  it('stand before each book, shown but never spoken or drilled', () => {
    for (const s of pl.file.sections) {
      const args = pl.file.stage.filter(d => d[1] === 'argument' && d[2] >= s[3] && d[3] <= s[4])
      expect(args.length, s[0]).toBe(1)
      expect(pl.file.units.some(([a, b]) => a <= args[0]![3] && b >= args[0]![2])).toBe(false)
    }
    const first = pl.file.stage.find(d => d[1] === 'argument')!
    expect(pl.text(first[2], first[3], { keepStage: true })).toMatch(/^This First Book proposes, first in brief, the whole subject/)
  })

  it('carry their listed corrections, and only those', () => {
    const arg = (b: number) => { const d = pl.file.stage.filter(x => x[1] === 'argument')[b - 1]!; return pl.text(d[2], d[3], { keepStage: true }) }
    expect(arg(9)).toContain('returns as a mist by night into Paradise, enters into the Serpent sleeping')
    expect(arg(12)).toContain('comes by degrees to explain')
    expect(arg(4)).toContain('lest the Evil Spirit')
  })

  it('fail rather than apply a correction that no longer matches', () => {
    const raw = readFileSync('sources/wikisource/paradise-lost-1890-arguments.txt', 'utf8')
    expect(() => extractArguments(raw, [{ section: 9, from: 'as a mist by night', to: 'x', why: '' }])).toThrow(/occurs 0 times/)
  })
})

describe('Blake', () => {
  it('has every Song, in Copy Z’s order and spelling', () => {
    expect(songs.file.sections.length).toBe(45)
    expect(songs.file.partTitles).toEqual(['Songs of Innocence', 'Songs of Experience'])
    expect(lineText(songs, 'the-tyger.1')).toBe('Tyger Tyger, burning bright,')
    expect(lineText(songs, 'the-tyger.24')).toBe('Dare frame thy fearful symmetry?')
    expect(lineText(songs, 'london.1')).toBe('I wander thro\' each charter\'d street,')
    expect(lineText(songs, 'london.4')).toBe('Marks of weakness, marks of woe.') // the long s, printed as s
  })

  it('keeps stanzas whole across a page break, and Blake’s indents', () => {
    const { stanza, indent } = lineMarks(songs)
    const stanzas = (slug: string) => { const [, , , a, b] = songs.file.sections[sectionIndex(songs, slug)]!; return songs.file.lines.filter(l => l[3] >= a && l[4] <= b && stanza.has(l[3])).length + 1 }
    expect(stanzas('the-ecchoing-green')).toBe(3)
    expect(stanzas('spring')).toBe(3)
    expect(stanzas('the-tyger')).toBe(6)
    // The Lamb's refrain is set in, as on the plate ({{em}}); its questions are not.
    expect(['the-lamb.1', 'the-lamb.2', 'the-lamb.3', 'the-lamb.19'].map(n => indent.get(songs.line(n)![3]) ?? 0)).toEqual([1, 1, 0, 1])
    expect(indent.get(songs.line('the-clod-and-the-pebble.5')![3])).toBe(2) // "So sang a little Clod of Clay," ({{em|2}})
  })

  it('has Auguries of Innocence from the Pickering Manuscript, and Jerusalem', () => {
    expect(lineText(blakePoems, 'auguries-of-innocence.1')).toBe('To see a World in a Grain of Sand')
    expect(blakePoems.file.lines.filter(l => l[0].startsWith('auguries-of-innocence.')).length).toBe(132)
    expect(lineText(blakePoems, 'and-did-those-feet.8')).toBe('Among these dark Satanic Mills?')
  })
})

describe('the id map', () => {
  it('is committed and current for every poem work: converting changes nothing', () => {
    for (const [library, lib] of poemLibraries()) {
      for (const w of lib.works) expect(convertWork(library, w.slug).changed, `${library}/${w.slug}`).toBe(false)
    }
  })

  it('keeps every other line’s ids when one line changes, and gives the changed line new ones', () => {
    const sec = (lines: string[]): PoemSection[] => [{ label: 'p', title: 'P', part: 1, lines: lines.map(text => ({ text, indent: 0, stanza: false })) }]
    const meta = { id: 'x/y', title: 'T', author: 'A', library: 'x', kind: 'poem' as const, license: '', source: { name: '', format: 'text' as const, file: '', edition: '', date: '' } }
    const a = buildPoemWork(sec(['One two', 'Three four', 'Five six']), { meta, raw: '', parts: [] })
    const b = buildPoemWork(sec(['One two', 'Three, four', 'Five six', 'Seven']), { meta, raw: '', parts: [], ids: a.ids })
    const ids = (r: typeof a) => loadWork(r.data).tokens.id
    const [x, y] = [ids(a), ids(b)]
    expect(y.slice(0, 3)).toEqual(x.slice(0, 3)) // "One two"
    expect(y.slice(-4, -2)).not.toContain(x[4]) // "Three, four" is new
    expect(y.slice(7, 10)).toEqual(x.slice(6, 9)) // "Five six" keeps its ids
    expect(b.changed).toBe(true)
    expect(x[0]).toBe('w0000010') // minted in steps of 10
    expect(x[2]).toBe('w0000030')
  })
})

describe.each([['Paradise Lost', milton], ['Donne', donne.data], ['Blake', songs.file]] as const)('%s, as a work', (_name, data) => {
  const work = loadWork(data)
  it('gives every token its own id', () => {
    expect(new Set(work.tokens.id).size).toBe(work.tokens.id.length)
  })

  it('drills a line at a time, with no speakers to skip', () => {
    const [, , , a, b] = data.sections[0]!
    const items = drillItems(work, a, b, undefined)
    expect(items.length).toBe(data.lines.filter(l => l[3] >= a && l[4] <= b).length)
    expect(items.every(i => i.counted)).toBe(true)
    expect(sectionRows(work, 0).filter(r => r.type === 'speaker' && r.label)).toEqual([])
  })
})
