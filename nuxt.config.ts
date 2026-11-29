import { libraries } from './app/libraries.ts'
import { notesOn } from './core/libraries.ts'
import { lexiconFiles } from './scripts/published.ts'
import { yaleVolumes } from './scripts/yale-volumes.ts'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import utenat from './utenat.config'

// Settings live in utenat.config.ts. This file is wiring: change settings there.

// Icons Nuxt UI's own components use. Listed so they are bundled into the
// client; the remote Iconify API is switched off below.
const uiIcons = [
  'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up', 'arrow-up-right', 'check',
  'chevron-down', 'chevron-left', 'chevron-right', 'chevron-up', 'chevrons-left', 'chevrons-right',
  'circle-alert', 'circle-check', 'circle-x', 'copy', 'copy-check', 'ellipsis', 'eye', 'eye-off',
  'file', 'folder', 'folder-open', 'grip-vertical', 'hash', 'info', 'lightbulb', 'loader-circle',
  'menu', 'minus', 'monitor', 'moon', 'panel-left-close', 'panel-left-open', 'pencil', 'plus',
  'rotate-ccw', 'search', 'square', 'star', 'sun', 'trash', 'triangle-alert', 'upload', 'x',
].map(name => `lucide:${name}`)

/**
 * Publishes each converted work under /data/ with a hash of its contents in the name,
 * so nginx can cache it for a year (utenat.config.ts, headers.cache). Returns the
 * table the app uses to find each work: "shakespeare/macbeth" → "/data/shakespeare/macbeth.1a2b3c4d5e6f.json".
 */
function publishData(publicDir: string): { works: Record<string, string>, scansion: Record<string, string>, notes: Record<string, string>, lexicon: string } {
  const works: Record<string, string> = {}
  const scansion: Record<string, string> = {}
  const publish = (library: string, file: string, stem: string) => {
    const buf = readFileSync(file)
    const name = `${stem}.${createHash('sha256').update(buf).digest('hex').slice(0, 12)}.json`
    writeFileSync(join(publicDir, 'data', library, name), buf)
    return `/data/${library}/${name}`
  }
  // Emptied first: this folder outlives a build, and a text left in it would still be published.
  rmSync(join(publicDir, 'data'), { recursive: true, force: true })
  for (const [library, lib] of libraries()) {
    mkdirSync(join(publicDir, 'data', library), { recursive: true })
    for (const w of lib.works) {
      works[`${library}/${w.slug}`] = publish(library, join(lib.outDir, `${w.slug}.json`), w.slug)
      // The suggested stress marks (scripts/scansion.ts), when the work has verse.
      const marks = join(lib.outDir, `${w.slug}.scansion.json`)
      if (existsSync(marks)) scansion[`${library}/${w.slug}`] = publish(library, marks, `${w.slug}.scansion`)
    }
  }
  // The Yale Shakespeare's notes, for the plays whose notes are on (scripts/yale.ts).
  const notes: Record<string, string> = {}
  if (libraries().some(([id]) => id === 'shakespeare')) {
    mkdirSync(join(publicDir, 'data', 'shakespeare-notes'), { recursive: true })
    for (const slug of notesOn(yaleVolumes.map(v => v.slug), utenat.scholarlyNotesOff)) {
      notes[`shakespeare/${slug}`] = publish('shakespeare-notes', join('libraries/shakespeare-notes', `${slug}.json`), slug)
    }
  }
  // Schmidt's Shakespeare-Lexicon, in files by first two letters, with an index of their addresses.
  let lexicon = ''
  if (!utenat.lexiconOff && libraries().some(([id]) => id === 'shakespeare')) {
    mkdirSync(join(publicDir, 'data', 'lexicon'), { recursive: true })
    const index: Record<string, string> = {}
    for (const f of lexiconFiles()) index[f] = publish('lexicon', join('libraries/lexicon', `${f}.json`), f)
    const buf = JSON.stringify(index)
    lexicon = `/data/lexicon/index.${createHash('sha256').update(buf).digest('hex').slice(0, 12)}.json`
    writeFileSync(join(publicDir, lexicon), buf)
  }
  return { works, scansion, notes, lexicon }
}

