// After `nuxt generate`: gives every generated page its own Content Security Policy for
// scripts, naming the SHA-256 hash of each inline script it contains (security audit
// 2026-11-28, R5). The browser enforces this together with the header nginx sends, so a
// script runs only if both allow it: the header's 'unsafe-inline' is no longer enough on
// its own, and only the exact inline scripts the build wrote can run. The hashes change
// with every build, which is why they live in the page and not in the nginx config.
//
//   node scripts/csp-hashes.ts [dir]     (default .output/public; run by `pnpm generate`)

import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const INLINE = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g
const MARK = 'data-utenat-csp'

/** The hashes of a page's inline scripts that run (not JSON data blocks). */
export function inlineHashes(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(INLINE)) {
    const attrs = m[1] ?? ''
    if (/type="application\/json"/.test(attrs)) continue
    out.push(`'sha256-${createHash('sha256').update(m[2] ?? '', 'utf8').digest('base64')}'`)
  }
  return [...new Set(out)]
}

/** The page with its script policy as the first thing in <head>, replacing any earlier one. */
export function withScriptPolicy(html: string): string {
  const clean = html.replace(new RegExp(`<meta ${MARK}[^>]*>`, 'g'), '')
  const policy = `script-src 'self' ${inlineHashes(clean).join(' ')}; object-src 'none'; base-uri 'self'`
  const meta = `<meta ${MARK} http-equiv="Content-Security-Policy" content="${policy}">`
  if (!/<head>/.test(clean)) throw new Error('No <head> to put the script policy in')
  return clean.replace('<head>', `<head>${meta}`)
}

function* htmlFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* htmlFiles(p)
    else if (name.endsWith('.html')) yield p
  }
}

if (import.meta.main) {
  const dir = process.argv[2] ?? '.output/public'
  let n = 0
  for (const f of htmlFiles(dir)) {
    writeFileSync(f, withScriptPolicy(readFileSync(f, 'utf8')))
    n++
  }
  console.log(`Script policy with inline hashes written into ${n} pages under ${dir}`)
}
