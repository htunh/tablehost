import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // firestore.rules.test.ts holds shared test data, not a suite.
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20_000,
  },
});
