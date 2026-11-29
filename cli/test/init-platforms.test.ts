// `init --platform gitlab|bitbucket`: the same show-first, write-with---yes flow; the GitLab
// includes pin the templates at the release tag by their SHA-256; your CI file is never changed.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { parseConfig } from '../../winnow/src/config.js';
import { BRAND } from '../src/brand.js';
import { init } from '../src/init.js';
import { gitlabIncludes, integrity, templateUrl } from '../src/platforms.js';

const ROOT = join(import.meta.dirname, '..', '..');

function repo(files: Record<string, string> = {}, remote?: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'cb-initp-'));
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

describe('init --platform gitlab', () => {
  it('the platform comes from a gitlab.com origin; shows first, writes with --yes; .gitlab-ci.yml is created only when missing', async () => {
    const dir = repo({ 'vercel.json': '{}' }, 'git@gitlab.com:acme/web/shop.git');
    const shown = await run(dir);
    expect(shown.code).toBe(0);
    expect(shown.out).toContain('(acme/web/shop), GitLab CI');
    expect(existsSync(join(dir, '.gitlab'))).toBe(false);
    const r = await run(dir, '--yes');
    expect(r.out).toMatch(/wrote \.gitlab\/chaffbroom\.yml/);
    expect(readFileSync(join(dir, '.gitlab-ci.yml'), 'utf8')).toContain('- local: .gitlab/chaffbroom.yml');
    const cfg = parseConfig(readFileSync(join(dir, '.winnow.yml'), 'utf8'), {});
    expect(cfg.host).toMatchObject({ platform: 'gitlab', path: 'acme/web/shop' });
    expect(Object.keys(cfg.providers)).toEqual(['vercel']);
    // Finding 2: no single api token for every job; Winnow's token and the provider tokens are protected.
    expect(r.out).toContain('glab variable set TOLLBOOK_GITLAB_TOKEN --masked -R acme/web/shop');
    expect(r.out).toContain('glab variable set WINNOW_GITLAB_TOKEN --masked --protected -R acme/web/shop');
    expect(r.out).toContain('glab variable set VERCEL_TOKEN --masked --protected -R acme/web/shop');
    expect(r.out).not.toContain('glab variable set GITLAB_TOKEN');
    expect(r.out).not.toMatch(/personal access token with the api scope/);
    expect(r.out).toMatch(/Never run a fork's MR pipeline in this project/);
    expect(r.out).toContain('--description "Chaffbroom Tollbook weekly"');
  });

  it('an existing .gitlab-ci.yml is never changed: the include line is printed', async () => {
    const ci = 'test:\n  script: [echo hi]\n';
    const dir = repo({ '.gitlab-ci.yml': ci }, 'https://gitlab.com/acme/shop.git');
    const r = await run(dir, '--yes', '--only', 'tollbook');
    expect(readFileSync(join(dir, '.gitlab-ci.yml'), 'utf8')).toBe(ci);
    expect(r.out).toContain('Add to .gitlab-ci.yml (it was not changed)');
    expect(existsSync(join(dir, '.winnow.yml'))).toBe(false);
  });

  it('each include is the template at the release tag with its SHA-256, the same bytes the public repository serves', () => {
    const doc = parse(gitlabIncludes({ winnow: true, tollbook: true })) as { include: { remote: string; integrity: string; inputs?: object }[] };
    expect(doc.include.map((i) => i.remote)).toEqual(['tollbook', 'tollbook-weekly', 'winnow'].map((n) => templateUrl(n as 'winnow')));
    for (const inc of doc.include) {
      const name = /templates\/(.+)\.yml$/.exec(inc.remote)![1]!;
      const bytes = readFileSync(join(ROOT, 'gitlab', 'templates', `${name}.yml`));
      expect(inc.integrity).toBe(`sha256-${createHash('sha256').update(bytes).digest('base64')}`);
      expect(inc.remote).toBe(`https://raw.githubusercontent.com/chaffbroom/chaffbroom/v${BRAND.version}/gitlab/templates/${name}.yml`);
    }
    expect(doc.include[2]!.inputs).toEqual({ mode: 'plan' });
    expect(integrity('')).toBe('sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=');
  });

  it('the templates are GitLab CI components: a spec header, one job, and the npm package at this version', () => {
    for (const name of ['tollbook', 'tollbook-weekly', 'winnow']) {
      const text = readFileSync(join(ROOT, 'gitlab', 'templates', `${name}.yml`), 'utf8');
      const [spec, body] = text.split('\n---\n');
      expect((parse(spec!) as { spec: { inputs: object } }).spec.inputs).toBeTruthy();
      const jobs = Object.keys(parse(body!.replace(/\$\[\[ inputs\.\w+ \]\]/g, 'X')) as object);
      expect(jobs).toEqual([`chaffbroom-${name}`]);
      expect(text).toContain(`"npx --yes ${BRAND.npmName}@${BRAND.version}"`);
      expect(text).not.toMatch(/^\s+GITLAB_TOKEN:|\$CI_JOB_TOKEN/m);
      // Finding 13: the image is pinned by digest.
      expect(text).toMatch(/default: node:22-alpine@sha256:[0-9a-f]{64}\n/);
    }
  });

  it('Winnow and the weekly job run only on protected refs, never in MR pipelines (finding 2)', () => {
    for (const name of ['winnow', 'tollbook-weekly']) {
      const text = readFileSync(join(ROOT, 'gitlab', 'templates', `${name}.yml`), 'utf8');
      const job = Object.values(parse(text.split('\n---\n')[1]!.replace(/\$\[\[ inputs\.\w+ \]\]/g, 'X')) as object)[0] as { rules: { if: string; when?: string }[] };
      expect(job.rules[0]).toMatchObject({ when: 'never' });
      expect(job.rules[0]!.if).toContain('$CI_COMMIT_REF_PROTECTED != "true"');
    }
    expect(readFileSync(join(ROOT, 'gitlab', 'templates', 'winnow.yml'), 'utf8')).toContain('export GITLAB_TOKEN="$WINNOW_GITLAB_TOKEN"');
    expect(readFileSync(join(ROOT, 'gitlab', 'templates', 'tollbook.yml'), 'utf8')).toContain('export GITLAB_TOKEN="$TOLLBOOK_GITLAB_TOKEN"');
  });

  it('detects review apps (environment with on_stop) as gitlab_environments', async () => {
    const dir = repo({ '.gitlab-ci.yml': 'review:\n  script: [x]\n  environment:\n    name: review/$CI_COMMIT_REF_SLUG\n    on_stop: stop\n' }, 'git@gitlab.com:acme/shop.git');
    const r = await run(dir, '--dry-run');
    expect(r.out).toContain('gitlab_environments (.gitlab-ci.yml)');
    expect(r.out).toContain('gitlab_environments:');
  });
});

describe('init --platform bitbucket', () => {
  it('writes bitbucket-pipelines.yml when there is none; the steps run the npm package at this version', async () => {
    const dir = repo({ 'fly.toml': '' }, 'git@bitbucket.org:acme/shop.git');
    const r = await run(dir, '--yes');
    expect(r.code).toBe(0);
    const yml = readFileSync(join(dir, 'bitbucket-pipelines.yml'), 'utf8');
    // Finding 5: Winnow's tokens are deployment variables; no account-wide token is recommended.
    expect(yml).toContain('deployment: chaffbroom-winnow');
    expect(yml).not.toMatch(/image: node:22-alpine\n/);
    expect(r.out).toContain('WINNOW_BITBUCKET_TOKEN');
    expect(r.out).not.toMatch(/or an Atlassian API token/);
    const doc = parse(yml) as { pipelines: { custom: object; 'pull-requests': object } };
    expect(Object.keys(doc.pipelines.custom)).toEqual(['chaffbroom-tollbook-weekly', 'chaffbroom-winnow']);
    expect(yml).toContain(`\${CHAFFBROOM:-npx --yes ${BRAND.npmName}@${BRAND.version}}`);
    expect(parseConfig(readFileSync(join(dir, '.winnow.yml'), 'utf8'), {}).host).toMatchObject({ platform: 'bitbucket', path: 'acme/shop' });
    expect(r.out).toContain('Repository settings > Pipelines > Repository variables');
    expect(r.out).toContain('FLY_API_TOKEN');
    expect(r.out).not.toMatch(/gh secret set/);
  });

  it('an existing bitbucket-pipelines.yml is kept and the steps are printed to merge', async () => {
    const mine = 'pipelines:\n  default:\n    - step:\n        script: [echo]\n';
    const dir = repo({ 'bitbucket-pipelines.yml': mine });
    const r = await run(dir, '--yes', '--platform', 'bitbucket', '--only', 'tollbook');
    expect(readFileSync(join(dir, 'bitbucket-pipelines.yml'), 'utf8')).toBe(mine);
    expect(r.out).toContain('--- to merge into bitbucket-pipelines.yml');
    expect(r.out).toContain('&chaffbroom-tollbook');
  });

  it('refuses a GitLab-only provider and an unknown platform', async () => {
    expect((await run(repo(), '--platform', 'bitbucket', '-p', 'gitlab_environments')).code).toBe(2);
    expect((await run(repo(), '--platform', 'svn')).code).toBe(2);
  });
});
