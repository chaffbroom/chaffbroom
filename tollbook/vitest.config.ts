// Every test runs with a global fetch that throws (test/setup.ts): a test that forgets to mock an
// API fails loudly instead of reaching the network.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['test/setup.ts'],
  },
});
