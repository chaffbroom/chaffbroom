// Runs before `npm pack` / `npm publish`: refuses a stale bundle, then puts the full licence
// texts in the package. The root LICENSE (FSL-1.1-ALv2) is the one licence of the repository,
// so it is copied in at pack time rather than kept twice in git (cli/LICENSE is gitignored),
// and yaml, inlined into the bundle, brings its ISC notice.
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [join(here, 'build.mjs'), '--check'], { stdio: 'inherit' });

const license = join(here, '..', 'LICENSE');
if (!readFileSync(license, 'utf8').startsWith('# Functional Source License, Version 1.1, ALv2 Future License\n')) {
  throw new Error('the root LICENSE is not FSL-1.1-ALv2');
}
copyFileSync(license, join(here, 'LICENSE'));

const require = createRequire(join(here, 'package.json'));
const yamlDir = dirname(require.resolve('yaml/package.json'));
const yamlPkg = JSON.parse(readFileSync(join(yamlDir, 'package.json'), 'utf8'));
writeFileSync(
  join(here, 'THIRD-PARTY-LICENSES.md'),
  [
    '# Third-party code in dist/chaffbroom.js',
    '',
    `## yaml ${yamlPkg.version} (${yamlPkg.license})`,
    '',
    '```',
    readFileSync(join(yamlDir, 'LICENSE'), 'utf8').trim(),
    '```',
    '',
  ].join('\n'),
);
console.log('prepack: bundle current, LICENSE and THIRD-PARTY-LICENSES.md in place');
