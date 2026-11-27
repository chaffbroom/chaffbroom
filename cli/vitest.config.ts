// Every test runs with a global fetch that throws (../test/setup.ts). Templates and the example
// config are imported as text, as esbuild's `text` loader does in build.mjs.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      name: 'yml-as-text',
      transform(code, id) {
        if (id.endsWith('.yml')) return { code: `export default ${JSON.stringify(code)};`, map: null };
        return undefined;
      },
    },
  ],
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['../test/setup.ts'],
    testTimeout: 120_000,
  },
});
