import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionArgs, main } from '../src/action.js';
import { BRAND } from '../src/brand.js';
import { summarize } from '../src/cost.js';
import { GitHub } from '../src/github.js';
import { billingByRepo } from '../src/ops.js';
import { DEFAULT_PRICES } from '../src/prices.js';
import { plural, textSummary } from '../src/render.js';
import { run } from '../src/run.js';
import { mockFetch } from './helpers/mockFetch.js';
import { NOW, PULL_42, REPO, run as mkRun, world } from './helpers/world.js';

afterEach(() => vi.restoreAllMocks());

function setup(configYaml?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'tollbook-'));
  if (configYaml) writeFileSync(join(dir, '.tollbook.yml'), configYaml);
  const out: string[] = [];
  const err: string[] = [];
  return {
    dir,
    out,
    err,
    io: { cwd: dir, now: NOW, env: { GITHUB_TOKEN: 'gh-test', GITHUB_REPOSITORY: REPO } as NodeJS.ProcessEnv, stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) },
  };
}

describe('pr command', () => {
  it('fetches only this PR\'s runs, lists jobs with filter=all, prints a text summary', async () => {
    const s = setup();
    const m = world();
    const o = await run(['pr', '--pr', '42'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    expect(o.costUsd).toBeCloseTo(0.41, 6);
    expect(o.wasteUsd).toBeCloseTo(0.09, 6);
    const jobCalls = m.calls.filter((c) => c.url.includes('/jobs')).map((c) => /runs\/(\d+)/.exec(c.url)![1]);
    expect(jobCalls).toEqual(['1001', '1002', '1003', '1004']); // not 1005 (push) or 1006 (PR #77)
    expect(m.calls.find((c) => c.url.includes('/actions/runs?'))!.url).toContain('branch=feature-cache');
    expect(m.calls[0]!.headers.authorization).toBe('Bearer gh-test');
    expect(s.out[0]).toMatch(/^PR #42: total \$0\.41 · 66 min · 4 runs · rerun waste \$0\.07 · cancelled \$0\.02/);
    expect(m.calls.some((c) => c.method !== 'GET')).toBe(false); // no comment without --comment
  });

  it('--comment creates the sticky comment the first time', async () => {
    const s = setup('runner_map: { org-8core: linux_8_core }');
    const m = world();
    const o = await run(['pr', '--pr', '42', '--comment'], { ...s.io, fetch: m.fetch });
    expect(o.commentId).toBe(9001);
    const post = m.calls.find((c) => c.method === 'POST')!;
    expect(post.url).toBe('https://api.github.com/repos/example-org/shop/issues/42/comments');
    expect(post.body.body.startsWith(BRAND.commentMarker)).toBe(true);
    expect(post.body.body).toContain('$0.74 for this PR');
    expect(post.body.body).toContain('Cache: 2 entries for `refs/pull/42/merge` (200 MB), last used 2026-10-26T10:03:00Z');
  });

  it('--comment updates the existing sticky comment instead of adding another', async () => {
    const s = setup();
    const bot = { login: 'github-actions[bot]' };
    const m = world({ comments: [{ id: 5, body: 'nice PR', user: { login: 'alice' } }, { id: 77, body: `${BRAND.commentMarker}\nold`, user: bot }] });
    const o = await run(['pr', '--pr', '42', '--comment'], { ...s.io, fetch: m.fetch });
    expect(o.commentId).toBe(77);
    expect(m.calls.filter((c) => c.method === 'POST')).toEqual([]);
    expect(m.calls.find((c) => c.method === 'PATCH')!.url).toBe('https://api.github.com/repos/example-org/shop/issues/comments/77');
  });

  it('budget gate: exit 1 when over (config budget), --budget overrides', async () => {
    const s = setup('budget_usd: 0.25\nrunner_map: { org-8core: linux_8_core }');
    const over = await run(['pr', '--pr', '42'], { ...s.io, fetch: world().fetch });
    expect(over).toMatchObject({ code: 1, overBudget: true });
    expect(s.err[0]).toBe('PR #42 CI cost $0.74 is over the $0.25 budget');
    const ok = await run(['pr', '--pr', '42', '--budget', '1'], { ...s.io, fetch: world().fetch });
    expect(ok).toMatchObject({ code: 0, overBudget: false });
  });

  // Finding 8: in a pull_request run the checkout is the PR's, so is its .tollbook.yml.
  it('in a pull_request run the budget comes from the base branch\'s .tollbook.yml, not the PR\'s', async () => {
    const s = setup('budget_usd: 100\nrunner_map: { org-8core: self-hosted }'); // the PR's own copy
    const m = world();
    m.on('GET', `https://api.github.com/repos/example-org/shop/contents/.tollbook.yml?ref=main`, (c) => {
      expect(c.headers.accept).toBe('application/vnd.github.raw+json');
      return 'budget_usd: 0.25\nrunner_map: { org-8core: linux_8_core }\n';
    });
    const env = { ...s.io.env, GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'pull_request' };
    const o = await run(['pr', '--pr', '42'], { ...s.io, env, fetch: m.fetch });
    expect(o).toMatchObject({ code: 1, overBudget: true });
    expect(s.err.join('\n')).toMatch(/read from the base branch main; the PR's own copy is not used/);
    // A workflow_run (or local) run reads the checkout as before.
    const local = await run(['pr', '--pr', '42'], { ...s.io, fetch: world().fetch });
    expect(local).toMatchObject({ code: 0, overBudget: false });
  });

  it('in a pull_request run with no config on the base branch, the defaults apply', async () => {
    const s = setup('budget_usd: 100');
    const m = world();
    m.on('GET', /\/contents\/\.tollbook\.yml\?ref=main$/, { status: 404, body: { message: 'Not Found' } });
    const o = await run(['pr', '--pr', '42', '--budget', '0.01'], { ...s.io, env: { ...s.io.env, GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'pull_request_target' }, fetch: m.fetch });
    expect(o).toMatchObject({ code: 1 });
    expect(s.err.join('\n')).toMatch(/none there: defaults/);
  });

  it('reads the PR number from the event payload and emits JSON', async () => {
    const s = setup();
    const ev = join(s.dir, 'event.json');
    writeFileSync(ev, JSON.stringify({ pull_request: { number: 42 } }));
    const o = await run(['pr', '-f', 'json'], { ...s.io, env: { ...s.io.env, GITHUB_EVENT_PATH: ev }, fetch: world().fetch });
    expect(o.code).toBe(0);
    const j = JSON.parse(s.out[0]!);
    expect(j.pr).toBe(42);
    expect(j.byBucket.rerun.micros).toBe(66000);
    expect(j.cache.hitRateAvailable).toBe(false);
  });

  it('public repo: standard runners free', async () => {
    const s = setup();
    const o = await run(['pr', '--pr', '42'], { ...s.io, fetch: world({ isPublic: true }).fetch });
    expect(o.costUsd).toBe(0);
  });

  it('usage errors exit 2', async () => {
    const s = setup();
    expect((await run(['pr'], { ...s.io, fetch: world().fetch })).code).toBe(2);
    expect(s.err[0]).toMatch(/PR number unknown/);
    expect((await run(['pr', '--pr', '42'], { ...s.io, env: {}, fetch: world().fetch })).code).toBe(2);
    expect((await run(['nope', '--pr', '1'], { ...s.io, fetch: world().fetch })).code).toBe(2);
    expect((await run(['pr', '--pr', '404'], { ...s.io, fetch: world().fetch })).code).toBe(1);
  });
});

describe('weekly command', () => {
  it('lists runs created in the window and opens an issue', async () => {
    const s = setup('runner_map: { org-8core: linux_8_core }');
    const m = world();
    const o = await run(['weekly', '--issue', '--top', '5'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    const list = new URL(m.calls.find((c) => c.url.includes('/actions/runs?'))!.url);
    expect(list.searchParams.get('created')).toBe('>=2026-10-20');
    expect(o.issueUrl).toBe('https://github.com/example-org/shop/issues/500');
    const issue = m.calls.find((c) => c.method === 'POST' && c.url.endsWith('/issues'))!;
    expect(issue.body.title).toBe(`${BRAND.displayName}: week of 2026-10-20`);
    expect(issue.body.labels).toEqual([BRAND.weeklyIssueLabel]);
    expect(issue.body.body).toContain('#### Top 5 most expensive workflows');
    expect(s.out[0]).toBe('2026-10-20..2026-10-27: total $1.10 · 126 min · 6 runs · rerun waste $0.07 · cancelled $0.02');
    expect(s.out[1]).toMatch(/1\.\s+\$0\.77\s+CI \(4 runs, rerun waste \$0\.07\)/);
  });
});

describe('billing command', () => {
  it('aggregates the billing usage report per repo (Actions minutes only)', async () => {
    const m = mockFetch().on('GET', 'https://api.github.com/organizations/example-org/settings/billing/usage?year=2026&month=10', {
      usageItems: [
        { date: '2026-10-01', product: 'actions', sku: 'actions_linux', quantity: 100, unitType: 'Minutes', pricePerUnit: 0.006, grossAmount: 0.6, discountAmount: 0.6, netAmount: 0, organizationName: 'example-org', repositoryName: 'example-org/shop' },
        { date: '2026-10-02', product: 'actions', sku: 'actions_macos', quantity: 10, unitType: 'Minutes', pricePerUnit: 0.062, grossAmount: 0.62, discountAmount: 0, netAmount: 0.62, organizationName: 'example-org', repositoryName: 'example-org/shop' },
        { date: '2026-10-02', product: 'actions', sku: 'actions_storage', quantity: 3, unitType: 'GigabyteHours', pricePerUnit: 0.0003, grossAmount: 0.0009, discountAmount: 0, netAmount: 0.0009, organizationName: 'example-org', repositoryName: 'example-org/shop' },
        { date: '2026-10-02', product: 'packages', sku: 'packages_storage', quantity: 1, unitType: 'GigabyteHours', pricePerUnit: 0.1, grossAmount: 0.1, discountAmount: 0, netAmount: 0.1, organizationName: 'example-org', repositoryName: 'example-org/api' },
      ],
    });
    const s = setup();
    const o = await run(['billing', '--org', 'example-org', '-f', 'json'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    const lines = JSON.parse(s.out[0]!);
    expect(lines).toHaveLength(1);
    expect(lines[0].repository).toBe('example-org/shop');
    expect(lines[0].quantity).toBe(110);
    expect(lines[0].grossAmount).toBeCloseTo(1.22, 6);
    expect(lines[0].netAmount).toBeCloseTo(0.62, 6);
    expect(billingByRepo([])).toEqual([]);
  });

  it('needs only --org: no --repo, no GITHUB_REPOSITORY, no clone', async () => {
    const m = mockFetch().on('GET', 'https://api.github.com/organizations/example-org/settings/billing/usage?year=2026&month=10', { usageItems: [] });
    const s = setup();
    const o = await run(['billing', '--org', 'example-org'], { ...s.io, env: { GITHUB_TOKEN: 'gh-test' }, fetch: m.fetch });
    expect(s.err).toEqual([]);
    expect(o.code).toBe(0);
    expect(s.out[0]).toBe('GitHub billing usage report, Actions minutes, example-org:');
    expect(m.calls.map((c) => c.url)).toEqual(['https://api.github.com/organizations/example-org/settings/billing/usage?year=2026&month=10']);
  });
});

describe('weekly: PRs whose runs GitHub no longer links', () => {
  const GH = 'https://api.github.com/repos/example-org/shop';
  const t = (d: string) => `2026-10-${d}Z`;
  // GitHub empties pull_requests once a PR is merged or its branch deleted (and for fork PRs).
  const runs = [
    mkRun({ id: 2001, name: 'CI', pull_requests: [], head_branch: 'feat-a', created_at: t('25T10:00:00') }),
    mkRun({ id: 2002, name: 'CI', pull_requests: [], head_branch: 'feat-a', head_repository: { full_name: 'someone/shop' }, created_at: t('25T11:00:00') }),
    mkRun({ id: 2003, name: 'CI', event: 'push', pull_requests: [], head_branch: 'feat-a', created_at: t('25T12:00:00') }),
    mkRun({ id: 2004, name: 'CI', pull_requests: [{ number: 50 }], head_branch: 'feat-b', created_at: t('25T13:00:00') }),
  ];
  const job = (run_id: number, min: number) => ({ id: run_id * 10, run_id, run_attempt: 1, name: 'test', status: 'completed', conclusion: 'success', started_at: t('25T10:00:00'), completed_at: new Date(Date.parse(t('25T10:00:00')) + min * 60_000).toISOString(), labels: ['ubuntu-latest'] });
  const pull = (number: number, ref: string, repo: string, created: string, updated: string) => ({ number, title: '', state: 'closed', head: { ref, sha: 'x', repo: { full_name: repo } }, base: { ref: 'main', repo: { full_name: REPO, private: true } }, created_at: created, updated_at: updated });
  const mk = (pulls: object) =>
    mockFetch()
      .on('GET', /\/repos\/example-org\/shop$/, { full_name: REPO, private: true })
      .on('GET', /\/actions\/runs\?/, (c) => ({ workflow_runs: new URL(c.url).searchParams.get('page') === '1' ? runs : [] }))
      .on('GET', /\/actions\/runs\/\d+\/jobs\?/, (c) => {
        const id = Number(/runs\/(\d+)\/jobs/.exec(c.url)![1]);
        return { jobs: [job(id, id - 2000)] };
      })
      .on('GET', `${GH}/pulls?`, pulls);

  it('names them by head branch and head repo, as pr mode does, and costs them', async () => {
    const m = mk([
      pull(43, 'feat-a', REPO, t('26T09:00:00'), t('26T10:00:00')), // opened after run 2001: not its PR
      pull(42, 'feat-a', REPO, t('24T09:00:00'), t('25T15:00:00')),
      pull(9, 'feat-a', 'someone/shop', t('24T09:00:00'), t('25T15:00:00')),
      pull(1, 'feat-a', REPO, t('01T09:00:00'), t('02T09:00:00')), // not updated in the window
    ]);
    const s = setup();
    const o = await run(['weekly', '-f', 'json'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    const w = JSON.parse(s.out[0]!);
    expect(w.prs.map((p: { number: number; runs: number }) => [p.number, p.runs])).toEqual([[50, 1], [9, 1], [42, 1]]);
    const list = new URL(m.calls.find((c) => c.url.includes('/pulls?'))!.url);
    expect(Object.fromEntries(list.searchParams)).toMatchObject({ state: 'all', sort: 'updated', direction: 'desc' });
    expect(w.totals.warnings).toEqual([]);
  });

  it('text output lists the PRs too', async () => {
    const s = setup();
    await run(['weekly'], { ...s.io, fetch: mk([pull(42, 'feat-a', REPO, t('24T09:00:00'), t('25T15:00:00'))]).fetch });
    expect(s.out).toContain('  PR #42: $0.01 over 1 run');
  });

  it('a token that cannot read pull requests leaves them out with a warning, and the summary still runs', async () => {
    const s = setup();
    const o = await run(['weekly', '-f', 'json'], { ...s.io, fetch: mk({ status: 403, body: { message: 'Resource not accessible by integration' } }).fetch });
    expect(o.code).toBe(0);
    const w = JSON.parse(s.out[0]!);
    expect(w.prs.map((p: { number: number }) => p.number)).toEqual([50]);
    expect(w.totals.warnings[0]).toMatch(/^PRs of merged or deleted branches not listed/);
  });

  it('asks for pull requests only when a run has lost its link', async () => {
    const m = world();
    await run(['weekly'], { ...setup().io, fetch: m.fetch });
    expect(m.calls.some((c) => c.url.includes('/pulls?'))).toBe(false);
  });
});

describe('repository from the clone', () => {
  it('without --repo or GITHUB_REPOSITORY it takes owner/name from the github.com origin', async () => {
    const s = setup();
    execFileSync('git', ['init', '-q'], { cwd: s.dir });
    execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/example-org/shop.git'], { cwd: s.dir });
    const m = world();
    const o = await run(['pr', '--pr', '42'], { ...s.io, env: { GITHUB_TOKEN: 'gh-test' }, fetch: m.fetch });
    expect(o.code).toBe(0);
    expect(m.calls[0]!.url).toBe('https://api.github.com/repos/example-org/shop/pulls/42');
  });

  it('--repo and GITHUB_REPOSITORY still win over the origin', async () => {
    const s = setup();
    execFileSync('git', ['init', '-q'], { cwd: s.dir });
    execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:other/thing.git'], { cwd: s.dir });
    const m = world();
    expect((await run(['pr', '--pr', '42'], { ...s.io, fetch: m.fetch })).code).toBe(0);
    expect(m.calls[0]!.url).toContain('/repos/example-org/shop/');
  });

  it('with no origin it still says how to name the repository', async () => {
    const s = setup();
    expect((await run(['pr', '--pr', '42'], { ...s.io, env: {}, fetch: world().fetch })).code).toBe(2);
    expect(s.err[0]).toMatch(/repository unknown: pass --repo/);
  });
});

describe('--format json errors', () => {
  it('are one JSON object on stdout, with the text on stderr', async () => {
    const s = setup();
    const o = await run(['pr', '--pr', '42', '-f', 'json'], { ...s.io, env: {}, fetch: world().fetch });
    expect(o.code).toBe(2);
    expect(JSON.parse(s.out[0]!)).toEqual({ error: { kind: 'config', message: expect.stringMatching(/^config error: repository unknown/) }, code: 2 });
    expect(s.err[0]).toMatch(/^config error: repository unknown/);
  });

  it('cover usage errors and API errors too, in each spelling of the flag', async () => {
    for (const argv of [['pr', '--bogus', '--format', 'json'], ['pr', '--format=json', '--bogus'], ['nope', '-f', 'json']]) {
      const s = setup();
      expect((await run(argv, { ...s.io, fetch: world().fetch })).code).toBe(2);
      const e = JSON.parse(s.out[0]!);
      expect(e.error.kind).toBe('usage');
      expect(e.error.message).not.toContain('\n');
    }
    const s = setup();
    expect((await run(['pr', '--pr', '404', '-f', 'json'], { ...s.io, fetch: world().fetch })).code).toBe(1);
    expect(JSON.parse(s.out[0]!).error.kind).toBe('error');
  });

  it('text format errors stay text only', async () => {
    const s = setup();
    await run(['pr', '--pr', '42'], { ...s.io, env: {}, fetch: world().fetch });
    expect(s.out).toEqual([]);
  });
});

describe('text output', () => {
  it('says "1 run", not "1 runs"', () => {
    const one = { ...summarize([], { table: DEFAULT_PRICES, runnerMap: {}, isPublic: false }), runs: 1 };
    expect(textSummary(one)).toMatch(/ · 1 run · /);
    expect(plural(2, 'run')).toBe('2 runs');
  });

  it('shows failed-run cost when there is some, as the PR comment and JSON do', () => {
    const s = summarize([], { table: DEFAULT_PRICES, runnerMap: {}, isPublic: false });
    expect(textSummary(s)).not.toContain('failed');
    s.byBucket.failed.micros = 250_000;
    expect(textSummary(s).split('\n')[0]).toContain(' · failed runs $0.25');
  });
});

describe('GitHub.listRunsForPull', () => {
  it('includes fork-PR runs (empty pull_requests) from the head repo and pages through results', async () => {
    const fork = { ...PULL_42, head: { ...PULL_42.head, repo: { full_name: 'someone/shop' } } };
    const page1 = Array.from({ length: 100 }, (_, i) => mkRun({ id: i + 1, name: 'CI', pull_requests: [], head_repository: { full_name: 'someone/shop' } }));
    const page2 = [
      mkRun({ id: 101, name: 'CI', pull_requests: [], head_repository: { full_name: 'other/shop' } }),
      mkRun({ id: 102, name: 'CI', event: 'push', pull_requests: [], head_repository: { full_name: 'someone/shop' } }),
    ];
    const m = mockFetch().on('GET', /actions\/runs\?/, (c) => ({ workflow_runs: new URL(c.url).searchParams.get('page') === '1' ? page1 : page2 }));
    const gh = new GitHub('example-org', 'shop', 't', m.fetch);
    const runs = await gh.listRunsForPull(fork as any, 1000);
    expect(runs).toHaveLength(100);
    expect(m.calls).toHaveLength(2);
  });
});

describe('action', () => {
  it('maps inputs per mode', () => {
    expect(actionArgs({ INPUT_MODE: 'pr', INPUT_BUDGET: '5', INPUT_COMMENT: 'true', INPUT_CONFIG: '.tollbook.yml' })).toEqual([
      'pr', '--format', 'text', '--config', '.tollbook.yml', '--budget', '5', '--comment',
    ]);
    expect(actionArgs({ INPUT_COMMENT: 'false' })).toEqual(['pr', '--format', 'text']);
    expect(actionArgs({ INPUT_MODE: 'weekly', INPUT_DAYS: '14', INPUT_ISSUE: 'true', INPUT_BUDGET: '5' })).toEqual([
      'weekly', '--format', 'text', '--days', '14', '--issue',
    ]);
  });

  it('writes outputs and the job summary; budget failure returns 1', async () => {
    const s = setup('runner_map: { org-8core: linux_8_core }');
    const outFile = join(s.dir, 'out');
    const sum = join(s.dir, 'sum');
    const ev = join(s.dir, 'event.json');
    writeFileSync(outFile, '');
    writeFileSync(sum, '');
    writeFileSync(ev, JSON.stringify({ workflow_run: { pull_requests: [{ number: 42 }] } }));
    vi.stubGlobal('fetch', world().fetch);
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const code = await main({
      GITHUB_WORKSPACE: s.dir,
      GITHUB_OUTPUT: outFile,
      GITHUB_STEP_SUMMARY: sum,
      GITHUB_REPOSITORY: REPO,
      GITHUB_EVENT_PATH: ev,
      'INPUT_GITHUB-TOKEN': 'gh-test',
      INPUT_BUDGET: '0.50',
      INPUT_COMMENT: 'true',
    });
    vi.unstubAllGlobals();
    expect(code).toBe(1);
    const outputs = readFileSync(outFile, 'utf8');
    expect(outputs).toMatch(/cost-usd<<ghadelim_[\w-]+\n0\.7400\n/);
    expect(outputs).toMatch(/over-budget<<ghadelim_[\w-]+\ntrue\n/);
    expect(readFileSync(sum, 'utf8')).toContain('$0.74 for this PR');
  });
});
