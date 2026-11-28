import { expect, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

// WCAG 2.4.11, Focus Not Obscured: the bar at the bottom of a phone must not cover what has focus.
for (const size of [{ width: 320, height: 640 }, { width: 390, height: 844 }]) {
  test(`tabbing through a scene never leaves focus behind the Say it strip (${size.width}px)`, async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'The strip is phone-only')
    await page.setViewportSize(size)
    await page.goto('/shakespeare/macbeth/1.7')
    await page.locator('[id="1"]').waitFor()
    await page.locator('.strip').first().waitFor()
    const covered: string[] = []
    let checked = 0
    for (let i = 0; i < 70; i++) {
      await page.keyboard.press('Tab')
      const r = await page.evaluate(() => {
        const e = document.activeElement
        const strip = document.querySelector('.strip')
        if (!e || e === document.body || !strip || strip.contains(e) || !e.closest('main')) return undefined
        return { name: e.getAttribute('aria-label') ?? e.textContent!.trim(), over: e.getBoundingClientRect().bottom - strip.getBoundingClientRect().top }
      })
      if (!r) continue
      checked++
      if (r.over > 0) covered.push(`${r.name} (${Math.round(r.over)}px)`)
    }
    expect(checked).toBeGreaterThan(30)
    expect(covered).toEqual([])
  })
}
