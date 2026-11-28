import { lexCandidates, lexChunk } from '../../core/lexicon.ts'
import type { LexEntry } from '../../core/lexicon.ts'

let index: Promise<Record<string, string>> | undefined
const chunks = new Map<string, Promise<Record<string, LexEntry[]>>>()
const json = <T>(url: string): Promise<T> => fetch(url).then((r) => {
  if (!r.ok) throw new Error(`${r.status}`)
  return r.json()
})

/** Schmidt's Shakespeare-Lexicon: downloaded two letters at a time, only when a word is looked up. */
export function useLexicon() {
  const url = (useRuntimeConfig().public.lexiconUrl as string | undefined) ?? ''
  async function lookUp(word: string): Promise<{ head: string, entries: LexEntry[] }[]> {
    index ??= json<Record<string, string>>(url)
    index.catch(() => (index = undefined))
    const addresses = await index
    const out: { head: string, entries: LexEntry[] }[] = []
    for (const key of lexCandidates(word)) {
      const c = lexChunk(key)
      if (!addresses[c]) continue
      let p = chunks.get(c)
      if (!p) {
        p = json<Record<string, LexEntry[]>>(addresses[c]!)
        p.catch(() => chunks.delete(c))
        chunks.set(c, p)
      }
      const file = await p
      if (Object.hasOwn(file, key)) out.push({ head: key, entries: file[key]! })
    }
    return out
  }
  return { on: !!url, lookUp }
}
