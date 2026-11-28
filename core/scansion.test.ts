import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { packMarks, parseCmudict, scanLine, unpackMarks, wordStresses } from './scansion.ts'

const d = parseCmudict(readFileSync('sources/cmudict/cmudict.dict', 'utf8'))
const scan = (line: string) => scanLine(d, line.split(/[^A-Za-z’'èé-]+/).filter(Boolean)).join(' ')

describe('scansion', () => {
  it('reads stresses from the dictionary, with early modern elisions', () => {
    expect(wordStresses(d, 'question')).toBe('10')
    expect(wordStresses(d, 'th’')).toBe('')
    expect(wordStresses(d, '’tis')).toBe('0')
    expect(wordStresses(d, 'o’er')).toBe('0')
    expect(wordStresses(d, 'lov’d')).toHaveLength(1)
    expect(wordStresses(d, 'blessèd')).toHaveLength(2)
  })

  it('scans a regular iambic pentameter, a light syllable on a beat marked by its position', () => {
    // Metrical scansion: "of" falls on the fifth beat; a reader may demote it, and can flip it.
    expect(scan('The slings and arrows of outrageous fortune')).toBe('w S w Sw S wSw Sw')
    expect(scan('If it were done when ’tis done, then ’twere well')).toBe('w S w S w S w S w S')
  })

  it('keeps the dictionary’s stress on long words and an inverted first foot', () => {
    // "Whether 'tis nobler": WHE-ther starts the line on a strong beat.
    expect(scan('Whether ’tis nobler in the mind to suffer').split(' ')[0]).toBe('Sw')
  })

  it('packs and unpacks marks, elided words included', () => {
    expect(unpackMarks(packMarks(['w', '', 'Sw']))).toEqual(['w', '', 'Sw'])
  })
})