/** The web app manifest, written at build time from utenat.config.ts. */
function manifest() {
  return {
    name: utenat.site.name,
    short_name: utenat.site.shortName,
    description: utenat.site.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: utenat.theme.chrome.dark,
    theme_color: utenat.theme.chrome.dark,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

export default defineNuxtConfig({
  compatibilityDate: '2026-11-28',
  modules: [
    '@nuxt/ui',
    // Serves the generated manifest and the play data as static files, in dev and in
    // the build. (Written outside .nuxt, which Nuxt empties at the start of a build.)
    (_options, nuxt) => {
      const dir = join(nuxt.options.rootDir, 'node_modules/.cache/utenat-public')
      mkdirSync(dir, { recursive: true })
      // Nuxt types runtime config from its values; the table is keyed by any work id.
      const published = publishData(dir)
      ;(nuxt.options.runtimeConfig.public as Record<string, unknown>).workUrls = published.works
      ;(nuxt.options.runtimeConfig.public as Record<string, unknown>).scansionUrls = published.scansion
      ;(nuxt.options.runtimeConfig.public as Record<string, unknown>).notesUrls = published.notes
      ;(nuxt.options.runtimeConfig.public as Record<string, unknown>).lexiconUrl = published.lexicon
      ;(nuxt.options.runtimeConfig.public as Record<string, unknown>).appVersion = JSON.parse(readFileSync(join(nuxt.options.rootDir, 'package.json'), 'utf8')).version
      nuxt.hook('nitro:config', (nitro) => {
        writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest(), null, 2) + '\n')
        // Served at utenat.deploy.healthPath (nginx and scripts/serve-static.mjs).
        writeFileSync(join(dir, 'health.json'), JSON.stringify({ status: 'ok', service: utenat.site.shortName }) + '\n')
        nitro.publicAssets ||= []
        nitro.publicAssets.push({ dir, maxAge: 0 })
      })
    },
  ],
  // Static files, rendered in the browser: `nuxt generate` writes index.html and 200.html.
  ssr: false,
  css: ['~/assets/css/main.css'],
  devtools: { enabled: false },
  telemetry: false,
  typescript: {
    strict: true,
    // core/ is plain TypeScript that Node also runs directly, so its imports name .ts files.
    tsConfig: { compilerOptions: { allowImportingTsExtensions: true } },
    // Type-check the tests, scripts, and configs as Node code.
    nodeTsConfig: {
      include: ['../tests/**/*.ts', '../scripts/**/*.ts', '../core/**/*.ts', '../relay/**/*.ts', '../*.config.ts'],
      // Node runs these .ts files directly, so imports name the .ts file.
      compilerOptions: { types: ['node'], allowImportingTsExtensions: true },
    },
  },

  nitro: {
    // "/" already writes index.html. Prerendering "/index.html" as well wrote the same
    // file twice at once, and the race could leave stray bytes after </html>, shown as
    // text that pushed phone pages wider than the screen.
    prerender: { ignore: ['/index.html'] },
  },

  runtimeConfig: {
    // public.appVersion: the package version, shown in the bottom bar until the deployed
    // version.json (which adds the commit) has been read. Set below with workUrls.
    // Filled in at build time by publishData (above): work id → hashed /data/ URL.
    public: { workUrls: {} as Record<string, string> },
  },

  ui: {
    fonts: false, // fonts are self-hosted from assets/fonts via design/tokens.css
  },
  colorMode: {
    preference: utenat.theme.default, // not the system setting
    fallback: utenat.theme.default,
    dataValue: 'theme', // sets data-theme on <html>, which design/tokens.css reads
    storageKey: utenat.theme.storageKey,
  },
  icon: {
    provider: 'none',
    fallbackToApi: false,
    clientBundle: { scan: true, icons: uiIcons },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: utenat.site.name,
      meta: [
        { name: 'description', content: utenat.site.description },
        // The social card. No og:url: a shared page keeps its own address. The hash makes
        // sites that cache the image by address fetch a new one when it changes.
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: utenat.site.name },
        { property: 'og:title', content: 'Utenat: learn it by heart' },
        { property: 'og:description', content: utenat.site.description },
        { property: 'og:image', content: `${utenat.site.url}/${utenat.site.card.file}?v=${createHash('sha256').update(readFileSync(`public/${utenat.site.card.file}`)).digest('hex').slice(0, 12)}` },
        { property: 'og:image:type', content: 'image/png' },
        { property: 'og:image:width', content: String(utenat.site.card.width) },
        { property: 'og:image:height', content: String(utenat.site.card.height) },
        { property: 'og:image:alt', content: utenat.site.card.alt },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: utenat.site.shortName },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black' },
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/icon-192.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' },
      ],
    },
  },
})
