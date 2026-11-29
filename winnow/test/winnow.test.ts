import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config.js';
import { apply, plan } from '../src/winnow.js';
import { run } from '../src/run.js';
import type { Provider } from '../src/types.js';
import { NOW } from './helpers/mockFetch.js';
import { CONFIG_YAML, ENV, world } from './helpers/world.js';

function key(v: { resource: { provider: string; name: string } }) {
  return `${v.resource.provider}:${v.resource.name}`;
}

describe('plan across all providers', () => {
  it('classifies every resource', async () => {
    const m = world();
    const p = await plan({ config: parseConfig(CONFIG_YAML, ENV), env: ENV, fetch: m.fetch, now: NOW });
    expect(p.errors).toEqual([]);
    const table = Object.fromEntries(p.verdicts.map((v) => [key(v), [v.action, v.reasons.join('+') || '-']]));
    expect(table).toEqual({
      'neon:main': ['keep', '-'],
      'neon:preview/feature-a': ['keep', '-'],
      'neon:preview/pr-102-fix-login': ['delete', 'pr-merged+ttl-expired'],
      'neon:dev-scratch': ['keep', 'no-pr-mapping'],
      'supabase:main': ['keep', '-'],
      'supabase:fix-typo': ['delete', 'pr-closed'],
      'supabase:feature-a': ['keep', '-'],
      'vercel:web-pr101.vercel.app': ['keep', '-'],
      'vercel:web-pr104.vercel.app': ['delete', 'pr-missing'],
      'fly:shop-pr-102': ['delete', 'pr-merged+ttl-expired'],
      'fly:shop-pr-101': ['keep', '-'],
      'railway:production': ['keep', '-'],
      'railway:shop-pr-103': ['delete', 'pr-closed'],
      'railway:shop-pr-101': ['keep', '-'],
      'cloudflare_pages:site@feature-a:aaaaaaaa': ['keep', '-'],
      'cloudflare_pages:site@orphan-branch:bbbbbbbb': ['keep', 'no-pr-mapping'],
      'cloudflare_workers:api#3 (pr-101)': ['keep', '-'],
      'cloudflare_workers:api#2 (pr-102)': ['report-only', 'pr-merged+ttl-expired'],
      'cloudflare_workers:api#1': ['keep', 'no-pr-mapping+ttl-expired'], // unmapped: a TTL alone never deletes it (reap_unmapped)
    });
    // plan never deletes
    expect(m.deletes()).toEqual([]);
    // each PR is looked up once even though several providers map to it
    expect(m.calls.filter((c) => c.url.endsWith('/pulls/101')).length).toBe(1);
  });

  it('respects grace_after_close, reap_unmapped and protect', async () => {
    const yaml = CONFIG_YAML.replace('defaults:\n  ttl: 7d', 'defaults:\n  ttl: 7d\n  grace_after_close: 2d\n  reap_unmapped: true').replace(
      'protect: [staging]',
      'protect: [staging, preview/feature-a]',
    );
    const p = await plan({ config: parseConfig(yaml, ENV), env: ENV, fetch: world().fetch, now: NOW, providers: ['neon', 'supabase'] });
    const t = Object.fromEntries(p.verdicts.map((v) => [key(v), v.action]));
    expect(t['supabase:fix-typo']).toBe('keep'); // closed 36h ago < 2d grace
    expect(t['neon:dev-scratch']).toBe('delete'); // reap_unmapped
    expect(p.verdicts.find((v) => v.resource.name === 'preview/feature-a')!.note).toBe('protected');
  });

  it('PR-scoped run only returns that PR and skips the close grace', async () => {
    const yaml = CONFIG_YAML.replace('defaults:\n  ttl: 7d', 'defaults:\n  ttl: 7d\n  grace_after_close: 2d');
    const p = await plan({ config: parseConfig(yaml, ENV), env: ENV, fetch: world().fetch, now: NOW, pr: 103 });
    expect(p.verdicts.map((v) => [key(v), v.action])).toEqual([
      ['supabase:fix-typo', 'delete'],
      ['railway:shop-pr-103', 'delete'],
    ]);
  });

  it('without GitHub access only TTL applies to mapped resources', async () => {
    const yaml = CONFIG_YAML.replace(/github:\n  repo: .*\n/, '');
    const p = await plan({ config: parseConfig(yaml, ENV), env: ENV, fetch: world().fetch, now: NOW, providers: ['supabase', 'fly'] });
    expect(p.verdicts.map((v) => [key(v), v.reasons.join('+') || '-'])).toEqual([
      ['supabase:main', '-'],
      ['supabase:fix-typo', '-'],
      ['supabase:feature-a', '-'],
      ['fly:shop-pr-102', 'ttl-expired'], // mapped by name, PR state unknown
      ['fly:shop-pr-101', '-'],
    ]);
  });

  it('one failing provider is reported and the rest still run', async () => {
    const broken: Provider = {
      id: 'vercel',
      supportsDelete: true,
      list: async () => {
        throw new Error('HTTP 403 forbidden');
      },
      delete: async () => {},
    };
    const ok: Provider = {
      id: 'neon',
      supportsDelete: true,
      list: async () => [{ provider: 'neon', id: 'b1', name: 'pr-103', createdAt: new Date(NOW) }],
      delete: async () => {},
    };
    const p = await plan({
      config: parseConfig(CONFIG_YAML, ENV),
      env: ENV,
      fetch: world().fetch,
      now: NOW,
      providerInstances: [broken, ok],
    });
    expect(p.errors).toEqual([{ provider: 'vercel', error: 'HTTP 403 forbidden' }]);
    expect(p.verdicts.map((v) => v.action)).toEqual(['delete']);
  });
});

