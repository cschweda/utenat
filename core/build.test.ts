import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildGroups, buildStages } from './build.ts'
import { loadWork } from './work.ts'

const macbeth = loadWork(JSON.parse(readFileSync('libraries/shakespeare/macbeth.json', 'utf8')))
const line = (n: string) => macbeth.line(n)!

describe('Build', () => {
  const from = line('1.7.1')[3]
  const to = line('1.7.10')[4]

  it('adds the passage’s lines a few at a time when it has no beats', () => {
    const groups = buildGroups(macbeth, from, to, [], 4)
    expect(groups.map(([a, b]) => [macbeth.file.lines[macbeth.lineAt(a)]![0], macbeth.file.lines[macbeth.lineAt(b)]![0]]))
      .toEqual([['1.7.1', '1.7.4'], ['1.7.5', '1.7.8'], ['1.7.9', '1.7.10']])
  })

  it('uses the beats when there are two or more, kept inside the passage', () => {
    const beats: [number, number][] = [[from - 50, line('1.7.3')[4]], [line('1.7.4')[3], to + 50]]
    expect(buildGroups(macbeth, from, to, beats, 4)).toEqual([[from, line('1.7.3')[4]], [line('1.7.4')[3], to]])
  })

  it('makes each stage the first group through the next one', () => {
    expect(buildStages([[1, 5], [6, 9], [10, 20]])).toEqual([[1, 5], [1, 9], [1, 20]])
  })
})
