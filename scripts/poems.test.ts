import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lineMarks, sectionIndex, sectionName, sectionRows } from '../core/layout.ts'
import { drillItems } from '../core/drill.ts'
import { loadWork } from '../core/work.ts'
import utenat from '../utenat.config.ts'
import { convertDonne, convertParadiseLost } from './convert-poems.ts'
import { extractParadiseLost } from './poems.ts'

const milton = convertParadiseLost().data
const donne = convertDonne()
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

describe.each([['Paradise Lost', milton], ['Donne', donne.data]] as const)('%s, as a work', (_name, data) => {
  const work = loadWork(data)
  it('gives every token its own id, the same on every conversion', () => {
    expect(new Set(work.tokens.id).size).toBe(work.tokens.id.length)
    const again = _name === 'Donne' ? convertDonne().data : convertParadiseLost().data
    expect(again.tok).toEqual(data.tok)
  })

  it('drills a line at a time, with no speakers to skip', () => {
    const [, , , a, b] = data.sections[0]!
    const items = drillItems(work, a, b, undefined)
    expect(items.length).toBe(data.lines.filter(l => l[3] >= a && l[4] <= b).length)
    expect(items.every(i => i.counted)).toBe(true)
    expect(sectionRows(work, 0).filter(r => r.type === 'speaker' && r.label)).toEqual([])
  })
})
