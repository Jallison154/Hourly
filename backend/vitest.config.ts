import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Route tests hit SQLite through the full Express stack; first request can be slow on cold start
    testTimeout: 20000,
    include: ['src/**/*.test.ts', 'src/**/__tests__/**/*.test.ts'],
    exclude: ['**/clockState.integration.ts', '**/timezone.test.ts'],
  },
})
