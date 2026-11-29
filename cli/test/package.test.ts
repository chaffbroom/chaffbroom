// The npm package as users get it: `npm pack`, install the tarball into an empty project with no
// network, and run `npx chaffbroom` from there. Also: the committed bundle is what the source
// builds, and the package carries the full licence and no runtime dependency.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../src/brand.js';

const CLI = join(import.meta.dirname, '..');
const ROOT = join(CLI, '..');
const npm = (args: string[], cwd: string) => spawnSync('npm', args, { cwd, encoding: 'utf8', env: { ...process.env, npm_config_update_notifier: 'false' } });

describe('the bundle', () => {
  it('is current (node build.mjs --check)', () => {
    const r = spawnSync(process.execPath, [join(CLI, 'build.mjs'), '--check'], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it('is one file with no import outside node: built-ins', () => {
    const text = readFileSync(join(CLI, 'dist', 'chaffbroom.js'), 'utf8');
    expect(text.startsWith('#!/usr/bin/env node\n')).toBe(true);
    const imports = [...text.matchAll(/^import .* from ["']([^"']+)["'];?$/gm)].map((m) => m[1]);
    expect(imports.every((i) => i?.startsWith('node:')), imports.join(', ')).toBe(true);
    expect(text).not.toMatch(/\brequire\(["'](?!node:)[a-z@]/);
  });
});

describe('npm pack, then run from the tarball', () => {
  const dest = mkdtempSync(join(tmpdir(), 'cb-pack-'));
  const pack = npm(['pack', '--json', '--pack-destination', dest], CLI);
  const info = pack.status === 0 ? JSON.parse(pack.stdout.slice(pack.stdout.indexOf('[')))[0] : undefined;

  it('packs exactly the bundle, the README, the package.json and the licences', () => {
    expect(pack.status, pack.stderr).toBe(0);
    expect(info.name).toBe(BRAND.npmName);
    expect(info.version).toBe(BRAND.version);
    expect(info.files.map((f: { path: string }) => f.path).sort()).toEqual(['LICENSE', 'README.md', 'THIRD-PARTY-LICENSES.md', 'dist/chaffbroom.js', 'package.json']);
    const pkg = JSON.parse(readFileSync(join(CLI, 'package.json'), 'utf8'));
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.license).toBe('FSL-1.1-ALv2');
    expect(pkg.engines.node).toBe('>=20');
    expect(pkg.bin).toEqual({ [BRAND.bin]: 'dist/chaffbroom.js' });
    expect(pkg.repository.url).toBe(`git+${BRAND.repoUrl}.git`);
    expect(readFileSync(join(CLI, 'LICENSE'), 'utf8')).toBe(readFileSync(join(ROOT, 'LICENSE'), 'utf8'));
  });

  it('installs offline and runs: --version, --help, winnow, tollbook, init --dry-run', () => {
    const project = mkdtempSync(join(tmpdir(), 'cb-npx-'));
    writeFileSync(join(project, 'package.json'), '{ "name": "tryout", "private": true }\n');
    const install = npm(['install', '--offline', '--no-audit', '--no-fund', join(dest, info.filename)], project);
    expect(install.status, install.stderr).toBe(0);
    const npx = (...args: string[]) => spawnSync('npx', ['--no-install', BRAND.bin, ...args], { cwd: project, encoding: 'utf8', env: { ...process.env, npm_config_update_notifier: 'false' } });
    expect(npx('--version').stdout.trim()).toBe(BRAND.version);
    expect(npx('--help').stdout).toContain(`${BRAND.bin} init`);
    expect(npx('winnow', '--help').stdout).toContain('--max-deletes');
    expect(npx('tollbook', 'prices').stdout).toContain('actions_linux');
    writeFileSync(join(project, 'fly.toml'), 'app = "x"\n');
    const dry = npx('init', '--dry-run');
    expect(dry.status, dry.stderr).toBe(0);
    expect(dry.stdout).toContain(`uses: ${BRAND.winnow.pinnedRef} # v${BRAND.winnow.pinnedVersion}`);
    expect(dry.stdout).toContain('gh secret set FLY_API_TOKEN');
    expect(dry.stdout).toContain('Dry run: nothing was written.');
    const winnowPlan = npx('winnow', 'plan', '-p', 'vercel');
    expect(winnowPlan.status).toBe(2); // no .winnow.yml in this project: a config error, not a crash
    expect(execFileSync('ls', ['-a', project], { encoding: 'utf8' })).not.toContain('.winnow.yml');
  });
});

describe('npm publish keeps the package as written', () => {
  // `npm pack` leaves package.json alone, but `npm publish` "auto-corrects" it and silently drops
  // a bin it considers invalid (it dropped './dist/chaffbroom.js' on 27 Nov 2026), which would
  // publish a package whose `npx chaffbroom` does nothing. The dry run shows those corrections.
  it('a publish dry run reports no corrections and keeps the bin', () => {
    const cliDir = join(import.meta.dirname, '..');
    const r = spawnSync('npm', ['publish', '--dry-run', '--ignore-scripts'], { cwd: cliDir, encoding: 'utf8', env: { ...process.env, npm_config_update_notifier: 'false' } });
    const out = `${r.stdout}\n${r.stderr}`;
    expect(out).not.toMatch(/auto-corrected|was invalid and removed/);
  }, 60_000);
});
