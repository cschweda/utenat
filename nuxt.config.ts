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

export default defineNuxtConfig({
  compatibilityDate: '2026-11-28',
  modules: ['@nuxt/ui'],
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
    preference: 'dark', // dark by default, not the system setting
    fallback: 'dark',
    dataValue: 'theme', // sets data-theme on <html>, which design/tokens.css reads
    storageKey: 'utenat-theme',
  },
  icon: {
    provider: 'none',
    fallbackToApi: false,
    clientBundle: { scan: true, icons: uiIcons },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Utenat',
      meta: [
        { name: 'description', content: 'Read Shakespeare with help and learn it by heart.' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'utenat' },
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
