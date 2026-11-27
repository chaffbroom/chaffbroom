// Bundles the CLI and the GitHub Action entry into self-contained ESM files under dist/.
// dist/ is committed so the Action runs without `npm install` on the runner.
import { build } from 'esbuild';

const common = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  sourcemap: false,
  legalComments: 'none',
  // Some bundled CJS deps call require(); give ESM output a working require.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
};

await build({ ...common, entryPoints: ['src/cli.ts'], outfile: 'dist/cli.js',
  banner: { js: '#!/usr/bin/env node\n' + common.banner.js } });
await build({ ...common, entryPoints: ['src/action.ts'], outfile: 'dist/index.js' });
console.log('built dist/cli.js and dist/index.js');
