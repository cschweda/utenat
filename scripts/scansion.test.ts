import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadWork } from '../core/work.ts'
import { scanWork } from './scansion.ts'

describe('the committed stress marks', () => {
  for (const key of ['shakespeare/macbeth', 'blake/songs', 'donne/poems']) {
    it(`are current for ${key} (run \`pnpm scansion\` if not)`, () => {
      const work = loadWork(JSON.parse(readFileSync(`libraries/${key}.json`, 'utf8')))
      expect(JSON.parse(readFileSync(`libraries/${key}.scansion.json`, 'utf8'))).toEqual(scanWork(work))
    })
  }
})
