import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['sim/test/**/*.test.ts', 'client/src/**/*.test.ts'],
    environment: 'node',
    // The whole-game soak tests run in parallel with the rest; on a busy machine the short sims can pass 5 s.
    testTimeout: 30000,
  },
})
