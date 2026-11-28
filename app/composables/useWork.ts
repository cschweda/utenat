import { loadWork } from '../../core/work.ts'
import type { Work } from '../../core/work.ts'

const cache = new Map<string, Promise<Work>>()

/**
 * Loads a work's data file once per tab. The file name carries a hash of its contents
 * (nuxt.config.ts, publishData), so the browser can keep it for a year.
 */
export function fetchWork(workId: string): Promise<Work> {
  let p = cache.get(workId)
  if (!p) {
    const url = (useRuntimeConfig().public.workUrls as Record<string, string>)[workId]
    if (!url) return Promise.reject(new Error(`No data file for ${workId}`))
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`)
      return r.json()
    }).then(loadWork)
    p.catch(() => cache.delete(workId))
    cache.set(workId, p)
  }
  return p
}
