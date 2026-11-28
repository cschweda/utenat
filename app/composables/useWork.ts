import { loadWork } from '../../core/work.ts'
import type { Work } from '../../core/work.ts'
import { getText } from '~/storage/repo'

const cache = new Map<string, Promise<Work>>()

/**
 * Loads a work once per tab. A bundled work comes from its data file, whose name carries
 * a hash of its contents (nuxt.config.ts, publishData), so the browser can keep it for a
 * year. One of your own texts ("mine/<id>") comes from this browser's storage.
 */
export function fetchWork(workId: string): Promise<Work> {
  let p = cache.get(workId)
  if (!p) {
    if (workId.startsWith('mine/')) {
      p = getText(useDb(), workId.slice(5)).then((row) => {
        if (!row) throw new Error(`No text ${workId}`)
        return loadWork(row.file)
      })
    }
    else {
      const url = (useRuntimeConfig().public.workUrls as Record<string, string>)[workId]
      if (!url) return Promise.reject(new Error(`No data file for ${workId}`))
      p = fetch(url).then((r) => {
        if (!r.ok) throw new Error(`${url}: ${r.status}`)
        return r.json()
      }).then(loadWork)
    }
    p.catch(() => cache.delete(workId))
    cache.set(workId, p)
  }
  return p
}

/** Forgets a loaded work, after it is deleted. */
export function forgetWork(workId: string) {
  cache.delete(workId)
}
