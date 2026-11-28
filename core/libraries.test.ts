import { describe, expect, it } from 'vitest'
import utenat from '../utenat.config.ts'
import { libraries } from '../app/libraries.ts'
import { librariesOn } from './libraries.ts'

describe('switching a library off', () => {
  it('leaves out only the libraries named', () => {
    const ids = Object.keys(utenat.libraries)
    expect(librariesOn(utenat.libraries, []).map(l => l[0])).toEqual(ids)
    expect(librariesOn(utenat.libraries, ['eliot']).map(l => l[0])).toEqual(ids.filter(i => i !== 'eliot'))
    expect(libraries().map(l => l[0])).toEqual(ids.filter(i => !utenat.librariesOff.includes(i)))
  })
  it('fails on a name that is not a library, so a typo cannot leave it on', () => {
    expect(() => librariesOn(utenat.libraries, ['elliot'])).toThrow('not a library')
  })
})

describe('The Waste Land', () => {
  it('carries its notice about other countries', () => {
    expect(utenat.libraries.eliot.credit).toContain('public domain in the United States; still under copyright in other countries')
  })
})
