// `init` shows before it writes, writes only with --yes, never with --dry-run, never asks for
// or writes a secret, and writes workflows that use the Marketplace action refs and lint clean.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { parseConfig } from '../../winnow/src/config.js';
import { BRAND } from '../src/brand.js';
import { detectProviders, init, prWorkflows, winnowConfig } from '../src/init.js';

const ROOT = join(import.meta.dirname, '..', '..');
const has = (cmd: string) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0;

function repo(files: Record<string, string> = {}, remote = 'git@github.com:acme/shop.git'): string {
  const dir = mkdtempSync(join(tmpdir(), 'cb-init-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  if (remote) execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: dir });
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  return dir;
}

async function run(dir: string, ...argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await init(argv, { cwd: dir, stdout: (s) => out.push(s), stderr: (s) => err.push(s) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const ciWorkflow = 'name: CI\non:\n  pull_request:\n  push:\n    branches: [main]\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - run: "true"\n';
const listing = (dir: string) => (existsSync(join(dir, '.github', 'workflows')) ? readdirSync(join(dir, '.github', 'workflows')).sort() : []);

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe('init', () => {
  it('without --yes it shows every file and writes nothing', async () => {
    const dir = repo({ 'vercel.json': '{}', '.github/workflows/ci.yml': ciWorkflow });
    const r = await run(dir);
    expect(r.code).toBe(0);
    for (const f of ['.winnow.yml', '.github/workflows/winnow.yml', '.github/workflows/tollbook-pr.yml', '.github/workflows/tollbook-weekly.yml']) {
      expect(r.out).toContain(`create    ${f}`);
      expect(r.out).toContain(`--- ${f}`);
    }
    expect(r.out).toContain(`uses: ${BRAND.winnow.actionRef}`);
    expect(r.out).toContain(`uses: ${BRAND.tollbook.actionRef}`);
    expect(r.out).toContain('Nothing written yet. To write these files: npx chaffbroom init --yes');
    expect(existsSync(join(dir, '.winnow.yml'))).toBe(false);
    expect(listing(dir)).toEqual(['ci.yml']);
  });

  it('--dry-run writes nothing, even with --yes', async () => {
    const dir = repo({ 'fly.toml': 'app = "x"\n' });
    const r = await run(dir, '--yes', '--dry-run');
    expect(r.code).toBe(0);
    expect(r.out).toContain('Dry run: nothing was written.');
    expect(existsSync(join(dir, '.winnow.yml'))).toBe(false);
    expect(listing(dir)).toEqual([]);
  });

  it('--yes writes the files; the workflows use the Marketplace refs and only the providers found', async () => {
    const dir = repo({ 'vercel.json': '{}', 'fly.toml': 'app = "x"\n', '.github/workflows/ci.yml': ciWorkflow });
    const r = await run(dir, '--yes');
    expect(r.code, r.err).toBe(0);
    expect(listing(dir)).toEqual(['ci.yml', 'tollbook-pr.yml', 'tollbook-weekly.yml', 'winnow.yml']);
    const winnow = readFileSync(join(dir, '.github/workflows/winnow.yml'), 'utf8');
    expect(winnow).toContain(`uses: ${BRAND.winnow.actionRef}`);
    expect(winnow).toContain('WINNOW_MODE: plan');
    expect([...winnow.matchAll(/secrets\.(\w+)/g)].map((m) => m[1])).toEqual(['VERCEL_TOKEN', 'FLY_API_TOKEN']);
    const pr = parse(readFileSync(join(dir, '.github/workflows/tollbook-pr.yml'), 'utf8'));
    expect(pr.on.workflow_run.workflows).toEqual(['CI']);
    expect(pr.jobs.cost.steps[1].uses).toBe(BRAND.tollbook.actionRef);
    const config = readFileSync(join(dir, '.winnow.yml'), 'utf8');
    const parsed = parseConfig(config);
    expect(Object.keys(parsed.providers).sort()).toEqual(['fly', 'vercel']);
    expect(config).toContain('repo: acme/shop');
    expect(r.out).toMatch(/^wrote \.github\/workflows\/winnow\.yml$/m);
  });

  it('never asks for a secret and never writes one: it prints `gh secret set NAME` lines only', async () => {
    const dir = repo({ 'railway.toml': '', 'wrangler.toml': 'name = "w"\nmain = "src/index.ts"\n' });
    process.env.RAILWAY_TOKEN = 'rw-secret-value-123';
    process.env.CLOUDFLARE_API_TOKEN = 'cf-secret-value-456';
    const r = await run(dir, '--yes');
    expect(r.code).toBe(0);
    const secretLines = r.out.split('\n').filter((l) => l.includes('gh secret set'));
    expect(secretLines.map((l) => l.trim())).toEqual(['gh secret set RAILWAY_TOKEN --repo acme/shop', 'gh secret set CLOUDFLARE_API_TOKEN --repo acme/shop']);
    const written = ['.winnow.yml', ...listing(dir).map((f) => `.github/workflows/${f}`)].map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
    for (const text of [r.out, r.err, written]) {
      expect(text).not.toContain('rw-secret-value-123');
      expect(text).not.toContain('cf-secret-value-456');
      expect(text).not.toMatch(/paste|enter (your|the) (token|key)/i);
    }
    // the only secret material in the files is the ${{ secrets.NAME }} reference
    expect(written.replace(/\$\{\{ secrets\.[A-Z_]+ \}\}/g, '')).not.toMatch(/secrets\.|_TOKEN:|_KEY:/);
  });

  it('keeps a file that exists and differs, unless --force; reports one that is unchanged', async () => {
    const dir = repo({ 'vercel.json': '{}', '.github/workflows/winnow.yml': 'name: mine\n' });
    let r = await run(dir, '--yes', '--only', 'winnow');
    expect(r.out).toContain('keep      .github/workflows/winnow.yml   (exists and differs; --force overwrites it)');
    expect(readFileSync(join(dir, '.github/workflows/winnow.yml'), 'utf8')).toBe('name: mine\n');
    expect(r.out).toContain('wrote .winnow.yml');
    r = await run(dir, '--yes', '--only', 'winnow');
    expect(r.out).toContain('unchanged .winnow.yml');
    r = await run(dir, '--yes', '--only', 'winnow', '--force');
    expect(r.out).toContain('overwrite .github/workflows/winnow.yml');
    expect(readFileSync(join(dir, '.github/workflows/winnow.yml'), 'utf8')).toContain(BRAND.winnow.actionRef);
  });

  it('--provider overrides detection; no provider skips Winnow; no PR workflow skips the PR cost file', async () => {
    const dir = repo({}, '');
    let r = await run(dir, '--yes');
    expect(r.out).toContain('Winnow: no preview provider found');
    expect(r.out).toContain('the PR cost comment is skipped');
    expect(listing(dir)).toEqual(['tollbook-weekly.yml']);
    expect(r.out).not.toContain('gh secret set');
    r = await run(dir, '--yes', '--provider', 'neon,supabase', '--pr-workflow', 'Build', '--pr-workflow', 'Test');
    expect(readFileSync(join(dir, '.github/workflows/winnow.yml'), 'utf8')).toMatch(/NEON_API_KEY[\s\S]*SUPABASE_ACCESS_TOKEN/);
    expect(parse(readFileSync(join(dir, '.github/workflows/tollbook-pr.yml'), 'utf8')).on.workflow_run.workflows).toEqual(['Build', 'Test']);
    expect(r.out).toContain('gh secret set NEON_API_KEY\n');
  });

  it('usage errors exit 2', async () => {
    const dir = repo();
    expect((await run(dir, '--provider', 'heroku')).code).toBe(2);
    expect((await run(dir, '--only', 'both')).code).toBe(2);
    expect((await run(dir, '--bogus')).code).toBe(2);
    expect((await run(dir, '--dir', join(dir, 'missing'))).code).toBe(2);
    expect((await run(dir, 'extra')).code).toBe(2);
    const help = await run(dir, '--help');
    expect(help.code).toBe(0);
    expect(help.out).toContain('--dry-run');
  });

  it('detects providers and PR workflows from the repository', () => {
    const dir = repo({
      'vercel.json': '{}', 'supabase/config.toml': '', 'wrangler.jsonc': '{ "pages_build_output_dir": "dist" }',
      'package.json': '{"dependencies":{"@neondatabase/serverless":"1"}}',
      '.github/workflows/ci.yml': ciWorkflow,
      '.github/workflows/lint.yaml': 'on: [push, pull_request]\njobs: {}\n',
      '.github/workflows/deploy.yml': 'name: Deploy\non: push\njobs: {}\n',
    });
    expect(detectProviders(dir).map((p) => p.id)).toEqual(['vercel', 'supabase', 'cloudflare_pages', 'neon']);
    expect(prWorkflows(dir)).toEqual(['CI', '.github/workflows/lint.yaml']);
  });

  it('the Winnow config keeps the example header and only the chosen blocks', () => {
    const text = winnowConfig(['railway']);
    expect(Object.keys(parseConfig(text).providers)).toEqual(['railway']);
    expect(text).toContain('repo: your-org/your-repo');
    expect(text).toContain('reap_open: false');
  });
});

describe.skipIf(!has('actionlint'))('the workflows init writes pass actionlint against the real action metadata', () => {
  it('every file, every provider', async () => {
    const dir = repo({ '.github/workflows/ci.yml': ciWorkflow });
    const r = await run(dir, '--yes', '--provider', 'neon,supabase,vercel,fly,railway,cloudflare_pages');
    expect(r.code).toBe(0);
    for (const p of ['winnow', 'tollbook'] as const) {
      mkdirSync(join(dir, p));
      cpSync(join(ROOT, p, 'action.yml'), join(dir, p, 'action.yml'));
      cpSync(join(ROOT, p, 'dist'), join(dir, p, 'dist'), { recursive: true });
    }
    for (const f of listing(dir)) {
      const path = join(dir, '.github', 'workflows', f);
      writeFileSync(path, readFileSync(path, 'utf8').replace(`uses: ${BRAND.winnow.actionRef}`, 'uses: ./winnow').replace(`uses: ${BRAND.tollbook.actionRef}`, 'uses: ./tollbook'));
    }
    let lint = spawnSync('actionlint', ['-no-color'], { cwd: dir, encoding: 'utf8' });
    expect(lint.stdout + lint.stderr).toBe('');
    expect(lint.status).toBe(0);
    // negative control: the action metadata really was read
    const wf = join(dir, '.github/workflows/winnow.yml');
    writeFileSync(wf, readFileSync(wf, 'utf8').replace('max-deletes: "50"', 'bogus-input: "50"'));
    lint = spawnSync('actionlint', ['-no-color'], { cwd: dir, encoding: 'utf8' });
    expect(lint.stdout).toContain('input "bogus-input" is not defined');
  });
});
