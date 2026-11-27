import { defineConfig } from 'vitest/config';

/**
 * The suite-level tests only (brand drift, shared-copy drift, actionlint); each product runs its
 * own. tools/test/ (the public cut, private) runs too where tools/ exists.
 */
export default defineConfig({
  test: { include: ['test/**/*.test.ts', 'tools/test/**/*.test.ts'], environment: 'node', setupFiles: ['test/setup.ts'], testTimeout: 300_000 },
});
