// After `nuxt generate`: writes .output/public/sw.js from scripts/sw-template.js with the
// exact files the app needs offline: the app's entry and every page, with everything they
// import, their styles, and their fonts (from Nuxt's client manifest); the page shells,
// icons, and web app manifest. Chunks only loaded on demand (the Mermaid diagrams, the
// AI providers' SDK) are left to be stored when first used.
//
//   node scripts/service-worker.ts [dir]     (run by `pnpm generate`)

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

interface Chunk { file: string, isEntry?: boolean, isDynamicEntry?: boolean, imports?: string[], css?: string[], assets?: string[], src?: string }

export const MANIFEST = 'node_modules/.cache/nuxt/.nuxt/dist/server/client.manifest.mjs'

/** The /_nuxt/ files the app needs: each entry and page, and everything they import statically. */
export function appFiles(manifest: Record<string, Chunk>): string[] {
  const out = new Set<string>()
  const seen = new Set<string>()
  const visit = (key: string) => {
    if (seen.has(key)) return
    seen.add(key)
    const c = manifest[key]
    if (!c) return
    out.add(`/_nuxt/${c.file}`)
    for (const f of [...(c.css ?? []), ...(c.assets ?? [])]) out.add(`/_nuxt/${f}`)
    for (const i of c.imports ?? []) visit(i)
  }
  for (const [key, c] of Object.entries(manifest)) {
    if (c.isEntry || (c.isDynamicEntry && (c.src ?? key).startsWith('pages/'))) visit(key)
    // Fonts are referenced from the stylesheet: always needed.
    if (/\.woff2$/.test(c.file)) out.add(`/_nuxt/${c.file}`)
  }
  return [...out].sort()
}

function* files(dir: string, base = dir): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p, base)
    else yield `/${p.slice(base.length + 1).split('\\\\').join('/')}`
  }
}

if (import.meta.main) {
  const dir = process.argv[2] ?? '.output/public'
  if (!existsSync(MANIFEST)) throw new Error(`No client manifest at ${MANIFEST}: run nuxt generate first`)
  const manifest = (await import(pathToFileURL(MANIFEST).href)).default as Record<string, Chunk>
  const all = [...files(dir)]
  // Offline, every page is answered with the app shell, which draws any page itself.
  const pages = ['/', '/200.html']
  const statics = all.filter(f => f.startsWith('/icons/') || f === '/manifest.webmanifest')
  const app = appFiles(manifest).filter(f => all.includes(f))
  const data = all.filter(f => f.startsWith('/data/'))
  const precache = [...new Set([...pages, ...statics, ...app])]
  const version = createHash('sha256').update(JSON.stringify([precache, data])).digest('hex').slice(0, 12)
  const sw = readFileSync('scripts/sw-template.js', 'utf8')
    .replace('__VERSION__', version)
    .replace('__PRECACHE__', JSON.stringify(precache))
    .replace('__DATA__', JSON.stringify(data))
  writeFileSync(join(dir, 'sw.js'), sw)
  const bytes = precache.reduce((n, f) => n + (f.endsWith('/') ? 0 : statSync(join(dir, f)).size), 0)
  console.log(`Service worker ${version}: ${precache.length} files stored on install (${(bytes / 1e6).toFixed(1)} MB); ${data.length} texts on first use`)
}
