// Utenat's service worker: reading and drilling with no connection (docs/DESIGN.md,
// Offline). Written into the build by scripts/service-worker.ts, which fills in the
// version and the exact list of files the app needs. Plain JavaScript, no dependencies.
//
//   The app (pages, scripts, styles, fonts, icons): stored when the worker installs.
//   Texts (/data/…, content-hashed): stored the first time each is opened, or all at
//     once from Settings; kept across versions, and pruned when a text is rebuilt.
//   Page loads: the network first, then the stored app, so a deploy shows at once.
//   Anything on another site (AI providers): never touched.

const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__
const DATA = __DATA__
const APP = `utenat-app-${VERSION}`
const TEXTS = 'utenat-texts'
const SHELL = '/200.html'

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP)
    await cache.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Older versions of the app go; texts stay, except ones that have been rebuilt.
    for (const name of await caches.keys()) {
      if (name.startsWith('utenat-app-') && name !== APP) await caches.delete(name)
    }
    const texts = await caches.open(TEXTS)
    const keep = new Set(DATA)
    for (const req of await texts.keys()) {
      if (!keep.has(new URL(req.url).pathname)) await texts.delete(req)
    }
    await self.clients.claim()
  })())
})

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok) await cache.put(request, res.clone())
  return res
}

async function networkFirstPage(request) {
  try {
    const res = await fetch(request)
    return res
  }
  catch {
    const cache = await caches.open(APP)
    const url = new URL(request.url)
    return (await cache.match(url.pathname === '/' ? '/' : SHELL)) ?? (await cache.match(SHELL)) ?? Response.error()
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // AI providers and anything else: untouched
  if (url.pathname === '/version.json' || url.pathname === '/health' || url.pathname === '/sw.js') return
  if (url.pathname.startsWith('/data/')) return event.respondWith(cacheFirst(TEXTS, req))
  if (url.pathname.startsWith('/_nuxt/')) return event.respondWith(cacheFirst(APP, req))
  if (req.mode === 'navigate') return event.respondWith(networkFirstPage(req))
  event.respondWith(cacheFirst(APP, req))
})
