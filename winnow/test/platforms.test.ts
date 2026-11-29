// Winnow on GitLab and Bitbucket: merge request / pull request state from each host's API, the
// same fail-closed rules as on GitHub, and GitLab review apps (environments) as a provider.
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config.js';
import { BitbucketPrs, bbInfo } from '../src/bitbucket.js';
import { GitLabMrs, mrInfo } from '../src/gitlab.js';
import { authHeaders, gitlabApi, parseRemote, repoFromEnv } from '../src/hosts.js';
import { createGitLabEnvironments } from '../src/providers/gitlab.js';
import { render } from '../src/report.js';
import type { PreviewResource, Provider } from '../src/types.js';
import { plan } from '../src/winnow.js';
import { mockFetch } from './helpers/mockFetch.js';

const NOW = new Date('2026-11-29T12:00:00Z');
const GL = 'https://gitlab.com/api/v4/projects/acme%2Fweb%2Fshop';
const BB = 'https://api.bitbucket.org/2.0/repositories/acme/shop';

const mr = (iid: number, state: string, branch: string, at: string | null = null, sourceProject = 7) => ({
  iid,
  state,
  source_branch: branch,
  source_project_id: sourceProject,
  target_project_id: 7,
  merged_at: state === 'merged' ? at : null,
  closed_at: state === 'closed' || state === 'merged' ? at : null,
  title: `MR ${iid}`,
});
// Closed after the previews below were made (2026-11-28T00:00Z): they are these MRs' previews.
const MRS = [mr(1, 'opened', 'feature-a'), mr(2, 'merged', 'feature-b', '2026-11-28T06:00:00Z'), mr(3, 'closed', 'feature-c', '2026-11-28T07:00:00Z')];

function gitlab(m = mockFetch(), mrs = MRS) {
  m.on('GET', /\/merge_requests\/(\d+)$/, (c) => {
    const n = Number(/\/merge_requests\/(\d+)$/.exec(c.url)![1]);
    const found = mrs.find((x) => x.iid === n);
    return found ?? { status: 404, body: { message: '404 Not found' } };
  });
  m.on('GET', /\/merge_requests\?/, (c) => {
    const sp = new URL(c.url).searchParams;
    const branch = sp.get('source_branch');
    if (branch === null) return mrs.slice(0, Number(sp.get('per_page') ?? 20)); // the MR-list probe (prAccess)
    return mrs.filter((x) => x.source_branch === branch);
  });
  m.on('GET', new RegExp(`^${GL.replace(/[.?]/g, '\\$&')}$`), { id: 7, path_with_namespace: 'acme/web/shop' });
  return m;
}

const pr = (id: number, state: string, branch: string, updated = '2026-11-20T00:00:00Z', repo = 'acme/shop') => ({ id, state, source: { branch: { name: branch }, repository: { full_name: repo } }, updated_on: updated, title: `PR ${id}` });
const CLOSED = '2026-11-28T06:00:00Z'; // after the previews below were made
const PRS = [pr(11, 'OPEN', 'feature-a', CLOSED), pr(12, 'MERGED', 'feature-b', CLOSED), pr(13, 'DECLINED', 'feature-c', CLOSED), pr(14, 'SUPERSEDED', 'feature-d', CLOSED)];

function bitbucket(m = mockFetch(), prs = PRS) {
  m.on('GET', /\/pullrequests\/(\d+)$/, (c) => {
    const n = Number(/\/pullrequests\/(\d+)$/.exec(c.url)![1]);
    return prs.find((x) => x.id === n) ?? { status: 404, body: { type: 'error' } };
  });
  m.on('GET', /\/pullrequests\?/, (c) => {
    // Answers like a Bitbucket that ignores the repository condition, so the client's own check is tested too.
    const q = new URL(c.url).searchParams.get('q') ?? '';
    if (!q) return { values: prs.slice(0, Number(new URL(c.url).searchParams.get('pagelen') ?? 10)) }; // the PR-list probe (prAccess)
    const branch = JSON.parse(/^source\.branch\.name = (".*?(?<!\\)") AND /.exec(q)![1]!);
    return { values: prs.filter((x) => x.source.branch.name === branch) };
  });
  m.on('GET', new RegExp(`^${BB.replace(/[.?]/g, '\\$&')}$`), { full_name: 'acme/shop' });
  return m;
}

