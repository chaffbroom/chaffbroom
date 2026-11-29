// Regression tests for the security review of 29 Nov 2026: each proof of concept, as a test that
// failed before the fix and passes after it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config.js';
import { createVercel } from '../src/providers/index.js';
import { run } from '../src/run.js';
import type { PreviewResource, Provider } from '../src/types.js';
import { apply, plan } from '../src/winnow.js';
import { mockFetch } from './helpers/mockFetch.js';

const now = new Date('2026-11-29T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const GH = 'https://api.github.com/repos/acme/shop';

type Pull = { number: number; state: 'open' | 'closed'; merged_at: string | null; closed_at: string | null; head: { ref: string } };

function github(pulls: Pull[], repo: Record<string, unknown> = { full_name: 'acme/shop', default_branch: 'main' }) {
  const m = mockFetch();
  m.on('GET', new RegExp(`^${GH.replace(/[.]/g, '\\.')}$`), repo);
  m.on('GET', /\/pulls\/(\d+)$/, (c) => pulls.find((p) => p.number === Number(/(\d+)$/.exec(c.url)![1])) ?? { status: 404, body: {} });
  m.on('GET', `${GH}/pulls?`, (c) => {
    const sp = new URL(c.url).searchParams;
    const state = sp.get('state');
    const list = pulls.filter((p) => state === 'all' || p.state === state);
    const head = sp.get('head');
    return head ? list.filter((p) => `acme:${p.head.ref}` === head) : list.slice(0, 1);
  });
  return m;
}

function fake(resources: Omit<PreviewResource, 'provider'>[], id: Provider['id'] = 'neon') {
  const deleted: string[] = [];
  const p: Provider = { id, supportsDelete: true, list: async () => resources.map((r) => ({ provider: id, ...r })), delete: async (r) => void deleted.push(r.id) };
  return { p, deleted };
}

const verdicts = (res: Awaited<ReturnType<typeof plan>>) => res.verdicts.map((v) => [v.resource.name, v.action, v.reasons.join(',')]);

describe('finding 1: a TTL never deletes an unmapped resource unless reap_unmapped: true', () => {
  const example = readFileSync(join(__dirname, '..', 'examples', '.winnow.yml'), 'utf8');

  it('PoC 1: the example config init writes keeps Neon dev and analytics (and still deletes a merged PR preview)', async () => {
    const cfg = parseConfig(example, {});
    expect(cfg.providers.neon!.reapUnmapped).toBe(false);
    const { p, deleted } = fake([
      { id: 'br-dev', name: 'dev', createdAt: daysAgo(30) },
      { id: 'br-analytics', name: 'analytics', createdAt: daysAgo(90) },
      { id: 'br-restore', name: 'restore-2026-10', createdAt: daysAgo(40) },
      { id: 'br-prev', name: 'preview/feature-x', createdAt: daysAgo(5) },
    ]);
    const m = github([{ number: 9, state: 'closed', merged_at: daysAgo(1).toISOString(), closed_at: daysAgo(1).toISOString(), head: { ref: 'feature-x' } }]);
    const res = await plan({ config: { ...cfg, host: { platform: 'github', path: 'acme/shop', api: 'https://api.github.com' } }, env: {}, fetch: m.fetch, now, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(verdicts(res)).toEqual([
      ['dev', 'keep', 'no-pr-mapping,ttl-expired'],
      ['analytics', 'keep', 'no-pr-mapping,ttl-expired'],
      ['restore-2026-10', 'keep', 'no-pr-mapping,ttl-expired'],
      ['preview/feature-x', 'delete', 'pr-merged,ttl-expired'],
    ]);
    expect(deleted).toEqual(['br-prev']);
  });

  it('PoC 4: a Fly base machine with no PR in machines mode is kept', async () => {
    const cfg = parseConfig('github: { repo: acme/shop }\nproviders: { fly: { mode: machines, app: shop-previews } }', {});
    const { p, deleted } = fake([{ id: 'm-base', name: 'shop-previews/base-worker', createdAt: daysAgo(60) }], 'fly');
    const res = await plan({ config: cfg, env: {}, fetch: github([]).fetch, now, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: ['no-pr-mapping', 'ttl-expired'] });
    expect(res.verdicts[0]!.note).toMatch(/never deleted unless reap_unmapped: true/);
    expect(deleted).toEqual([]);
  });

  it('reap_open does not delete an unmapped resource either; reap_unmapped: true does', async () => {
    for (const [extra, action] of [[', reap_open: true', 'keep'], [', reap_unmapped: true', 'delete']] as const) {
      const cfg = parseConfig(`github: { repo: acme/shop }\ndefaults: { ttl: 7d${extra} }\nproviders: { neon: { project_id: p } }`, {});
      const { p } = fake([{ id: 'x', name: 'scratch', createdAt: daysAgo(30) }]);
      const res = await plan({ config: cfg, env: {}, fetch: github([]).fetch, now, providerInstances: [p] });
      expect(res.verdicts[0]!.action).toBe(action);
    }
  });
});

describe('finding 3: reused and long-lived branches', () => {
  const merged41: Pull = { number: 41, state: 'closed', merged_at: daysAgo(2).toISOString(), closed_at: daysAgo(2).toISOString(), head: { ref: 'fix-login' } };
  const cfg = parseConfig('github: { repo: acme/shop }\nprotect: [main, staging]\nproviders: { vercel: { project_id: p, ttl: never } }', {});

  it('PoC 2: a preview made after the branch\'s last PR merged is not that PR\'s preview', async () => {
    const { p, deleted } = fake([
      { id: 'new', name: 'web-git-fix-login.vercel.app', gitBranch: 'fix-login', createdAt: new Date(now.getTime() - 2.4 * 3_600_000) },
      { id: 'old', name: 'web-git-fix-login-old.vercel.app', gitBranch: 'fix-login', createdAt: daysAgo(3) },
    ], 'vercel');
    const res = await plan({ config: cfg, env: {}, fetch: github([merged41]).fetch, now, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: ['no-pr-mapping'] });
    expect(res.verdicts[0]!.note).toMatch(/#41 closed before this preview was made/);
    expect(res.verdicts[1]).toMatchObject({ action: 'delete', reasons: ['pr-merged'] });
    expect(deleted).toEqual(['old']);
  });

  it('PoC 2: develop (release PR merged) and the default branch are never reaped', async () => {
    const release: Pull = { ...merged41, head: { ref: 'develop' } };
    const trunk: Pull = { ...merged41, number: 42, head: { ref: 'trunk-x' } };
    const { p, deleted } = fake([
      { id: 'd', name: 'web-git-develop.vercel.app', gitBranch: 'develop', createdAt: daysAgo(10) },
      { id: 't', name: 'web-git-trunk-x.vercel.app', gitBranch: 'trunk-x', createdAt: daysAgo(10) },
      { id: 'r', name: 'web-git-release-2.vercel.app', gitBranch: 'release/2.0', createdAt: daysAgo(10) },
    ], 'vercel');
    const m = github([release, trunk, { ...merged41, number: 43, head: { ref: 'release/2.0' } }], { full_name: 'acme/shop', default_branch: 'trunk-x' });
    const res = await plan({ config: cfg, env: {}, fetch: m.fetch, now, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(res.verdicts.map((v) => [v.action, v.note])).toEqual([
      ['keep', 'protected (long-lived branch: protected_branches)'],
      ['keep', 'protected (the default branch)'],
      ['keep', 'protected (long-lived branch: protected_branches)'],
    ]);
    expect(deleted).toEqual([]);
  });

  it('protected_branches replaces the list (the default branch stays protected) and takes globs', async () => {
    const c = parseConfig('github: { repo: acme/shop }\nprotected_branches: ["env/*"]\nproviders: { vercel: { project_id: p, ttl: never } }', {});
    const pulls: Pull[] = ['env/qa', 'develop', 'main'].map((ref, i) => ({ ...merged41, number: 50 + i, head: { ref } }));
    const { p } = fake(['env/qa', 'develop', 'main'].map((b) => ({ id: b, name: b, gitBranch: b, createdAt: daysAgo(10) })), 'vercel');
    const res = await plan({ config: c, env: {}, fetch: github(pulls).fetch, now, providerInstances: [p] });
    expect(res.verdicts.map((v) => v.action)).toEqual(['keep', 'delete', 'keep']);
    expect(() => parseConfig('protected_branches: develop', {})).toThrow(/protected_branches must be a list/);
  });

  it('an open PR of the branch wins however many closed PRs it has (asked for with state=open)', async () => {
    const closed: Pull[] = Array.from({ length: 150 }, (_, i) => ({ ...merged41, number: 100 + i, head: { ref: 'next-feature' } }));
    const open: Pull = { number: 999, state: 'open', merged_at: null, closed_at: null, head: { ref: 'next-feature' } };
    const m = github([...closed, open]);
    const { p } = fake([{ id: 'n', name: 'n', gitBranch: 'next-feature', createdAt: daysAgo(3) }], 'vercel');
    const res = await plan({ config: cfg, env: {}, fetch: m.fetch, now, providerInstances: [p] });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', prNumber: 999 });
    expect(m.calls.some((c) => c.url.includes('state=open') && c.url.includes('head='))).toBe(true);
  });
});

describe('finding 4: strict booleans', () => {
  it('PoC 3: "false", no, off, 1 are config errors, never true', () => {
    for (const bad of ['"false"', 'no', 'off', '"no"', '1', 'yes', '"true"']) {
      expect(() => parseConfig(`providers: { neon: { project_id: p, reap_unmapped: ${bad} } }`, {}), `reap_unmapped: ${bad}`).toThrow(/reap_unmapped must be true or false/);
      expect(() => parseConfig(`providers: { neon: { project_id: p, enabled: ${bad} } }`, {}), `enabled: ${bad}`).toThrow(/enabled must be true or false/);
      expect(() => parseConfig(`defaults: { reap_unmapped: ${bad} }\nproviders: {}`, {})).toThrow(/defaults\.reap_unmapped must be true or false/);
      expect(() => parseConfig(`providers: { railway: { project_id: p, ephemeral_only: ${bad} } }`, {})).toThrow(/ephemeral_only must be true or false/);
    }
    const ok = parseConfig('providers: { neon: { project_id: p, enabled: false, reap_unmapped: true } }', {});
    expect(ok.providers.neon).toMatchObject({ enabled: false, reapUnmapped: true });
  });
});

describe('finding 10: --max-deletes is a whole number', () => {
  it('PoC maxdel: the library refuses NaN and negative caps', async () => {
    const { p, deleted } = fake([{ id: 'a', name: 'a', createdAt: null }]);
    const res = { generatedAt: now, verdicts: [{ action: 'delete', resource: { provider: 'neon', id: 'a', name: 'a', createdAt: null } } as any], errors: [], notes: [], providers: [p], platform: 'github' as const };
    for (const bad of [Number('5O'), Number(''), -1, 1.5]) {
      if (bad === 0) continue;
      await expect(apply(res, { yes: true, maxDeletes: bad })).rejects.toThrow(/maxDeletes must be a whole number/);
    }
    expect(deleted).toEqual([]);
    await apply(res, { yes: true, maxDeletes: 0 });
    expect(deleted).toEqual([]);
  });

  it('the CLI exits 2 on --max-deletes 5O and on a --pr that is not a number', async () => {
    for (const argv of [['apply', '--yes', '--max-deletes', '5O'], ['apply', '--yes', '--max-deletes', '-1'], ['apply', '--yes', '--max-deletes', ''], ['plan', '--pr', '12abc'], ['plan', '--pr', '0']]) {
      const errs: string[] = [];
      const out = await run(argv, { env: {}, stdout: () => {}, stderr: (s) => errs.push(s), cwd: '/nonexistent' });
      expect(out.code, argv.join(' ')).toBe(2);
    }
  });
});

describe('finding 16: a preview of another repository is not judged by this one\'s PRs', () => {
  it('Vercel githubOrg/githubRepo of another repository: kept', async () => {
    const vm = mockFetch().on('GET', /api\.vercel\.com\/v7\/deployments/, {
      deployments: [
        { uid: 'dpl_other', name: 'web', url: 'a.vercel.app', created: daysAgo(1).getTime(), target: null, meta: { githubPrId: '7', githubOrg: 'acme', githubRepo: 'old-shop' } },
        { uid: 'dpl_mine', name: 'web', url: 'b.vercel.app', created: daysAgo(1).getTime(), target: null, meta: { githubPrId: '7', githubOrg: 'Acme', githubRepo: 'Shop' } },
      ],
      pagination: { next: null },
    });
    const cfg = parseConfig('github: { repo: acme/shop }\nproviders: { vercel: { project_id: p } }', {});
    const provider = createVercel(cfg.providers.vercel!, { VERCEL_TOKEN: 'x' }, vm.fetch);
    const m = github([{ number: 7, state: 'closed', merged_at: daysAgo(0.5).toISOString(), closed_at: daysAgo(0.5).toISOString(), head: { ref: 'f' } }]);
    const res = await plan({ config: cfg, env: {}, fetch: m.fetch, now, providerInstances: [provider] });
    expect(res.verdicts.map((v) => [v.resource.id, v.action])).toEqual([['dpl_other', 'keep'], ['dpl_mine', 'delete']]);
    expect(res.verdicts[0]!.note).toMatch(/built from github acme\/old-shop, not acme\/shop/);
  });
});
