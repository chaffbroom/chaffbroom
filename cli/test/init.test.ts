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
    expect(r.out).toContain(`uses: ${BRAND.winnow.pinnedRef}`);
    expect(r.out).toContain(`uses: ${BRAND.tollbook.pinnedRef}`);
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
    expect(winnow).toContain(`uses: ${BRAND.winnow.pinnedRef}`);
    expect(winnow).toContain('WINNOW_MODE: plan');
    expect([...winnow.matchAll(/secrets\.(\w+)/g)].map((m) => m[1])).toEqual(['VERCEL_TOKEN', 'FLY_API_TOKEN']);
    const pr = parse(readFileSync(join(dir, '.github/workflows/tollbook-pr.yml'), 'utf8'));
    expect(pr.on.workflow_run.workflows).toEqual(['CI']);
    expect(pr.jobs.cost.steps[1].uses).toBe(BRAND.tollbook.pinnedRef);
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
    expect(secretLines.map((l) => l.trim())).toEqual(['gh secret set RAILWAY_TOKEN --env winnow --repo acme/shop', 'gh secret set CLOUDFLARE_API_TOKEN --env winnow --repo acme/shop']);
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
    expect(readFileSync(join(dir, '.github/workflows/winnow.yml'), 'utf8')).toContain(BRAND.winnow.pinnedRef);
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
    expect(r.out).toContain('gh secret set NEON_API_KEY --env winnow\n');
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

  it('a workflow that runs on pull requests only when one closes is not costed, and init says so', async () => {
    const dir = repo({
      '.github/workflows/ci.yml': ciWorkflow,
      '.github/workflows/sweep.yml': 'name: sweep\non:\n  schedule:\n    - cron: "0 * * * *"\n  pull_request:\n    types: [closed]\njobs: {}\n',
      '.github/workflows/labels.yml': 'name: Labels\non:\n  pull_request_target:\n    types: [labeled]\njobs: {}\n',
      '.github/workflows/sync.yml': 'name: Sync\non:\n  pull_request:\n    types: [closed, synchronize]\njobs: {}\n',
      '.github/workflows/one.yml': 'name: One\non:\n  pull_request:\n    types: opened\njobs: {}\n',
    });
    expect(prWorkflows(dir)).toEqual(['CI', 'One', 'Sync']);
    const r = await run(dir, '--dry-run', '--only', 'tollbook');
    expect(r.out).toContain('Workflows Tollbook costs: CI, One, Sync');
    expect(r.out).toContain('Not costed: Labels, sweep (no run when a PR is opened or pushed to');
    // Named by hand, it is costed anyway, with no note.
    const named = await run(dir, '--dry-run', '--only', 'tollbook', '--pr-workflow', 'sweep');
    expect(named.out).toContain('Workflows Tollbook costs: sweep');
    expect(named.out).not.toContain('Not costed');
  });

  it('pins each Action to the full commit of a release, with the version in a comment, and names @v0 as the opt-in', async () => {
    const dir = repo({ '.github/workflows/ci.yml': ciWorkflow });
    const r = await run(dir, '--yes', '--provider', 'vercel');
    expect(r.code).toBe(0);
    for (const [f, p] of [['winnow.yml', BRAND.winnow], ['tollbook-pr.yml', BRAND.tollbook], ['tollbook-weekly.yml', BRAND.tollbook]] as const) {
      const text = readFileSync(join(dir, '.github/workflows', f), 'utf8');
      const uses = [...text.matchAll(/^\s+- uses: (\S+)(.*)$/gm)].filter((m) => !m[1]!.startsWith('actions/'));
      expect(uses.map((m) => m[1])).toEqual([p.pinnedRef]);
      expect(uses[0]![1]).toMatch(new RegExp(`^${p.actionRepo}@[0-9a-f]{40}$`));
      expect(uses[0]![2]).toBe(` # v${p.pinnedVersion}`);
      expect(text).not.toContain(`uses: ${p.actionRef}`);
      expect(text).toContain('@v0');
    }
    expect(r.out).toContain(`pin ${BRAND.winnow.actionRepo} to the commit of v${BRAND.winnow.pinnedVersion} and ${BRAND.tollbook.actionRepo} to the commit of v${BRAND.tollbook.pinnedVersion}`);
    expect(r.out).toContain(`use ${BRAND.winnow.actionRef} or ${BRAND.tollbook.actionRef} instead`);
  });

  it('names its workflows under the product names, so they group in the Actions list', async () => {
    const dir = repo({ '.github/workflows/ci.yml': ciWorkflow });
    await run(dir, '--yes', '--provider', 'vercel');
    const name = (f: string) => parse(readFileSync(join(dir, '.github/workflows', f), 'utf8')).name;
    expect([name('winnow.yml'), name('tollbook-pr.yml'), name('tollbook-weekly.yml')]).toEqual([BRAND.winnow.displayName, `${BRAND.tollbook.displayName} PR`, `${BRAND.tollbook.displayName} weekly`]);
  });

  it('says that nothing runs until the files are on the default branch, and how to see the weekly summary then', async () => {
    const dir = repo({ '.github/workflows/ci.yml': ciWorkflow });
    const r = await run(dir, '--dry-run');
    expect(r.out).toContain('merge them into your default branch. Nothing runs before that');
    expect(r.out).toContain('only from the default branch');
    expect(r.out).toContain('gh workflow run tollbook-weekly.yml --repo acme/shop');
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
      writeFileSync(path, readFileSync(path, 'utf8').replace(`uses: ${BRAND.winnow.pinnedRef}`, 'uses: ./winnow').replace(`uses: ${BRAND.tollbook.pinnedRef}`, 'uses: ./tollbook'));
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

// Findings 5 and 13: the workflows init writes never hand a provider token to code or config a
// PR controls, and leave no token in .git/config.
describe('the written workflows', () => {
  const tpl = (f: string) => readFileSync(join(ROOT, 'cli', 'templates', f), 'utf8');

  it('Winnow runs the default branch\'s workflow and .winnow.yml, with secrets of the environment "winnow"', () => {
    const doc = parse(tpl('winnow.yml')) as any;
    expect(Object.keys(doc.on)).toEqual(['schedule', 'pull_request_target', 'workflow_dispatch']);
    const job = doc.jobs.winnow;
    expect(job.environment).toBe('winnow');
    expect(job.if).toContain("github.event.pull_request.base.ref == github.event.repository.default_branch");
    expect(job.if).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    const checkout = job.steps.find((s: any) => String(s.uses).startsWith('actions/checkout@'));
    expect(checkout.with).toEqual({ ref: '${{ github.event.repository.default_branch }}', 'persist-credentials': false });
    expect(tpl('winnow.yml')).not.toMatch(/head\.sha|head\.ref|refs\/pull/);
  });

  it('every checkout sets persist-credentials: false', () => {
    for (const f of ['winnow.yml', 'tollbook-pr.yml', 'tollbook-weekly.yml']) {
      const doc = parse(tpl(f)) as any;
      for (const job of Object.values(doc.jobs) as any[]) {
        for (const step of job.steps.filter((s: any) => String(s.uses).startsWith('actions/checkout@'))) expect(step.with?.['persist-credentials'], f).toBe(false);
      }
    }
  });
});
