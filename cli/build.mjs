// Bundles the npm package into one self-contained file, dist/chaffbroom.js: the init command,
// both products' CLIs, the workflow templates (as text) and yaml. No runtime dependencies.
// dist/ is committed like the products' bundles.
//   node build.mjs           write dist/chaffbroom.js
//   node build.mjs --check   exit 1 when the committed bundle is not what the source builds
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outfile = join(here, 'dist', 'chaffbroom.js');
const check = process.argv.includes('--check');

const result = await build({
  absWorkingDir: here,
  entryPoints: ['src/cli.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  sourcemap: false,
  legalComments: 'none',
  loader: { '.yml': 'text' },
  write: !check,
  // Some bundled CJS deps call require(); give ESM output a working require.
  banner: { js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});

if (check) {
  const built = result.outputFiles?.[0]?.text ?? '';
  let committed = '';
  try {
    committed = readFileSync(outfile, 'utf8');
  } catch {}
  if (built !== committed) {
    console.error('cli/dist/chaffbroom.js is stale: run `npm run build` and commit it');
    process.exit(1);
  }
  console.log('cli/dist/chaffbroom.js is current');
} else {
  console.log('built dist/chaffbroom.js');
}
