import { libraries } from '../../app/libraries'
import { expect, test } from '@playwright/test'
import utenat from '../../utenat.config'
import { expectNoAxeViolations } from './axe'

test('every bundled work is published under /data/ with a content hash, cached for a year', async ({ page, request }) => {
  await page.goto('/')
  const urls = await page.evaluate(() => (window as unknown as { __NUXT__: { config: { public: { workUrls: Record<string, string> } } } }).__NUXT__.config.public.workUrls)
  const expected = libraries().flatMap(([lib, l]) => (l.works as readonly { slug: string }[]).map(w => `${lib}/${w.slug}`))
  expect(Object.keys(urls).sort()).toEqual(expected.sort())
  for (const [id, url] of Object.entries(urls)) {
    expect(url, id).toMatch(/^\/data\/[a-z-]+\/[a-z0-9-]+\.[0-9a-f]{12}\.json$/)
    const res = await request.get(url)
    expect(res.ok(), url).toBe(true)
    expect(res.headers()['cache-control']).toBe(utenat.headers.cache.long)
    const data = await res.json()
    expect(data.work.id).toBe(id)
  }
})

test('the library shows what this browser has saved, and it survives a reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('progress-macbeth')).toHaveText('Nothing saved yet')
  // Save a passage the way the app will: into the passages store of the utenat database.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('utenat')
    open.onsuccess = () => {
      const tx = open.result.transaction('passages', 'readwrite')
      tx.objectStore('passages').put({ id: 'p1', workId: 'shakespeare/macbeth', from: 'w0066730', to: 'w0067470', sourceVersion: 'x', title: 'If it were done', created: '2026-12-01T00:00:00Z' })
      tx.oncomplete = () => { open.result.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
    open.onerror = () => reject(open.error)
  }))
  await page.reload()
  await expect(page.getByTestId('progress-macbeth')).toHaveText('1 passage saved')
  await expect(page.getByTestId('progress-hamlet')).toHaveText('Nothing saved yet')
  await expectNoAxeViolations(page)
})
