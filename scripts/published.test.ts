import { describe, expect, it } from 'vitest'
import { librariesOn } from '../core/libraries.ts'
import utenat from '../utenat.config.ts'
import type { Published } from './published.ts'
import { compareData, expectedData } from './published.ts'

const want = (off: string[]) => expectedData(librariesOn(utenat.libraries, off) as [string, Published][])

describe('what a build may publish', () => {
  it('has nothing of a library that is off, and everything of the rest', () => {
    const on = [...want([])]
    expect(on.some(f => f.startsWith('eliot/the-waste-land.'))).toBe(true)
    expect([...want(['eliot'])]).toEqual(on.filter(f => !f.startsWith('eliot/')))
  })
  it('names a file left over from an earlier build, and one that is missing', () => {
    const w = want(['eliot'])
    const [first, ...rest] = [...w]
    expect(compareData(w, [...rest, 'eliot/the-waste-land.0123456789ab.json'])).toEqual({ extra: ['eliot/the-waste-land.0123456789ab.json'], missing: [first] })
  })
})
