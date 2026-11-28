import { expect, test } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })

test('the library lists Donne, Milton, and Blake beside Shakespeare', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Donne/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Songs of Innocence and of Experience' })).toBeVisible()
  await page.getByRole('link', { name: 'Paradise Lost' }).click()
  await expect(page).toHaveURL(/\/milton\/paradise-lost$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Book I')
  await expect(page.getByText('Of Man’s first disobedience, and the fruit')).toBeVisible()
})

test('a Donne poem shows its title, stanzas, and the contents by part', async ({ page }) => {
  await page.goto('/donne/poems/the-flea')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The Flea')
  await expect(page.getByText('Marke but this flea, and marke in this,')).toBeVisible()
  if ((page.viewportSize()?.width ?? 1440) >= 900) {
    const contents = page.getByRole('navigation', { name: 'Contents' })
    await expect(contents.getByRole('heading', { name: 'Holy Sonnets' })).toBeVisible()
    await contents.getByRole('link', { name: 'Holy Sonnet X: Death be not proud' }).click()
    await expect(page).toHaveURL(/\/donne\/poems\/death-be-not-proud$/)
    await expect(page.getByText('Death be not proud, though some have called thee')).toBeVisible()
  }
})

test('a Milton line link opens at the line, and the pager names the books', async ({ page }) => {
  await page.goto('/milton/paradise-lost/1#263')
  await expect(page.locator('[id="263"]')).toContainText('Better to reign in Hell than serve in Heaven.')
  await expect(page.locator('[id="263"]')).toBeInViewport()
  await expect(page.getByRole('link', { name: /Book II →/ })).toBeVisible()
})

test('a poem can be learned: Learn this from a line opens it as a passage', async ({ page }) => {
  await page.goto('/donne/poems/death-be-not-proud')
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/donne\/poems\/learn\//)
  await expect(page.getByText('Death be not proud, though some have called thee')).toBeVisible()
  await page.getByRole('link', { name: 'Hide' }).first().click()
  await expect(page.getByRole('button', { name: 'Line!' })).toBeVisible()
})

for (const path of ['/donne/poems/the-flea', '/milton/paradise-lost/4', '/blake/songs/the-tyger', '/king-james/psalms/23']) {
  for (const theme of ['dark', 'light'] as const) {
    test(`${path} passes axe in the ${theme} theme`, async ({ page }) => {
      await page.goto(path)
      await page.locator('[id="1"]').waitFor()
      if (theme === 'light') {
        await page.getByRole('button', { name: /Switch to light/ }).first().click()
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      }
      await expectNoAxeViolations(page)
    })
  }
}

test('Paradise Lost shows each book’s Argument before its first line, and Play reads only the poem', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: unknown }).__UTENAT_FAKE_SPEECH__ = { voices: [{ id: 'gb', name: 'Daniel', lang: 'en-GB', local: true }], ms: 5 }
  })
  await page.goto('/milton/paradise-lost/9')
  await expect(page.getByText('The Argument', { exact: true })).toBeVisible()
  await expect(page.getByText(/returns as a mist by night into Paradise/)).toBeVisible()
  if ((page.viewportSize()?.width ?? 1440) >= 900) {
    await page.getByRole('button', { name: 'Play' }).click()
    await expect.poll(() => page.evaluate(() => ((window as unknown as { __utenatSpoken?: { text: string }[] }).__utenatSpoken ?? [])[0]?.text)).toBe('No more of talk where God or Angel guest')
  }
})

test('Blake’s Songs keep his spelling, and the Tyger can be learned', async ({ page }) => {
  await page.goto('/blake/songs/the-tyger')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The Tyger')
  await expect(page.getByText('Tyger Tyger, burning bright,')).toBeVisible()
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/blake\/songs\/learn\//)
})
