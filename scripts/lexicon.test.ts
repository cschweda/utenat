import { describe, expect, it } from 'vitest'
import { convertEntry } from './lexicon.ts'

const entry = (body: string) => `<?xml version="1.0"?><TEI.2><text><body><div1><entryFree key="X">${body}</entryFree></div1></body></text></TEI.2>`
const bibl = (t: string) => `<bibl n="shak. mac 1.1" default="NO">${t}</bibl>`

describe('an entry of the lexicon', () => {
  it('has its headword and its senses, each citation once', () => {
    const e = convertEntry(entry(`<orth extent="full">Abandon,</orth> 1) to leave: <cit><quote>a. the society,</quote> ${bibl('As V, 1, 52')}</cit>. ${bibl('As V, 1, 52')} <lb />2) to desert: ${bibl('Tit. II, 3, 58')}.`))
    expect(e).toEqual({ head: 'Abandon', senses: ['Abandon, 1) to leave: a. the society, As V, 1, 52.', '2) to desert: Tit. II, 3, 58.'] })
  })
  it('joins a line the print broke to the sense it carries on', () => {
    expect(convertEntry(entry('<orth>Abet,</orth> to assist: <lb />as in the sentence')).senses).toEqual(['Abet, to assist: as in the sentence'])
  })
  it('keeps two different citations that stand together', () => {
    expect(convertEntry(entry(`<orth>A,</orth> ${bibl('Tp. I, 1, 1')}. ${bibl('Tp. I, 1, 2')}.`)).senses[0]).toContain('Tp. I, 1, 1. Tp. I, 1, 2.')
  })
  it('marks a line number Perseus wrote over, and a character it could not read, as lost', () => {
    const yare = `<orth>Yare,</orth> <cit><quote>y., y.</quote> ${bibl('Tp. I, 1, 7')}</cit>. <cit><quote>y., lower!</quote> ${bibl('Tp. I, 1, 7')}</cit>`
    expect(convertEntry(entry(yare)).senses[0]).toBe('Yare, y., y. Tp. I, 1, 7. y., lower! [?]')
    expect(convertEntry(entry('<orth>Due,</orth> a de&lt;*&gt; how')).senses[0]).toBe('Due, a de[?] how')
    // Another sense may cite the same place.
    expect(convertEntry(entry(`<orth>A,</orth> a) one: ${bibl('Tp. I, 1, 7')}. b) two: ${bibl('Tp. I, 1, 7')}.`)).senses[0]).not.toContain('[?]')
  })
  it('refuses a tag it does not know, and reads entities as characters', () => {
    expect(() => convertEntry(entry('<orth>A</orth> <script>x</script>'))).toThrow('Unknown tag')
    expect(convertEntry(entry('<orth>A</orth> to &amp; fro &#xe9;')).senses[0]).toBe('A to & fro é')
  })
})
