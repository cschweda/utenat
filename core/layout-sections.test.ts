import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sectionIndex, sectionName, sectionNumeral, sectionSlug } from './layout.ts'
import { loadWork } from './work.ts'
import utenat from '../utenat.config.ts'

const load = (slug: string) => loadWork(JSON.parse(readFileSync(`libraries/shakespeare/${slug}.json`, 'utf8')))

describe('section names and addresses', () => {
  it.each([
    ['macbeth', '1.7', 'Act 1, Scene 7', '1.7'], ['as-you-like-it', 'epilogue', 'Epilogue', 'Epi.'],
    ['henry-v', 'prologue', 'Prologue', 'Pro.'], ['henry-v', '2.chorus', 'Act 2, Chorus', '2.Cho.'], ['henry-v', 'epilogue', 'Epilogue', 'Epi.'],
    ['the-taming-of-the-shrew', 'induction.1', 'Induction, Scene 1', 'Ind.1'], ['henry-iv-part-2', 'induction', 'Induction', 'Ind.'],
    ['pericles', '5.chorus', 'Act 5, Chorus', '5.Cho.'], ['sonnets', '18', 'Sonnet 18', '18'],
  ])('%s/%s', (slug, at, name, numeral) => {
    const w = load(slug)
    const i = sectionIndex(w, at)
    expect([sectionName(w, i), sectionNumeral(w, i)]).toEqual([name, numeral])
  })
  it('every section of every work is reached by its own address', () => {
    for (const x of utenat.libraries.shakespeare.works) {
      const w = load(x.slug)
      w.file.sections.forEach((s, i) => expect(sectionIndex(w, sectionSlug(s[0])), `${x.slug}/${s[0]}`).toBe(i))
    }
  })
  it('lists each group once, so no heading repeats', () => {
    const g = utenat.libraries.shakespeare.works.map(w => w.group)
    expect(g.filter((x, i) => x !== g[i - 1]).length).toBe(new Set(g).size)
  })
})
