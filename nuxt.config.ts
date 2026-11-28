import { mkdirSync, writeFileSync } from 'node:fs'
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
    // Serves the generated manifest as a static file, in dev and in the build.
    // (Written outside .nuxt, which Nuxt empties at the start of a build.)
    (_options, nuxt) => {
      const dir = join(nuxt.options.rootDir, 'node_modules/.cache/utenat-public')
      nuxt.hook('nitro:config', (nitro) => {
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest(), null, 2) + '\n')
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
    // Type-check the tests, scripts, and configs as Node code.
    nodeTsConfig: {
      include: ['../tests/**/*.ts', '../scripts/**/*.ts', '../core/**/*.ts', '../*.config.ts'],
      // Node runs these .ts files directly, so imports name the .ts file.
      compilerOptions: { types: ['node'], allowImportingTsExtensions: true },
    },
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