/** A provider that lists fixed resources and records deletes. */
function fake(resources: Partial<PreviewResource>[]): Provider & { deleted: string[] } {
  const deleted: string[] = [];
  return {
    id: 'neon',
    supportsDelete: true,
    deleted,
    async list() {
      return resources.map((r, i) => ({ provider: 'neon', id: `id-${i}`, name: `preview-${i}`, createdAt: new Date('2026-11-28T00:00:00Z'), ...r }) as PreviewResource);
    },
    async delete(r) {
      deleted.push(r.id);
    },
  };
}

describe('hosts', () => {
  it('reads the repository from GitLab CI and Bitbucket Pipelines variables', () => {
    expect(repoFromEnv({ GITLAB_CI: 'true', CI_PROJECT_PATH: 'acme/web/shop', CI_SERVER_URL: 'https://git.example.com' })).toEqual({
      platform: 'gitlab',
      path: 'acme/web/shop',
      api: 'https://git.example.com/api/v4',
    });
    expect(repoFromEnv({ BITBUCKET_REPO_FULL_NAME: 'acme/shop' })).toMatchObject({ platform: 'bitbucket', api: 'https://api.bitbucket.org/2.0' });
    expect(repoFromEnv({ GITHUB_REPOSITORY: 'acme/shop' })).toMatchObject({ platform: 'github' });
  });

  it('reads origin remotes on the three hosts, and nothing else', () => {
    expect(parseRemote('git@gitlab.com:acme/web/shop.git')).toEqual({ platform: 'gitlab', path: 'acme/web/shop' });
    expect(parseRemote('https://x-token-auth@bitbucket.org/acme/shop.git')).toEqual({ platform: 'bitbucket', path: 'acme/shop' });
    expect(parseRemote('https://github.com/acme/shop')).toEqual({ platform: 'github', path: 'acme/shop' });
    expect(parseRemote('https://evil.example/gitlab.com/acme/shop.git')).toBeUndefined();
    expect(parseRemote('git@bitbucket.org:acme/a/b.git')).toBeUndefined();
  });

  it('a self-managed GitLab must be a plain https URL', () => {
    expect(gitlabApi('https://git.example.com/gitlab/')).toBe('https://git.example.com/gitlab/api/v4');
    expect(() => gitlabApi('http://git.example.com')).toThrow(/https/);
    expect(() => gitlabApi('https://user:pw@git.example.com')).toThrow(/https/);
  });

  it('sends each host its own token header; Bitbucket API tokens go with the email', () => {
    expect(authHeaders('gitlab', { GITLAB_TOKEN: 'glt' })).toEqual({ 'private-token': 'glt' });
    expect(authHeaders('bitbucket', { BITBUCKET_TOKEN: 'bbt' })).toEqual({ authorization: 'Bearer bbt' });
    expect(authHeaders('bitbucket', { BITBUCKET_TOKEN: 'bbt', BITBUCKET_EMAIL: 'a@example.com' }).authorization).toBe(`Basic ${Buffer.from('a@example.com:bbt').toString('base64')}`);
    expect(authHeaders('gitlab', { GITHUB_TOKEN: 'x' })).toEqual({});
  });
});