describe('apply', () => {
  it('refuses without yes', async () => {
    const p = await plan({ config: parseConfig(CONFIG_YAML, ENV), env: ENV, fetch: world().fetch, now: NOW, providers: ['neon'] });
    await expect(apply(p, { yes: false })).rejects.toThrow(/--yes/);
  });

  it('deletes exactly the "delete" verdicts and never report-only ones', async () => {
    const m = world();
    const p = await plan({ config: parseConfig(CONFIG_YAML, ENV), env: ENV, fetch: m.fetch, now: NOW });
    const results = await apply(p, { yes: true });
    expect(results.every((r) => r.deleted)).toBe(true);
    expect(m.deletes().map((c) => `${c.method} ${c.url}${c.body ? ' ' + JSON.stringify(c.body.variables) : ''}`)).toEqual([
      'DELETE https://console.neon.tech/api/v2/projects/proj-1/branches/br-prev-0102',
      'DELETE https://api.supabase.com/v1/branches/branchref103',
      'DELETE https://api.vercel.com/v13/deployments/dpl_pr104?teamId=team_1',
      'DELETE https://api.machines.dev/v1/apps/shop-pr-102?force=true',
      'POST https://backboard.railway.com/graphql/v2 {"id":"env-103"}',
    ]);
  });

  it('stops at max-deletes and records delete failures', async () => {
    const m = world();
    m.on('DELETE', /never/, {}); // no-op route
    const p = await plan({ config: parseConfig(CONFIG_YAML, ENV), env: ENV, fetch: m.fetch, now: NOW, providers: ['neon', 'supabase', 'vercel'] });
    const results = await apply(p, { yes: true, maxDeletes: 2 });
    expect(results.map((r) => r.deleted)).toEqual([true, true, false]);
    expect(results[2]!.error).toMatch(/max-deletes 2/);
  });
});

