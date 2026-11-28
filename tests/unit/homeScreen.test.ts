import { describe, expect, it } from 'vitest'
import { shouldSuggestHomeScreen } from '../../app/utils/homeScreen'

const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1'
const iPadDesktopMode = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15'
const android = 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Mobile Safari/537.36'

describe('shouldSuggestHomeScreen', () => {
  it('suggests it in iPhone Safari', () => {
    expect(shouldSuggestHomeScreen({ userAgent: iPhone, maxTouchPoints: 5 })).toBe(true)
  })
  it('does not suggest it once running from the Home Screen', () => {
    expect(shouldSuggestHomeScreen({ userAgent: iPhone, maxTouchPoints: 5, standalone: true })).toBe(false)
  })
  it('treats a Mac user agent with touch as an iPad', () => {
    expect(shouldSuggestHomeScreen({ userAgent: iPadDesktopMode, maxTouchPoints: 5 })).toBe(true)
  })
  it('does not suggest it on a Mac without touch', () => {
    expect(shouldSuggestHomeScreen({ userAgent: iPadDesktopMode, maxTouchPoints: 0 })).toBe(false)
  })
  it('does not suggest it on Android, which keeps storage without installing', () => {
    expect(shouldSuggestHomeScreen({ userAgent: android, maxTouchPoints: 5 })).toBe(false)
  })
})
