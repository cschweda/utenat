import { defineConfig } from 'vitest/config'

// Unit tests for framework-free code. Browser behavior is covered by Playwright in tests/e2e.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'core/**/*.test.ts', 'scripts/**/*.test.ts', 'relay/**/*.test.ts'],
    environment: 'node',
  },
})
