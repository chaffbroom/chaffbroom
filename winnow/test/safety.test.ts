// The deletion-safety rules:
// - TTL never deletes an open PR's preview unless reap_open (config, --reap-open, reap-open input);
// - a missing token for one provider is a per-provider error, the rest still run, exit 1;
// - names (branches, deployment URLs, labels) only ever choose a PR; the resource deleted is the
//   one the provider listed, by the provider's own id;
// - untrusted text is escaped in the job summary and kept on one line in the log.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config.js';
import { createCloudflarePages, createVercel } from '../src/providers/index.js';
import { apply, plan } from '../src/winnow.js';
import { render } from '../src/report.js';
import { run } from '../src/run.js';
import type { PreviewResource, Provider } from '../src/types.js';
import { daysAgo, mockFetch, NOW } from './helpers/mockFetch.js';
import { CONFIG_YAML, ENV, world } from './helpers/world.js';

const GH = 'https://api.github.com/repos/example-org/shop';

type Pull = { number: number; state: 'open' | 'closed'; merged_at: string | null; closed_at: string | null; head: { ref: string } };
const PULLS: Pull[] = [
  { number: 101, state: 'open', merged_at: null, closed_at: null, head: { ref: 'feature-a' } },
  { number: 102, state: 'closed', merged_at: '2026-10-25T10:00:00Z', closed_at: '2026-10-25T10:00:00Z', head: { ref: 'pr-102-fix-login' } },
  { number: 105, state: 'open', merged_at: null, closed_at: null, head: { ref: 'revert-pr-102' } },
];

function github(m = mockFetch(), pulls = PULLS) {
  m.on('GET', /\/repos\/example-org\/shop$/, { full_name: 'example-org/shop' });
  m.on('GET', /\/pulls\/(\d+)$/, (c) => {
    const n = Number(/\/pulls\/(\d+)$/.exec(c.url)![1]);
    return pulls.find((p) => p.number === n) ?? { status: 404, body: { message: 'Not Found' } };
  });
  m.on('GET', `${GH}/pulls?`, (c) => {
    const sp = new URL(c.url).searchParams;
    const head = sp.get('head');
    const state = sp.get('state');
    const list = pulls.filter((p) => !state || state === 'all' || p.state === state);
    if (!head) return list.slice(0, Number(sp.get('per_page') ?? 30)); // the PR-list probe (prAccess)
    return list.filter((p) => p.head.ref === head.split(':')[1]);
  });
  return m;
}

/** A provider over fixed resources that records what it was asked to delete. */
function fake(resources: Omit<PreviewResource, 'provider'>[], id: Provider['id'] = 'neon') {
  const deleted: string[] = [];
  const p: Provider = {
    id,
    supportsDelete: true,
    list: async () => resources.map((r) => ({ provider: id, ...r })),
    delete: async (r) => void deleted.push(r.id),
  };
  return { p, deleted };
}

const yaml = (extra = '') => `github: { repo: example-org/shop }\ndefaults: { ttl: 7d${extra} }\nproviders: { neon: { project_id: p } }\n`;
const old = new Date(daysAgo(30));