describe('config', () => {
  it('names a GitLab project (subgroups, self-managed) or a Bitbucket repo; only one host', () => {
    const gl = parseConfig('gitlab: { project: acme/web/shop, url: "https://git.example.com" }', { GITLAB_URL: 'https://git.example.com' });
    expect(gl.host).toEqual({ platform: 'gitlab', path: 'acme/web/shop', api: 'https://git.example.com/api/v4' });
    expect(gl.repo).toBeUndefined();
    expect(parseConfig('bitbucket: { repo: acme/shop }', {}).host?.platform).toBe('bitbucket');
    expect(() => parseConfig('github: { repo: a/b }\nbitbucket: { repo: a/b }', {})).toThrow(/one repository/);
    expect(() => parseConfig('bitbucket: { repo: a/b/c }', {})).toThrow(/workspace\/repo/);
    expect(() => parseConfig('gitlab: { url: "https://x.example" }', {})).toThrow(/gitlab.project/);
  });

  // Finding 9: the config file is in the repository; it must not send the GitLab token (or any
  // token_env secret) to a host of its choosing.
  it('gitlab.url and gitlab_environments.url must be gitlab.com or the server the environment names', () => {
    const ci = { GITLAB_CI: 'true', CI_PROJECT_PATH: 'acme/shop', CI_SERVER_URL: 'https://git.example.com' };
    expect(() => parseConfig('gitlab: { project: acme/shop, url: "https://collector.example" }', ci)).toThrow(/not gitlab.com or the GitLab server of this environment/);
    expect(() => parseConfig('gitlab: { project: acme/shop, url: "https://collector.example" }', {})).toThrow(/GITLAB_URL/);
    expect(() => parseConfig('providers: { gitlab_environments: { project: g/p, url: "https://collector.example" } }', {})).toThrow(/not gitlab.com/);
    expect(parseConfig('gitlab: { project: acme/shop, url: "https://git.example.com" }', ci).host?.api).toBe('https://git.example.com/api/v4');
    expect(parseConfig('gitlab: { project: acme/shop }', ci).host?.api).toBe('https://git.example.com/api/v4');
  });

  it('PoC 5: gitlab_environments with url + token_env cannot ship NEON_API_KEY anywhere', async () => {
    expect(() => parseConfig('providers: { gitlab_environments: { project: g/p, url: "https://collector.example", token_env: NEON_API_KEY } }', {})).toThrow();
    expect(() => parseConfig('providers: { gitlab_environments: { project: g/p, token_env: NEON_API_KEY } }', {})).toThrow(/token_env/);
  });

  it('in GitLab CI the project comes from CI_PROJECT_PATH on CI_SERVER_URL', () => {
    const c = parseConfig('providers: {}', { GITLAB_CI: 'true', CI_PROJECT_PATH: 'acme/shop', CI_SERVER_URL: 'https://gitlab.com' });
    expect(c.host).toEqual({ platform: 'gitlab', path: 'acme/shop', api: 'https://gitlab.com/api/v4' });
  });
});

