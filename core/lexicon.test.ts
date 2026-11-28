import { describe, expect, it } from 'vitest'
import { lexCandidates, lexChunk, lexKey } from './lexicon.ts'

describe('finding a word in the lexicon', () => {
  it.each([
    ['abate', 'abate'], ['Cries', 'cry'], ['braver', 'brave'], ['abhorred', 'abhor'], ['lov’d', 'love'], ['doth', 'do'], ['speak’st', 'speak'], ['King’s', 'king'],
    ['bleeding', 'bleed'], ['honor', 'honour'], ['bade', 'bid'], ['carvèd', 'carve'], ['begun', 'begin'], ['wherefore', 'wherefore'], ['loveth', 'love'], ['’tis', 'tis'],
  ])('%s is looked for under %s', (w, head) => expect(lexCandidates(w)).toContain(head))
  it('tries the word itself first', () => expect(lexCandidates('rose')[0]).toBe('rose'))
  it('files an entry by its first two letters', () => {
    expect([lexChunk(lexKey('A-bat')), lexChunk('o')]).toEqual(['ab', 'o_'])
  })
})
