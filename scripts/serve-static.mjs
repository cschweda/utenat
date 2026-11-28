// Serves the generated site the way nginx does in production (deploy/nginx/utenat.conf):
// real files first, then 200.html for client-side routes, with the same headers.
// Used by the Playwright tests and `pnpm serve`. Not for production.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'

const root = resolve(process.argv[2] ?? '.output/public')
const port = Number(process.argv[3] ?? 4173)
// Loopback only: this is for tests and the pre-switch check in rebuild.sh, never for visitors.
const host = process.env.HOST ?? '127.0.0.1'
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
}
const security = {
  // Keep in step with deploy/nginx/utenat.conf.
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
}

async function file(path) {
  try { return (await stat(path)).isFile() ? path : null } catch { return null }
}

createServer(async (req, res) => {
  let url
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { res.writeHead(400).end(); return }
  const asked = normalize(join(root, url))
  if (asked !== root && !asked.startsWith(root + sep)) { res.writeHead(400).end(); return }
  const path = await file(asked) ?? await file(join(asked, 'index.html')) ?? join(root, '200.html')
  const cache = /^\/(_nuxt|data)\//.test(url) ? 'public, max-age=31536000, immutable' : 'no-cache'
  res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream', 'Cache-Control': cache, ...security })
  res.end(await readFile(path))
}).listen(port, host, () => console.log(`Serving ${root} on http://${host}:${port}`))
