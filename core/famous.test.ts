import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findLine } from './famous.ts'
import type { FamousEntry } from './famous.ts'
import { loadWork } from './work.ts'

const lists = ['shakespeare', 'donne', 'milton', 'blake', 'king-james'].flatMap((lib) => {
  const famous = JSON.parse(readFileSync(`libraries/${lib}/famous.json`, 'utf8')) as Record<string, FamousEntry[] | string>
  return (Object.entries(famous).filter(([k]) => !k.startsWith('_')) as [string, FamousEntry[]][]).map(([slug, entries]) => [`${lib}/${slug}`, entries] as const)
})

describe.each(lists)('famous passages in %s', (key, entries) => {
  const work = loadWork(JSON.parse(readFileSync(`libraries/${key}.json`, 'utf8')))

  it.each(entries.map(e => [e.title, e] as const))('finds “%s” in its scene, spoken by the right character', (_t, e) => {
    const i = findLine(work, e.scene, e.find)
    expect(i, `${e.scene}: ${e.find}`).toBeGreaterThanOrEqual(0)
    const l = work.file.lines[i]!
    const speech = work.file.speeches[work.speechAt(l[3])]!
    expect(work.file.speakers[speech[0]]![1]).toBe(e.speaker)
  })
})