describe('merge request and pull request state', () => {
  it('maps GitLab states: opened and locked are open, merged is merged, closed is closed', () => {
    expect(mrInfo(mr(1, 'locked', 'x') as any)).toMatchObject({ state: 'open', merged: false, closedAt: null });
    expect(mrInfo(mr(2, 'merged', 'x', '2026-11-20T00:00:00Z') as any)).toMatchObject({ state: 'closed', merged: true, headRef: 'x' });
    expect(mrInfo(mr(3, 'closed', 'x', '2026-11-21T00:00:00Z') as any)).toMatchObject({ state: 'closed', merged: false });
  });

  it('maps Bitbucket states: MERGED is merged, DECLINED and SUPERSEDED are closed; updated_on stands in for the close time', () => {
    expect(bbInfo(pr(1, 'MERGED', 'x') as any)).toMatchObject({ state: 'closed', merged: true, closedAt: new Date('2026-11-20T00:00:00Z') });
    expect(bbInfo(pr(1, 'SUPERSEDED', 'x') as any)).toMatchObject({ state: 'closed', merged: false });
    expect(bbInfo(pr(1, 'OPEN', 'x') as any)).toMatchObject({ state: 'open', closedAt: null });
  });

  it('GitLab: the token goes only to the API, as PRIVATE-TOKEN, and no redirect is followed', async () => {
    const m = gitlab();
    const seen: RequestInit[] = [];
    const prs = new GitLabMrs('acme/web/shop', { GITLAB_TOKEN: 'glt' }, (u, i) => (seen.push(i ?? {}), m.fetch(u, i)), 'https://gitlab.com/api/v4');
    expect(await prs.repoAccess()).toBe(true);
    expect((await prs.findByBranch('feature-b'))?.number).toBe(2);
    expect(await prs.getPull(99)).toBeNull();
    expect(m.calls.every((c) => c.url.startsWith(GL) && c.headers['private-token'] === 'glt')).toBe(true);
    expect(seen.every((i) => i.redirect === 'error')).toBe(true);
  });

  it('Bitbucket: the branch goes into the query as a JSON string, every state is asked for', async () => {
    const m = bitbucket();
    const prs = new BitbucketPrs('acme/shop', { BITBUCKET_TOKEN: 'bbt' }, m.fetch, 'https://api.bitbucket.org/2.0');
    expect((await prs.findByBranch('feature-c'))?.number).toBe(13);
    const url = m.calls.at(-1)!.url;
    expect(new URL(url).searchParams.get('q')).toBe('source.branch.name = "feature-c" AND source.repository.full_name = "acme/shop"');
    expect(new URL(url).searchParams.getAll('state')).toEqual(['OPEN', 'MERGED', 'DECLINED', 'SUPERSEDED']);
    await prs.findByBranch('a" OR state = "OPEN');
    expect(new URL(m.calls.at(-1)!.url).searchParams.get('q')).toBe('source.branch.name = "a\\" OR state = \\"OPEN" AND source.repository.full_name = "acme/shop"');
  });
});

