import { describe, expect, it } from 'vitest'
import { findSpeakers, readLines } from './script.ts'

const names = (s: string) => findSpeakers(s).names.map(n => n.name)
describe('finding who speaks', () => {
  it('finds names alone, and before a colon or a full stop', () => {
    expect(names('ANNA\nHello.\n\nBEN\nHi.\n\nANNA\nBye.')).toEqual(['ANNA', 'BEN'])
    expect(names('ANNA: Hello.\nOLD MAN. Hi.\nMRS. O’NEIL (cross): No.')).toEqual(['ANNA', 'OLD MAN', 'MRS. O’NEIL'])
    expect(names('Anna: Hello.\nBen: Hi.\nAnna: Bye.\nBen: Yes.\nNote: once only')).toEqual(['Anna', 'Ben'])
    expect(names('ÉLISE: Oui.\nЖЕНЯ: Да.')).toEqual(['ÉLISE', 'ЖЕНЯ'])
  })
  it('does not take numerals, acts, or the pronoun I for a name', () => {
    expect(names('ACT ONE\nSCENE 2\nII.\nI. went home\nA: b')).toEqual([])
  })
  it('takes a text for a script only on good evidence', () => {
    expect(findSpeakers('THE TYGER\nTyger Tyger, burning bright').script).toBe(false)
    expect(findSpeakers('My heart: a song.\nNo more: the end.').script).toBe(false)
    expect(findSpeakers('ANNA: Hi.\nBEN: Yes.').script).toBe(true)
    expect(findSpeakers('ANNA\nHi.\nBEN\nYes.\nANNA\nNo.').script).toBe(true)
  })
})

describe('reading a script', () => {
  const S = { names: ['ANNA', 'ANNA B'], stage: true }
  it('gives each line its speaker, and takes the longest name', () => {
    expect(readLines('Before.\nANNA: One.\nTwo.\nANNA B\nThree.', S).map(l => l.type === 'line' && [l.speaker, l.text])).toEqual([[undefined, 'Before.'], ['ANNA', 'One.'], ['ANNA', 'Two.'], ['ANNA B', 'Three.']])
  })
  it('does not take a word that only begins like a name, or a name within a sentence', () => {
    expect(readLines('ANNABEL: x\nANNA went home.', S).map(l => l.type === 'line' && l.speaker)).toEqual([undefined, undefined])
  })
  it('knows stage directions, alone and inside a line', () => {
    expect(readLines('ANNA (low): Yes [a beat] no.\n(She goes.)\nSCENE 2', S)).toEqual([
      { type: 'line', text: '(low) Yes [a beat] no.', lead: 0, gap: false, stage: [[0, 5], [10, 18]], speaker: 'ANNA', opens: true },
      { type: 'stage', text: '(She goes.)', label: false }, { type: 'stage', text: 'SCENE 2', label: true, scene: true },
    ])
    expect(readLines('(She goes.)', { ...S, stage: false })[0]!.type).toBe('line')
  })
  it('leaves a text that is not a script alone', () => {
    expect(readLines('ANNA: (so) it is\nACT ONE').map(l => [l.type, l.text])).toEqual([['line', 'ANNA: (so) it is'], ['line', 'ACT ONE']])
  })
  it('reads a name before a word processor’s line break (U+2028)', () => {
    expect(readLines('ANNA: One\u2028two', S)[0]).toMatchObject({ speaker: 'ANNA', text: 'One\u2028two' })
    expect(names('ANNA: One\u2028two')).toEqual(['ANNA'])
  })
  it('keeps indentation and where blank lines were', () => {
    expect(readLines('\n\none\n\n\n  two\n\tthree').map(l => l.type === 'line' && [l.lead, l.gap])).toEqual([[0, false], [2, true], [4, false]])
  })
})
