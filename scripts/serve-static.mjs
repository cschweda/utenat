// Serves the generated site the way nginx does in production (deploy/nginx/utenat.conf):
// real files first, then 200.html for client-side routes, with the same headers, both
// taken from utenat.config.ts. Used by the Playwright tests, `pnpm serve`, and the
// pre-switch check in rebuild.sh. Not for production.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import utenat from '../utenat.config.ts'

const root = resolve(process.argv[2] ?? '.output/public')
const port = Number(process.argv[3] ?? utenat.dev.servePort)
// Loopback only: this is for tests and the pre-switch check in rebuild.sh, never for visitors.
const host = process.env.HOST ?? '127.0.0.1'
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
}
const { cache } = utenat.headers
const security = { 'Content-Security-Policy': utenat.headers.contentSecurityPolicy, ...utenat.headers.other }

async function file(path) {
  try { return (await stat(path)).isFile() ? path : null } catch { return null }
}

createServer(async (req, res) => {
  let url
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { res.writeHead(400).end(); return }
  const asked = normalize(join(root, url))
  if (asked !== root && !asked.startsWith(root + sep)) { res.writeHead(400).end(); return }
  if (url === utenat.deploy.healthPath) {
    // Like nginx: the health file, or 503 without it; never the app shell.
    const health = await file(join(root, 'health.json'))
    res.writeHead(health ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': cache.short, ...security })
    res.end(health ? await readFile(health) : '')
    return
  }
  const long = cache.longPaths.some(p => url.startsWith(p))
  // Like nginx: hashed paths are the file or a plain 404, never the app shell.
  const path = await file(asked) ?? await file(join(asked, 'index.html')) ?? (long ? null : join(root, '200.html'))
  if (!path) { res.writeHead(404, { 'Cache-Control': cache.short, ...security }).end(); return }
  res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream', 'Cache-Control': long ? cache.long : cache.short, ...security })
  res.end(await readFile(path))
}).listen(port, host, () => console.log(`Serving ${root} on http://${host}:${port}`))
