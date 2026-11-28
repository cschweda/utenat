import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { otherTheme, themeColor } from '../../app/utils/theme'

describe('theme', () => {
  it('switches between the two phase 1 themes', () => {
    expect(otherTheme('dark')).toBe('light')
    expect(otherTheme('light')).toBe('dark')
  })
  it('uses the page colors from design/tokens.css for the browser chrome', () => {
    const tokens = readFileSync(new URL('../../design/tokens.css', import.meta.url), 'utf8')
    expect(tokens).toContain(`--bg: ${themeColor.dark};`)
    expect(tokens).toContain(`--bg: ${themeColor.light};`)
  })
})