describe('TTL and open PRs (reap_open)', () => {
  const resources = [
    { id: 'b-open', name: 'preview/feature-a', createdAt: old, prNumber: 101 },
    { id: 'b-merged', name: 'preview/pr-102-fix-login', createdAt: old, prNumber: 102 },
  ];

  it('default: TTL keeps an open PR’s preview, merged rule unchanged', async () => {
    const { p } = fake(resources);
    const res = await plan({ config: parseConfig(yaml(), {}), env: ENV, fetch: github().fetch, now: NOW, providerInstances: [p] });
    const [open, merged] = res.verdicts;
    expect(open).toMatchObject({ action: 'keep', reasons: ['ttl-expired'], orphan: true, prNumber: 101 });
    expect(open!.note).toMatch(/PR #101 is open; TTL does not delete open-PR previews \(set reap_open: true\)/);
    expect(merged).toMatchObject({ action: 'delete', reasons: ['pr-merged', 'ttl-expired'] });
  });

  it('reap_open: true in config lets TTL delete it', async () => {
    const { p, deleted } = fake(resources);
    const res = await plan({ config: parseConfig(yaml(', reap_open: true'), {}), env: ENV, fetch: github().fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts.map((v) => v.action)).toEqual(['delete', 'delete']);
    await apply(res, { yes: true });
    expect(deleted).toEqual(['b-open', 'b-merged']);
  });

  it('the --reap-open override (CLI flag / action input) does the same', async () => {
    const { p } = fake(resources);
    const res = await plan({ config: parseConfig(yaml(), {}), env: ENV, fetch: github().fetch, now: NOW, providerInstances: [p], reapOpen: true });
    expect(res.verdicts[0]!.action).toBe('delete');
  });

  it('reap_open must be a boolean', () => {
    expect(() => parseConfig('providers: { neon: { project_id: x, reap_open: "yes" } }', {})).toThrow(/reap_open must be true or false/);
  });

  it('no GitHub access: a mapped preview past TTL is kept (PR may be open); an unmapped one is kept too (reap_unmapped)', async () => {
    const { p } = fake([
      { id: 'b1', name: 'shop-pr-102', createdAt: old },
      { id: 'b2', name: 'scratch', createdAt: old },
    ]);
    const res = await plan({ config: parseConfig('defaults: { ttl: 7d }\nproviders: { neon: { project_id: p } }', {}), env: ENV, fetch: mockFetch().fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts.map((v) => [v.resource.id, v.action, v.reasons.join('+')])).toEqual([
      ['b1', 'keep', 'ttl-expired'],
      ['b2', 'keep', 'no-pr-mapping+ttl-expired'],
    ]);
    expect(res.verdicts[0]!.note).toMatch(/PR state unknown/);
    expect(res.verdicts[1]!.note).toMatch(/never deleted unless reap_unmapped: true/);
  });
});

describe('a name can only choose a PR, never which resource is deleted', () => {
  it('the git branch is authoritative: "revert-pr-102" maps to its own open PR #105, not merged #102', async () => {
    const { p } = fake([{ id: 'd1', name: 'site@revert-pr-102:d1', gitBranch: 'revert-pr-102', createdAt: new Date(daysAgo(1)) }], 'cloudflare_pages');
    const cfg = parseConfig('github: { repo: example-org/shop }\nproviders: { cloudflare_pages: { account_id: a, project_name: s } }', {});
    const res = await plan({ config: cfg, env: ENV, fetch: github().fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', prNumber: 105, reasons: [] });
  });

  it('a PR number in a branch name only counts when that PR’s head IS the branch', async () => {
    const m = github(mockFetch(), PULLS.filter((x) => x.number !== 105)); // branch has no PR now
    const { p } = fake([{ id: 'd1', name: 'site@revert-pr-102:d1', gitBranch: 'revert-pr-102', createdAt: new Date(daysAgo(1)) }], 'cloudflare_pages');
    const cfg = parseConfig('github: { repo: example-org/shop }\nproviders: { cloudflare_pages: { account_id: a, project_name: s } }', {});
    const all = await plan({ config: cfg, env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
    expect(all.verdicts[0]).toMatchObject({ reasons: ['no-pr-mapping'], action: 'keep', prNumber: undefined });
    // so PR #102's on-close run never sweeps it up
    const scoped = await plan({ config: cfg, env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p], pr: 102 });
    expect(scoped.verdicts).toEqual([]);
  });

  it('Cloudflare Pages: a hostile branch name never reaches the delete URL; only the API id does, encoded', async () => {
    const hostile = 'x/../../../../projects/prod/deployments/live?force=true#';
    const m = mockFetch()
      .on('GET', 'https://api.cloudflare.com/client/v4/accounts/acc1/pages/projects/site/deployments?', {
        success: true,
        result: [
          { id: 'dep/../prod', environment: 'preview', created_on: daysAgo(1), url: 'https://x.site.pages.dev', deployment_trigger: { metadata: { branch: hostile } } },
          { id: 'live-prod', environment: 'production', created_on: daysAgo(1), url: 'https://site.pages.dev', deployment_trigger: { metadata: { branch: 'main' } } },
        ],
        result_info: { page: 1, per_page: 25, total_pages: 1 },
      })
      .on('DELETE', 'https://api.cloudflare.com/client/v4/accounts/acc1/pages/projects/site/deployments/', { success: true });
    const settings = parseConfig('providers: { cloudflare_pages: { account_id: acc1, project_name: site } }', {}).providers.cloudflare_pages!;
    const p = createCloudflarePages(settings, ENV, m.fetch);
    const list = await p.list();
    expect(list.map((r) => r.id)).toEqual(['dep/../prod']); // production is never listed
    await p.delete(list[0]!);
    expect(m.deletes().map((c) => c.url)).toEqual([
      'https://api.cloudflare.com/client/v4/accounts/acc1/pages/projects/site/deployments/dep%2F..%2Fprod?force=true',
    ]);
  });

  it('Vercel: a deployment URL/name that looks like another deployment does not change the uid deleted', async () => {
    const m = mockFetch()
      .on('GET', /api\.vercel\.com\/v7\/deployments\?/, {
        deployments: [{ uid: 'dpl_mine', name: 'web', url: 'dpl_prod1/../../v13/deployments/dpl_prod1', created: NOW.getTime(), target: null, meta: { githubCommitRef: 'dpl_prod1' } }],
        pagination: { count: 1, next: null, prev: null },
      })
      .on('DELETE', 'https://api.vercel.com/v13/deployments/', {});
    const settings = parseConfig('providers: { vercel: { project_id: prj_1 } }', {}).providers.vercel!;
    const p = createVercel(settings, ENV, m.fetch);
    const [r] = await p.list();
    await p.delete(r!);
    expect(m.deletes().map((c) => c.url)).toEqual(['https://api.vercel.com/v13/deployments/dpl_mine']);
  });
});

describe('a missing token fails only that provider', () => {
  function setup() {
    const dir = mkdtempSync(join(tmpdir(), 'winnow-tok-'));
    writeFileSync(join(dir, '.winnow.yml'), CONFIG_YAML);
    const out: string[] = [];
    const err: string[] = [];
    const env = { ...ENV, VERCEL_TOKEN: '' };
    return { out, io: { cwd: dir, env, now: NOW, stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) } };
  }

  it('plan lists the error and still classifies every other provider (exit 1)', async () => {
    const s = setup();
    const m = world();
    const o = await run(['plan', '-f', 'json'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(1);
    expect(o.providerErrors).toBe(1);
    const json = JSON.parse(s.out[0]!);
    expect(json.errors).toEqual([{ provider: 'vercel', error: 'environment variable VERCEL_TOKEN is not set (vercel skipped; the other providers still ran)' }]);
    expect(new Set(json.verdicts.map((v: { provider: string }) => v.provider))).toEqual(
      new Set(['neon', 'supabase', 'fly', 'railway', 'cloudflare_pages', 'cloudflare_workers']),
    );
    expect(m.calls.some((c) => c.url.includes('vercel.com'))).toBe(false);
  });

  it('apply still deletes the other providers’ orphans', async () => {
    const s = setup();
    const m = world();
    const o = await run(['apply', '--yes'], { ...s.io, fetch: m.fetch });
    expect(o).toMatchObject({ code: 1, deleted: 4, failed: 0, providerErrors: 1 });
    expect(m.deletes().some((c) => c.url.includes('vercel'))).toBe(false);
    expect(o.markdown).toContain('error: vercel: environment variable VERCEL\\_TOKEN is not set');
  });

  it('other config mistakes still stop the run (exit 2)', async () => {
    const s = setup();
    writeFileSync(join(s.io.cwd, '.winnow.yml'), 'providers: { neon: {} }');
    const o = await run(['plan'], { ...s.io, fetch: world().fetch });
    expect(o.code).toBe(2);
  });
});

describe('untrusted text in the job summary and the log', () => {
  const HOSTILE = 'evil <!-- ci --> | x | @acme/admins [click](https://evil.example) <img src=x onerror=alert(1)>\n::error::forged';

  async function hostilePlan() {
    const { p } = fake([{ id: 'b1', name: HOSTILE, createdAt: old, prNumber: 102 }]);
    const broken: Provider = { id: 'vercel', supportsDelete: true, list: async () => Promise.reject(new Error('HTTP 500: <script>x</script>\n::add-mask::')), delete: async () => {} };
    return plan({ config: parseConfig(yaml(), {}), env: ENV, fetch: github().fetch, now: NOW, providerInstances: [p, broken] });
  }

  it('markdown: no HTML, no comment markers, no mentions, no extra table cells, one line per row', async () => {
    const md = render(await hostilePlan(), 'markdown');
    expect(md).not.toMatch(/<!--|-->|<img|<script/);
    expect(md).not.toMatch(/@acme/);
    expect(md).toContain('@​acme/admins');
    expect(md).not.toContain('[click](https://evil.example)');
    const row = md.split('\n').find((l) => l.startsWith('| neon |'))!;
    expect(row.split(/(?<!\\)\|/).length - 2).toBe(6); // still six cells
    expect(md.split('\n').some((l) => l.startsWith('::'))).toBe(false);
  });

  it('text and stderr: a hostile name or error cannot start a log line with a workflow command', async () => {
    const text = render(await hostilePlan(), 'text');
    expect(text.split('\n').some((l) => l.trimStart().startsWith('::'))).toBe(false);
  });
});

describe('fail closed: a lookup miss is not proof a PR is gone', () => {
  const REPO_URL = /\/repos\/example-org\/shop$/;
  const cfg = () => parseConfig('github: { repo: example-org/shop }\ndefaults: { ttl: 7d }\nproviders: { neon: { project_id: p } }', {});
  const fresh = (extra: Omit<PreviewResource, 'provider' | 'id' | 'name' | 'createdAt'>) => [
    { id: 'b1', name: 'preview/x', createdAt: new Date(daysAgo(1)), ...extra },
  ];
  const run1 = async (m: ReturnType<typeof mockFetch>, extra: Omit<PreviewResource, 'provider' | 'id' | 'name' | 'createdAt'>, config = cfg()) => {
    const { p, deleted } = fake(fresh(extra));
    const res = await plan({ config, env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
    await apply(res, { yes: true });
    return { res, deleted };
  };

  it('branch-only miss -> no-pr-mapping, kept by default (never pr-missing)', async () => {
    const m = github(mockFetch(), []);
    const { res, deleted } = await run1(m, { gitBranch: 'ghost' });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: ['no-pr-mapping'] });
    expect(res.verdicts[0]!.reasons).not.toContain('pr-missing');
    expect(deleted).toEqual([]);
  });

  it('branch-only miss is deletable only with reap_unmapped: true', async () => {
    const m = github(mockFetch(), []);
    const config = parseConfig('github: { repo: example-org/shop }\ndefaults: { reap_unmapped: true }\nproviders: { neon: { project_id: p } }', {});
    const { res, deleted } = await run1(m, { gitBranch: 'ghost' }, config);
    expect(res.verdicts[0]).toMatchObject({ action: 'delete', reasons: ['no-pr-mapping'] });
    expect(deleted).toEqual(['b1']);
  });

  it('branch miss past TTL is kept by default (TTL does not delete a possibly-open PR)', async () => {
    const m = github(mockFetch(), []);
    const { p, deleted } = fake([{ id: 'b1', name: 'preview/x', createdAt: old, gitBranch: 'ghost' }]);
    const res = await plan({ config: cfg(), env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: ['no-pr-mapping', 'ttl-expired'] });
    expect(deleted).toEqual([]);
  });

  it('explicit number 404 with verified repo AND PR read access -> pr-missing, deleted', async () => {
    const m = github(mockFetch(), PULLS);
    const { res, deleted } = await run1(m, { prNumber: 999 });
    expect(res.verdicts[0]).toMatchObject({ action: 'delete', reasons: ['pr-missing'], prNumber: 999 });
    expect(deleted).toEqual(['b1']);
    expect(m.calls.filter((c) => REPO_URL.test(c.url)).length).toBe(1);
  });

  // Finding 7: GET /repos/{o}/{r} = 200 does not prove the token can read PRs.
  it('number 404 when the PR list is empty or unreadable -> unknown, kept (never pr-missing)', async () => {
    for (const listing of [[], { status: 403, body: { message: 'Resource not accessible' } }]) {
      const m = mockFetch()
        .on('GET', REPO_URL, { full_name: 'example-org/shop', default_branch: 'main' })
        .on('GET', `${GH}/pulls?`, listing)
        .on('GET', /\/pulls\/\d+$/, { status: 404, body: { message: 'Not Found' } });
      const { res, deleted } = await run1(m, { prNumber: 999 });
      expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: [], prNumber: 999 });
      expect(res.verdicts[0]!.note).toMatch(/not proven to read PRs/);
      expect(deleted).toEqual([]);
    }
  });

  it('repo access verified once per run, however many previews', async () => {
    const m = github(mockFetch(), []);
    const { p } = fake([
      { id: 'a', name: 'a', createdAt: old, prNumber: 998 },
      { id: 'b', name: 'b', createdAt: old, prNumber: 999 },
    ]);
    await plan({ config: cfg(), env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
    expect(m.calls.filter((c) => REPO_URL.test(c.url)).length).toBe(1);
  });

  for (const status of [401, 403, 404]) {
    it(`number 404 but repo access unverified (repo ${status}) -> kept, one note, no pr-* reason`, async () => {
      const m = mockFetch().on('GET', REPO_URL, { status, body: { message: 'x' } });
      github(m, []);
      // routes are first-match: the repo route above wins over github()'s 200 route
      const { p, deleted } = fake([
        { id: 'a', name: 'a', createdAt: new Date(daysAgo(1)), prNumber: 999 },
        { id: 'm', name: 'm', createdAt: new Date(daysAgo(1)), prNumber: 102 },
        { id: 'c', name: 'c', createdAt: new Date(daysAgo(1)), gitBranch: 'pr-102-fix-login' },
      ]);
      const res = await plan({ config: cfg(), env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
      await apply(res, { yes: true });
      expect(res.verdicts.map((v) => [v.action, v.reasons.length, v.unverified])).toEqual([['keep', 0, true], ['keep', 0, true], ['keep', 0, true]]);
      expect(deleted).toEqual([]);
      expect(m.calls.some((c) => /\/pulls/.test(c.url))).toBe(false);
      expect(res.notes).toHaveLength(1);
      expect(render(res, 'text')).toMatch(/note: GitHub repo access .* could not be verified/);
    });
  }

  it('unverified + TTL expired: still kept', async () => {
    const m = mockFetch().on('GET', REPO_URL, { status: 403, body: {} });
    const { p, deleted } = fake([{ id: 'a', name: 'a', createdAt: old, prNumber: 102 }]);
    const res = await plan({ config: cfg(), env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(deleted).toEqual([]);
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: ['ttl-expired'] });
  });

  it('500 on a PR number lookup -> kept ("lookup failed"), never deleted', async () => {
    const m = mockFetch().on('GET', REPO_URL, { full_name: 'x' }).on('GET', /\/pulls\/\d+$/, { status: 500, body: { message: 'boom' } });
    const { res, deleted } = await run1(m, { prNumber: 999 });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: [], orphan: false });
    expect(res.verdicts[0]!.note).toMatch(/PR lookup failed/);
    expect(deleted).toEqual([]);
  });

  it('500 on a branch lookup -> kept, and the other previews are still classified', async () => {
    const m = mockFetch()
      .on('GET', REPO_URL, { full_name: 'x' })
      .on('GET', `${GH}/pulls?`, { status: 500, body: {} })
      .on('GET', /\/pulls\/(\d+)$/, (c) => (c.url.endsWith('/102') ? PULLS[1]! : { status: 404, body: {} }));
    const { p, deleted } = fake([
      { id: 'a', name: 'a', createdAt: old, gitBranch: 'feature-a' },
      { id: 'b', name: 'b', createdAt: old, prNumber: 102 },
    ]);
    const res = await plan({ config: cfg(), env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(res.errors).toEqual([]);
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', orphan: false });
    expect(res.verdicts[0]!.note).toMatch(/PR lookup failed/);
    expect(res.verdicts[1]).toMatchObject({ action: 'delete', reasons: ['pr-merged', 'ttl-expired'] });
    expect(deleted).toEqual(['b']);
  });

  it('fork PR: branch miss on the base repo is kept (never pr-missing)', async () => {
    const m = github(mockFetch(), []);
    const { res, deleted } = await run1(m, { gitBranch: 'patch-1', headOwner: 'someone' });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: ['no-pr-mapping'] });
    expect(deleted).toEqual([]);
    const heads = m.calls.filter((c) => c.url.includes('head=')).map((c) => new URL(c.url).searchParams.get('head'));
    expect([...new Set(heads)]).toEqual(['example-org:patch-1', 'someone:patch-1']);
  });

  it('fork PR: head=<owner>:<branch> is tried only when the provider names the owner', async () => {
    const m = github(mockFetch(), []);
    await run1(m, { gitBranch: 'patch-1' });
    expect([...new Set(m.calls.filter((c) => c.url.includes('head=')).map((c) => new URL(c.url).searchParams.get('head')))]).toEqual(['example-org:patch-1']);
  });

  it('fork PR: found through the named owner maps to that PR', async () => {
    const m = mockFetch().on('GET', REPO_URL, { full_name: 'x' }).on('GET', `${GH}/pulls?`, (c) =>
      new URL(c.url).searchParams.get('head') === 'someone:patch-1'
        ? [{ number: 7, state: 'open', merged_at: null, closed_at: null, head: { ref: 'patch-1' } }]
        : [],
    );
    const { res, deleted } = await run1(m, { gitBranch: 'patch-1', headOwner: 'someone' });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep', reasons: [], prNumber: 7 });
    expect(deleted).toEqual([]);
  });

  it('existing paths unchanged: merged and closed PRs are still deleted', async () => {
    const m = github(mockFetch(), [...PULLS, { number: 106, state: 'closed', merged_at: null, closed_at: '2026-10-20T00:00:00Z', head: { ref: 'x6' } }]);
    const { p, deleted } = fake([
      { id: 'm', name: 'm', createdAt: new Date(daysAgo(3)), gitBranch: 'pr-102-fix-login' }, // made before #102 merged
      { id: 'c', name: 'c', createdAt: new Date(daysAgo(1)), prNumber: 106 },
      { id: 'o', name: 'o', createdAt: new Date(daysAgo(1)), prNumber: 101 },
    ]);
    const res = await plan({ config: cfg(), env: ENV, fetch: m.fetch, now: NOW, providerInstances: [p] });
    await apply(res, { yes: true });
    expect(res.verdicts.map((v) => v.reasons.join('+') || '-')).toEqual(['pr-merged', 'pr-closed', '-']);
    expect(deleted).toEqual(['m', 'c']);
    expect(res.notes).toEqual([]);
  });
});
