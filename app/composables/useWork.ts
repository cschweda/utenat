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

const scansionCache = new Map<string, Promise<Record<string, string> | undefined>>()
/** The suggested stress marks of a bundled work (scripts/scansion.ts), or none. */
export function fetchScansion(workId: string): Promise<Record<string, string> | undefined> {
  let p = scansionCache.get(workId)
  if (!p) {
    const url = (useRuntimeConfig().public.scansionUrls as Record<string, string> | undefined)?.[workId]
    p = url
      ? fetch(url).then(r => (r.ok ? r.json() : undefined)).then((f: { lines?: Record<string, string> } | undefined) => f?.lines)
      : Promise.resolve(undefined)
    p.catch(() => scansionCache.delete(workId))
    scansionCache.set(workId, p)
  }
  return p
}
