import { parse } from 'yaml';
// scripts/pin-actions.mjs: the npm package can only pin an Action release that exists. It reads
// the v<version> tag of each Action repo (local bare repos here; no network) into brand.json,
// and --check (the Release workflow) fails when a pin is not that tag's commit.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const SCRIPT = join(ROOT, 'scripts', 'pin-actions.mjs');
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8' }).trim();

/** Bare repos <base>winnow.git and <base>tollbook.git, each with v<version> (lightweight or annotated) and v0. */
function world(version: string) {
  const dir = mkdtempSync(join(tmpdir(), 'cb-pin-'));
  const commits: Record<string, string> = {};
  for (const slug of ['winnow', 'tollbook']) {
    const work = join(dir, `${slug}-work`);
    execFileSync('git', ['init', '-q', work]);
    writeFileSync(join(work, 'action.yml'), `name: ${slug}\n`);
    git(work, 'add', '-A');
    git(work, 'commit', '-q', '-m', 'one');
    commits[slug] = git(work, 'rev-parse', 'HEAD');
    if (slug === 'winnow') git(work, 'tag', `v${version}`);
    else git(work, 'tag', '-a', '-m', 'annotated', `v${version}`);
    git(work, 'tag', 'v0');
    execFileSync('git', ['clone', '-q', '--bare', work, join(dir, `${slug}.git`)]);
  }
  const brand = JSON.parse(readFileSync(join(ROOT, 'brand.json'), 'utf8'));
  for (const p of Object.values(brand.products) as { version: string }[]) p.version = version;
  const brandPath = join(dir, 'brand.json');
  writeFileSync(brandPath, JSON.stringify(brand, null, 2) + '\n');
  return { base: `${dir}/`, brandPath, commits };
}

const pin = (w: { base: string; brandPath: string }, ...extra: string[]) =>
  spawnSync(process.execPath, [SCRIPT, '--repo-base', w.base, '--brand', w.brandPath, ...extra], { encoding: 'utf8' });

describe('pin-actions', () => {
  it('writes the commit of each v<version> tag (annotated tags peeled), then --check passes', () => {
    const w = world('9.8.7');
    expect(pin(w, '--check').status, 'the pins still name the old release').toBe(1);
    const r = pin(w);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const brand = JSON.parse(readFileSync(w.brandPath, 'utf8'));
    expect(brand.products.winnow.actionPin).toEqual({ version: '9.8.7', commit: w.commits.winnow });
    expect(brand.products.tollbook.actionPin).toEqual({ version: '9.8.7', commit: w.commits.tollbook });
    const check = pin(w, '--check');
    expect(check.status).toBe(0);
    expect(check.stdout).toContain(`chaffbroom/tollbook@${w.commits.tollbook} # v9.8.7: pinned`);
  });

  it('refuses when an Action repo has no tag for the version: publish the Action repos first', () => {
    const w = world('1.2.3');
    const brand = JSON.parse(readFileSync(w.brandPath, 'utf8'));
    brand.products.tollbook.version = '1.2.4';
    writeFileSync(w.brandPath, JSON.stringify(brand, null, 2) + '\n');
    const before = readFileSync(w.brandPath, 'utf8');
    const r = pin(w);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('chaffbroom/tollbook has no tag v1.2.4: publish the Action repos first');
    expect(readFileSync(w.brandPath, 'utf8'), 'nothing written').toBe(before);
  });

  it('--check fails on a pin that is not the tag commit', () => {
    const w = world('2.0.0');
    expect(pin(w).status).toBe(0);
    const brand = JSON.parse(readFileSync(w.brandPath, 'utf8'));
    brand.products.winnow.actionPin.commit = 'f'.repeat(40);
    writeFileSync(w.brandPath, JSON.stringify(brand, null, 2) + '\n');
    const r = pin(w, '--check');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`winnow.actionPin is 2.0.0 ${'f'.repeat(40)}, but chaffbroom/winnow@v2.0.0 is ${w.commits.winnow}`);
  });

  it('the Release workflow runs --check before it publishes', () => {
    const wf = readFileSync(join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
    const check = wf.indexOf('node scripts/pin-actions.mjs --check');
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(wf.indexOf('npm publish'));
  });
});

// Finding 6: the job that runs third-party code (npm ci, the tests) never holds the OIDC token.
describe('release.yml', () => {
  it('builds and tests without id-token; publishes only the packed tarball, in the npm environment', () => {
    const wf = parse(readFileSync(join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8')) as any;
    expect(Object.keys(wf.jobs)).toEqual(['build', 'publish']);
    const { build, publish } = wf.jobs;
    expect(build.permissions).toEqual({ contents: 'read' });
    expect(build.environment).toBeUndefined();
    expect(wf.permissions).toEqual({ contents: 'read' });
    const runs = (job: any) => job.steps.map((s: any) => `${s.uses ?? ''} ${s.run ?? ''}`).join('\n');
    expect(runs(build)).toMatch(/npm ci/);
    expect(runs(build)).not.toMatch(/npm publish/);
    expect(publish.environment).toBe('npm');
    expect(publish.permissions).toEqual({ 'id-token': 'write' });
    expect(publish.needs).toBe('build');
    expect(runs(publish)).not.toMatch(/actions\/checkout|npm ci|npm run|npm install (?!-g --ignore-scripts npm@)/);
    expect(runs(publish)).toMatch(/sha256sum -c/);
    expect(runs(publish)).toMatch(/npm publish "\.\/pkg\/\$TARBALL" --provenance/);
    for (const job of [build, publish]) for (const s of job.steps) if (s.uses) expect(s.uses).toMatch(/@[0-9a-f]{40}$/);
  });
});

// npm reads a bare `a/b` argument as a GitHub repository (`github:a/b`), not a file: the 0.5.0
// publish job ran `git ls-remote ssh://git@github.com/pkg/<tarball>.git` and failed. Every
// path an npm command takes in a workflow, template or step must start with ./, ../ or /.
describe('npm path arguments in workflows', () => {
  const files = execFileSync('git', ['ls-files', '*.yml', '*.yaml'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

  it('never a bare a/b (it would be fetched from GitHub)', () => {
    const bad: string[] = [];
    for (const f of files) {
      for (const [i, line] of readFileSync(join(ROOT, f), 'utf8').split('\n').entries()) {
        const m = /\bnpm (?:publish|install|i|add|exec|pack)\b(.*)$/.exec(line.replace(/#.*$/, ''));
        if (!m) continue;
        for (const raw of m[1]!.trim().split(/\s+/)) {
          const a = raw.replace(/^["']|["']$/g, '');
          const prev = m[1]!.trim().split(/\s+/)[m[1]!.trim().split(/\s+/).indexOf(raw) - 1];
          if (!a || a.startsWith('-') || a.startsWith('@') || a.includes('://') || /^--/.test(prev ?? '')) continue;
          if (a.includes('/') && !/^(\.{1,2}\/|\/)/.test(a)) bad.push(`${f}:${i + 1}: ${a}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