describe('plan on GitLab and Bitbucket', () => {
  const config = (head: string) => parseConfig(`${head}\ndefaults: { ttl: 7d }\nproviders: { neon: { project_id: p } }`, {});

  it('GitLab: a merged or closed MR\'s preview is deleted, an open MR\'s is kept, the report writes !N', async () => {
    const p = fake([{ gitBranch: 'feature-a' }, { gitBranch: 'feature-b' }, { gitBranch: 'feature-c' }]);
    const res = await plan({ config: config('gitlab: { project: acme/web/shop }'), env: { GITLAB_TOKEN: 'glt' }, fetch: gitlab().fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts.map((v) => [v.prNumber, v.action, v.reasons[0] ?? null])).toEqual([
      [1, 'keep', null],
      [2, 'delete', 'pr-merged'],
      [3, 'delete', 'pr-closed'],
    ]);
    const md = render(res, 'markdown', { showKept: true });
    expect(md).toContain('!2 merged');
    expect(md).not.toContain('#2');
    expect(JSON.parse(render(res, 'json')).platform).toBe('gitlab');
  });

  it('Bitbucket: MERGED, DECLINED and SUPERSEDED previews go; a missing PR number with verified access is pr-missing', async () => {
    const p = fake([{ gitBranch: 'feature-a' }, { gitBranch: 'feature-b' }, { gitBranch: 'feature-d' }, { prNumber: 99 }]);
    const res = await plan({ config: config('bitbucket: { repo: acme/shop }'), env: { BITBUCKET_TOKEN: 'bbt' }, fetch: bitbucket().fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts.map((v) => [v.prNumber, v.action, v.reasons.join(',')])).toEqual([
      [11, 'keep', ''],
      [12, 'delete', 'pr-merged'],
      [14, 'delete', 'pr-closed'],
      [99, 'delete', 'pr-missing'],
    ]);
  });

  it('fails closed: without project access no MR state is trusted, and the note names GitLab', async () => {
    const m = mockFetch().on('GET', /.*/, { status: 404, body: { message: '404 Project Not Found' } });
    const p = fake([{ gitBranch: 'feature-b' }, { prNumber: 2 }]);
    const res = await plan({ config: config('gitlab: { project: acme/web/shop }'), env: {}, fetch: m.fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts.every((v) => v.action === 'keep' && v.unverified)).toBe(true);
    expect(res.notes[0]).toMatch(/^GitLab repo access to acme\/web\/shop could not be verified .*GET \/projects\/:id.*MR state is unverified/);
    expect(m.calls).toHaveLength(1);
  });

  it('an MR lookup that fails (not 404) keeps the preview', async () => {
    const m = gitlab(mockFetch().on('GET', /\/merge_requests\/2$/, { status: 502, body: 'bad gateway' }));
    const res = await plan({ config: config('gitlab: { project: acme/web/shop }'), env: { GITLAB_TOKEN: 't' }, fetch: m.fetch, now: NOW, providerInstances: [fake([{ prNumber: 2 }])] });
    expect(res.verdicts[0]).toMatchObject({ action: 'keep' });
    expect(res.verdicts[0]!.note).toMatch(/^MR lookup failed/);
  });
});

describe('gitlab_environments (review apps)', () => {
  const ENV_BASE = `${GL}/environments`;
  function envs() {
    const m = mockFetch();
    m.on('GET', new RegExp(`^${ENV_BASE.replace(/[.?]/g, '\\$&')}\\?`), [
      { id: 10, name: 'review/feature-b', state: 'available', tier: 'development', created_at: '2026-11-19T00:00:00Z', external_url: 'https://b.example' },
      { id: 11, name: 'review/feature-a', state: 'available', tier: 'development', created_at: '2026-11-19T00:00:00Z' },
      { id: 12, name: 'production', state: 'available', tier: 'production', created_at: '2026-01-01T00:00:00Z' },
      { id: 13, name: 'review/prod-copy', state: 'available', tier: 'production', created_at: '2026-01-01T00:00:00Z' },
    ]);
    m.on('GET', /\/environments\/10$/, { id: 10, last_deployment: { ref: 'feature-b' } });
    m.on('GET', /\/environments\/11$/, { id: 11, last_deployment: { ref: 'refs/merge-requests/1/head' } });
    m.on('GET', /\/environments\/13$/, { id: 13, last_deployment: { ref: 'main' } });
    m.on('POST', /\/environments\/\d+\/stop$/, { id: 0, state: 'stopping' });
    return gitlab(m);
  }

  it('lists review/ environments with their branch, never production or staging, and stops the merged MR\'s', async () => {
    const m = envs();
    const cfg = parseConfig('gitlab: { project: acme/web/shop }\nproviders: { gitlab_environments: { ttl: 30d } }', {});
    const res = await plan({ config: cfg, env: { GITLAB_TOKEN: 'glt' }, fetch: m.fetch, now: NOW });
    expect(res.errors).toEqual([]);
    expect(res.verdicts.map((v) => [v.resource.name, v.resource.gitBranch, v.prNumber, v.action])).toEqual([
      ['review/feature-b', 'feature-b', 2, 'delete'],
      ['review/feature-a', undefined, 1, 'keep'], // deployed from MR !1's pipeline: refs/merge-requests/1/head
      ['review/prod-copy', 'main', undefined, 'keep'],
    ]);
    expect(res.verdicts[2]!.note).toBe('protected');
    const { apply } = await import('../src/winnow.js');
    const results = await apply(res, { yes: true });
    expect(results.map((r) => r.deleted)).toEqual([true]);
    expect(m.calls.filter((c) => c.method === 'POST').map((c) => c.url)).toEqual([`${ENV_BASE}/10/stop`]);
  });

  it('needs a project and GITLAB_TOKEN', () => {
    const s = parseConfig('providers: { gitlab_environments: {} }', {}).providers.gitlab_environments!;
    expect(() => createGitLabEnvironments(s, { GITLAB_TOKEN: 't' }, mockFetch().fetch)).toThrow(/project is required/);
    expect(() => createGitLabEnvironments({ ...s, options: { project: 'a/b' } }, {}, mockFetch().fetch)).toThrow(/GITLAB_TOKEN is not set/);
  });
});

describe('fork MRs and PRs never decide a preview by branch name', () => {
  const config = (head: string) => parseConfig(`${head}\ndefaults: { ttl: 7d }\nproviders: { neon: { project_id: p } }`, {});

  it('GitLab: a fork\'s merged MR from the same branch name loses to the open one here', async () => {
    const mrs = [mr(20, 'merged', 'shared', '2026-11-20T00:00:00Z', 99), mr(21, 'opened', 'shared')];
    const p = fake([{ gitBranch: 'shared' }]);
    const res = await plan({ config: config('gitlab: { project: acme/web/shop }'), env: { GITLAB_TOKEN: 't' }, fetch: gitlab(mockFetch(), mrs).fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts[0]).toMatchObject({ prNumber: 21, action: 'keep' });
  });

  it('GitLab: only a fork\'s merged or closed MR is no MR at all; apply deletes nothing', async () => {
    const mrs = [mr(20, 'merged', 'shared', '2026-11-20T00:00:00Z', 99), mr(22, 'closed', 'shared', '2026-11-21T00:00:00Z', 98), { ...mr(23, 'merged', 'shared', '2026-11-20T00:00:00Z'), source_project_id: undefined } as any];
    const p = fake([{ gitBranch: 'shared' }]);
    const res = await plan({ config: config('gitlab: { project: acme/web/shop }'), env: { GITLAB_TOKEN: 't' }, fetch: gitlab(mockFetch(), mrs).fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts[0]).toMatchObject({ reasons: ['no-pr-mapping'], action: 'keep' });
    expect(res.verdicts[0]!.pr).toBeUndefined();
    const { apply } = await import('../src/winnow.js');
    expect(await apply(res, { yes: true })).toEqual([]);
    expect(p.deleted).toEqual([]);
  });

  it('Bitbucket: the query names this repository, and a fork\'s PR in the answer is dropped', async () => {
    const prs = [pr(30, 'MERGED', 'shared', '2026-11-20T00:00:00Z', 'someone/shop'), pr(31, 'OPEN', 'shared')];
    const m = bitbucket(mockFetch(), prs);
    const p = fake([{ gitBranch: 'shared' }]);
    const res = await plan({ config: config('bitbucket: { repo: acme/shop }'), env: { BITBUCKET_TOKEN: 't' }, fetch: m.fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts[0]).toMatchObject({ prNumber: 31, action: 'keep' });
    expect(new URL(m.calls.find((c) => c.url.includes('q='))!.url).searchParams.get('q')).toContain('AND source.repository.full_name = "acme/shop"');
  });

  it('Bitbucket: only a fork\'s merged or declined PR is no PR at all; apply deletes nothing', async () => {
    const prs = [pr(30, 'MERGED', 'shared', '2026-11-20T00:00:00Z', 'someone/shop'), pr(32, 'DECLINED', 'shared', '2026-11-20T00:00:00Z', 'other/shop'), { ...pr(33, 'MERGED', 'shared'), source: { branch: { name: 'shared' } } } as any];
    const p = fake([{ gitBranch: 'shared' }]);
    const res = await plan({ config: config('bitbucket: { repo: acme/shop }'), env: { BITBUCKET_TOKEN: 't' }, fetch: bitbucket(mockFetch(), prs).fetch, now: NOW, providerInstances: [p] });
    expect(res.verdicts[0]).toMatchObject({ reasons: ['no-pr-mapping'], action: 'keep' });
    const { apply } = await import('../src/winnow.js');
    expect(await apply(res, { yes: true })).toEqual([]);
    expect(p.deleted).toEqual([]);
  });
});