describe('CLI', () => {
  function setup() {
    const dir = mkdtempSync(join(tmpdir(), 'winnow-'));
    writeFileSync(join(dir, '.winnow.yml'), CONFIG_YAML);
    const out: string[] = [];
    const err: string[] = [];
    return { dir, out, err, io: { cwd: dir, env: ENV, now: NOW, stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) } };
  }

  it('plan prints a table and changes nothing', async () => {
    const s = setup();
    const m = world();
    const o = await run(['plan'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    expect(o).toMatchObject({ orphans: 9, toDelete: 5, deleted: 0 });
    const text = s.out.join('\n');
    expect(text).toContain('19 preview resources · 9 orphans · 5 to delete · 1 report-only');
    expect(text).toMatch(/neon\s+preview\/pr-102-fix-login\s+#102 merged\s+7d\s+pr-merged, ttl-expired\s+delete/);
    expect(text).not.toContain('feature-a'); // kept resources hidden by default
    expect(m.deletes()).toEqual([]);
  });

  it('apply without --yes exits 2', async () => {
    const s = setup();
    const o = await run(['apply'], { ...s.io, fetch: world().fetch });
    expect(o.code).toBe(2);
    expect(s.err.join('')).toMatch(/--yes/);
  });

  it('apply --yes --format json deletes and reports results', async () => {
    const s = setup();
    const m = world();
    const o = await run(['apply', '--yes', '--format', 'json'], { ...s.io, fetch: m.fetch });
    expect(o).toMatchObject({ code: 0, deleted: 5, failed: 0 });
    const json = JSON.parse(s.out[0]!);
    expect(json.mode).toBe('apply');
    expect(json.verdicts.filter((v: any) => v.result?.deleted).length).toBe(5);
    expect(m.deletes().length).toBe(5);
  });

  it('--fail-on-orphans exits 1, markdown output renders a table', async () => {
    const s = setup();
    const o = await run(['plan', '--fail-on-orphans', '-f', 'markdown', '-p', 'vercel'], { ...s.io, fetch: world().fetch });
    expect(o.code).toBe(1);
    expect(s.out[0]).toContain('| vercel | web-pr104.vercel.app | \\#104 ? | 4d | pr-missing | delete |');
    expect(s.out[0]).toContain('Run `apply --yes` to delete');
  });

  it('config errors exit 2 with a clear message', async () => {
    const s = setup();
    writeFileSync(join(s.dir, 'bad.yml'), 'providers: { heroku: {} }');
    const o = await run(['plan', '-c', 'bad.yml'], { ...s.io, fetch: world().fetch });
    expect(o.code).toBe(2);
    expect(s.err[0]).toMatch(/config error: unknown provider "heroku"/);
    expect(readFileSync(join(s.dir, 'bad.yml'), 'utf8')).toContain('heroku');
  });

  it('with --format json, errors are one JSON object on stdout too (text on stderr)', async () => {
    const s = setup();
    const o = await run(['plan', '-c', 'missing.yml', '--format', 'json'], { ...s.io, fetch: world().fetch });
    expect(o.code).toBe(2);
    expect(JSON.parse(s.out[0]!)).toEqual({ error: { kind: 'config', message: expect.stringMatching(/^config error: config file not found/) }, code: 2 });
    expect(s.err[0]).toMatch(/^config error: config file not found/);
    for (const argv of [['apply', '-f', 'json'], ['plan', '--bogus', '--format=json'], ['plan', '-p', 'heroku', '-f', 'json']]) {
      const t = setup();
      expect((await run(argv, { ...t.io, fetch: world().fetch })).code).toBe(2);
      expect(JSON.parse(t.out[0]!).error.kind).toBe('usage');
    }
    const t = setup();
    await run(['plan', '-c', 'missing.yml'], { ...t.io, fetch: world().fetch });
    expect(t.out).toEqual([]); // text format: text only
  });

  it('without github.repo or GITHUB_REPOSITORY, the repository is the github.com origin of the clone', async () => {
    const s = setup();
    writeFileSync(join(s.dir, '.winnow.yml'), CONFIG_YAML.replace(/^github:\n {2}repo: .*\n/m, ''));
    execFileSync('git', ['init', '-q'], { cwd: s.dir });
    execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example-org/shop.git'], { cwd: s.dir });
    const m = world();
    const env: NodeJS.ProcessEnv = { ...ENV };
    delete env.GITHUB_REPOSITORY;
    const o = await run(['plan'], { ...s.io, env, fetch: m.fetch });
    expect(o.code).toBe(0);
    expect(o.toDelete).toBe(5);
    expect(m.calls.some((c) => c.url.startsWith('https://api.github.com/repos/example-org/shop/pulls/'))).toBe(true);
  });
});
