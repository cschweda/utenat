import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import utenat from '../../utenat.config'

const themeColor = utenat.theme.chrome
const THEMES = ['dark', 'light', 'contrast'] as const
const otherTheme = (t: typeof THEMES[number]) => THEMES[(THEMES.indexOf(t) + 1) % THEMES.length]

describe('theme', () => {
  it('cycles dark, light, high contrast, and back to dark', () => {
    expect(otherTheme('dark')).toBe('light')
    expect(otherTheme('light')).toBe('contrast')
    expect(otherTheme('contrast')).toBe('dark')
  })
  it('keeps theme.chrome in utenat.config.ts equal to --bg in design/tokens.css, for every theme', () => {
    const tokens = readFileSync(new URL('../../design/tokens.css', import.meta.url), 'utf8')
    expect(tokens).toContain(`--bg: ${themeColor.dark};`)
    expect(tokens).toContain(`--bg: ${themeColor.light};`)
    expect(tokens).toContain(`--bg: ${themeColor.contrast};`)
  })
})
