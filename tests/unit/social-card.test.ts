import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import utenat from '../../utenat.config.ts'

describe('the social card', () => {
  const { file, width, height } = utenat.site.card
  const png = readFileSync(`public/${file}`)
  it('is a PNG of the stated size, and the same dark image the README opens with (run `node assets/og/render.mjs` if not)', () => {
    expect([png.subarray(1, 4).toString(), png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(['PNG', width, height])
    expect(png.equals(readFileSync('assets/og/og-image-dark.png'))).toBe(true)
    expect(readFileSync('README.md', 'utf8')).toMatch(/^!\[[^\]]+\]\(assets\/og\/og-image-dark\.png\)/)
  })
})
