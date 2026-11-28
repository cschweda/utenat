import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import utenat from '../../utenat.config'

const themeColor = utenat.theme.chrome
const otherTheme = (t: 'dark' | 'light') => (t === 'dark' ? 'light' : 'dark')

describe('theme', () => {
  it('switches between the two phase 1 themes', () => {
    expect(otherTheme('dark')).toBe('light')
    expect(otherTheme('light')).toBe('dark')
  })
  it('keeps theme.chrome in utenat.config.ts equal to --bg in design/tokens.css', () => {
    const tokens = readFileSync(new URL('../../design/tokens.css', import.meta.url), 'utf8')
    expect(tokens).toContain(`--bg: ${themeColor.dark};`)
    expect(tokens).toContain(`--bg: ${themeColor.light};`)
  })
})
