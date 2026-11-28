import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadWork } from '../core/work.ts'
import { bundled, scanWork } from './scansion.ts'

describe('the committed stress marks', () => {
  for (const key of bundled().map(([lib, , slug]) => `${lib}/${slug}`)) {
    it(`are current for ${key} (run \`pnpm scansion\` if not)`, () => {
      const work = loadWork(JSON.parse(readFileSync(`libraries/${key}.json`, 'utf8')))
      expect(JSON.parse(readFileSync(`libraries/${key}.scansion.json`, 'utf8'))).toEqual(scanWork(work))
    })
  }
})
