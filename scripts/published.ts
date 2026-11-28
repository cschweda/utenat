// The text files a build may publish: each library that is on, its works and their stress
// marks, named by their contents. Run after every build (pnpm generate); it fails the build
// if a text is published that should not be, so a library switched off cannot linger.

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { librariesOn, notesOn } from '../core/libraries.ts'
import { yaleVolumes } from './yale-volumes.ts'
import utenat from '../utenat.config.ts'

export interface Published { outDir: string, works: readonly { slug: string }[] }

/** Every path under /data/ the libraries given publish. */
export function expectedData(libs: readonly (readonly [string, Published])[]): Set<string> {
  const out = new Set<string>()
  for (const [id, l] of libs) {
    for (const w of l.works) {
      for (const stem of [w.slug, `${w.slug}.scansion`]) {
        const f = join(l.outDir, `${stem}.json`)
        if (existsSync(f)) out.add(`${id}/${stem}.${createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 12)}.json`)
      }
    }
  }
  return out
}

/** What is wrong with what a build published: files that should not be there, and files missing. */
export function compareData(want: ReadonlySet<string>, got: readonly string[]): { extra: string[], missing: string[] } {
  const has = new Set(got)
  return { extra: got.filter(f => !want.has(f)), missing: [...want].filter(f => !has.has(f)) }
}

if (import.meta.main) {
  const dir = join(process.argv[2] ?? '.output/public', 'data')
  const got = readdirSync(dir).flatMap(lib => readdirSync(join(dir, lib)).map(f => `${lib}/${f}`))
  const on = librariesOn(utenat.libraries, utenat.librariesOff) as [string, Published][]
  const { extra, missing } = compareData(expectedData([
    ...on,
    ...(on.some(([id]) => id === 'shakespeare') ? [['shakespeare-notes', { outDir: 'libraries/shakespeare-notes', works: notesOn(yaleVolumes.map(v => v.slug), utenat.scholarlyNotesOff).map(slug => ({ slug })) }] as const] : []),
  ]), got)
  if (extra.length || missing.length) {
    console.error(`ERROR: published texts are wrong. Should not be there: ${extra.join(', ') || 'none'}. Missing: ${missing.join(', ') || 'none'}.`)
    process.exit(1)
  }
  console.log(`Published texts: ${got.length} files, exactly those of the libraries that are on`)
}
