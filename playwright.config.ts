import { defineConfig, devices } from '@playwright/test'
import utenat from './utenat.config'

const base = `http://127.0.0.1:${utenat.dev.servePort}`

// Runs against the generated site (`pnpm generate` first), served like production.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: [['list']],
  // Service workers are blocked so page.route sees every request; tests/e2e/offline.spec.ts
  // allows them for itself.
  use: { baseURL: base, serviceWorkers: 'block' },
  webServer: {
    command: `node scripts/serve-static.mjs .output/public ${utenat.dev.servePort}`,
    url: base,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 960 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
})
