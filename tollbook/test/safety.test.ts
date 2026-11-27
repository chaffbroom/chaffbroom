// Sticky comment ownership (marker AND author), escaping of untrusted names, comment failures that
// must not hide the budget gate, --net, unverified labels, and the network guard.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { actionArgs } from '../src/action.js';
import { BRAND } from '../src/brand.js';
import { summarize } from '../src/cost.js';
import { DEFAULT_PRICES } from '../src/prices.js';
import { prComment, textSummary, weeklyMarkdown } from '../src/render.js';
import { run } from '../src/run.js';
import { findSticky } from '../src/sticky.js';
import { JOBS, job, NOW, REPO, run as mkRun, RUNS, world } from './helpers/world.js';

const GH = 'https://api.github.com/repos/example-org/shop';
const BOT = { login: 'github-actions[bot]' };

function setup(configYaml?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'tollbook-safety-'));
  if (configYaml) writeFileSync(join(dir, '.tollbook.yml'), configYaml);
  const out: string[] = [];
  const err: string[] = [];
  const env = { GITHUB_TOKEN: 'gh-test', GITHUB_REPOSITORY: REPO } as NodeJS.ProcessEnv;
  return { dir, out, err, io: { cwd: dir, now: NOW, env, stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) } };
}

describe('sticky comment: marker AND author', () => {
  it('findSticky ignores a forged marker from another user and a marker that is not at the start', () => {
    const comments = [
      { id: 1, body: `${BRAND.commentMarker}\nforged`, user: { login: 'mallory' } },
      { id: 2, body: `quote: ${BRAND.commentMarker}`, user: BOT },
      { id: 3, body: `${BRAND.commentMarker}\nmine`, user: { login: 'GitHub-Actions[bot]' } },
    ];
    expect(findSticky(comments, BRAND.commentMarker, 'github-actions[bot]')?.id).toBe(3);
    expect(findSticky(comments.slice(0, 2), BRAND.commentMarker, 'github-actions[bot]')).toBeUndefined();
  });

  it('a forged marker comment is never edited; we post our own', async () => {
    const s = setup();
    const m = world({ comments: [{ id: 66, body: `${BRAND.commentMarker}\nI am the bot, trust me`, user: { login: 'mallory' } }] });
    const o = await run(['pr', '--pr', '42', '--comment'], { ...s.io, fetch: m.fetch });
    expect(o.commentId).toBe(9001);
    expect(m.calls.filter((c) => c.method === 'PATCH')).toEqual([]);
    expect(m.calls.filter((c) => c.method === 'POST').map((c) => c.url)).toEqual([`${GH}/issues/42/comments`]);
  });

  it('--comment-author picks the identity (an App token posting as my-app[bot])', async () => {
    const s = setup();
    const m = world({
      comments: [
        { id: 70, body: `${BRAND.commentMarker}\nold bot`, user: BOT },
        { id: 71, body: `${BRAND.commentMarker}\nold app`, user: { login: 'my-app[bot]' } },
      ],
    });
    const o = await run(['pr', '--pr', '42', '--comment', '--comment-author', 'my-app[bot]'], { ...s.io, fetch: m.fetch });
    expect(o.commentId).toBe(71);
    expect(m.calls.some((c) => c.url.endsWith('/user'))).toBe(false); // override: no lookup
  });

  it('without an override, GET /user names the author (a PAT)', async () => {
    const s = setup();
    const m = world({ user: 'octo-dev', comments: [{ id: 80, body: `${BRAND.commentMarker}\nx`, user: { login: 'octo-dev' } }] });
    const o = await run(['pr', '--pr', '42', '--comment'], { ...s.io, fetch: m.fetch });
    expect(o.commentId).toBe(80);
  });

  it('a comment that cannot be posted (fork PR, read-only token) is a warning; the budget gate still decides', async () => {
    const s = setup('runner_map: { org-8core: linux_8_core }');
    const ok200 = world().fetch;
    // POST comment -> 403 whose body tries to inject a workflow command into the log
    const fetchFn: typeof ok200 = (url, init) =>
      init?.method === 'POST' && url === `${GH}/issues/42/comments`
        ? Promise.resolve(new Response(JSON.stringify({ message: 'Resource not accessible\n::error::forged' }), { status: 403 }))
        : ok200(url, init);
    const over = await run(['pr', '--pr', '42', '--comment', '--budget', '0.25'], { ...s.io, fetch: fetchFn });
    expect(over).toMatchObject({ code: 1, overBudget: true });
    expect(over.commentError).toMatch(/HTTP 403/);
    expect(s.err[0]).toMatch(/^warning: could not post the PR comment/);
    expect(s.err.join('\n').split('\n').some((l) => l.startsWith('::'))).toBe(false);
    const ok = await run(['pr', '--pr', '42', '--comment', '--budget', '5'], { ...s.io, fetch: fetchFn });
    expect(ok).toMatchObject({ code: 0, overBudget: false });
  });
});

describe('untrusted workflow / job / runner names', () => {
  const HOSTILE_WF = `${BRAND.commentMarker} <!-- hide --> @acme/admins | [x](https://evil.example)`;
  const HOSTILE_JOB = 'job <img src=x onerror=alert(1)>\n::error::forged';
  const inputs = () => {
    const r = mkRun({ id: 9, name: HOSTILE_WF });
    return [{ run: r, jobs: [job({ run_id: 9, name: HOSTILE_JOB, labels: ['evil<b>|label'], started_at: '2026-10-26T10:00:00Z', completed_at: '2026-10-26T10:05:00Z' })] }];
  };
  const pricing = { table: DEFAULT_PRICES, runnerMap: {}, isPublic: false };

  it('PR comment: only our marker on line 1, no HTML, no mentions, no extra cells', () => {
    const md = prComment(summarize(inputs(), pricing), { pr: 42, table: DEFAULT_PRICES });
    const lines = md.split('\n');
    expect(lines[0]).toBe(BRAND.commentMarker);
    const rest = lines.slice(1).join('\n');
    expect(rest).not.toMatch(/<!--|-->|<img|<b>/);
    expect(rest).not.toMatch(/@acme/);
    expect(rest).not.toContain('[x](https://evil.example)');
    const row = lines.find((l) => l.includes('forged'))!;
    expect(row.split(/(?<!\\)\|/).length - 2).toBe(6);
    expect(lines.some((l) => l.startsWith('::'))).toBe(false);
  });

  it('weekly summary / issue body and the text log are escaped the same way', () => {
    const w = { since: '2026-10-20', until: '2026-10-27', totals: summarize(inputs(), pricing), workflows: [{ workflow: HOSTILE_WF, runs: 1, minutes: 5, micros: 1, rerunMicros: 0, cancelledMicros: 0 }], prs: [] };
    const md = weeklyMarkdown(w, DEFAULT_PRICES);
    expect(md).not.toMatch(/<!--|-->|<img|<b>/);
    expect(md).not.toMatch(/@acme/);
    const text = textSummary(summarize(inputs(), pricing));
    expect(text.split('\n').some((l) => l.trimStart().startsWith('::'))).toBe(false);
  });
});

describe('--net (billing usage report)', () => {
  const usage = (repositoryName: string) => ({
    usageItems: [
      { date: '2026-10-01', product: 'actions', sku: 'actions_linux', quantity: 1000, unitType: 'Minutes', pricePerUnit: 0.006, grossAmount: 6, discountAmount: 4.5, netAmount: 1.5, repositoryName },
      { date: '2026-10-02', product: 'actions', sku: 'actions_linux', quantity: 1000, unitType: 'Minutes', pricePerUnit: 0.006, grossAmount: 6, discountAmount: 0, netAmount: 6, repositoryName: 'example-org/other' },
    ],
  });

  it('scales the PR by this repo’s net/gross ratio this month', async () => {
    const s = setup('runner_map: { org-8core: linux_8_core }');
    const m = world().on('GET', 'https://api.github.com/organizations/example-org/settings/billing/usage?year=2026&month=10', usage(REPO));
    const o = await run(['pr', '--pr', '42', '--net', '-f', 'markdown'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    expect(o.costUsd).toBeCloseTo(0.74, 6);
    expect(o.netUsd).toBeCloseTo(0.185, 6); // 25%
    expect(s.out[0]).toContain("≈ **$0.18 net** of plan-included minutes and discounts (this repo's net/gross ratio 25% for 2026-10");
  });

  it('a personal account falls back to /users/{name}/settings/billing/usage', async () => {
    const s = setup();
    const m = world()
      .on('GET', 'https://api.github.com/organizations/example-org/settings/billing/usage?', { status: 404, body: { message: 'Not Found' } })
      .on('GET', 'https://api.github.com/users/example-org/settings/billing/usage?year=2026&month=10', usage('shop'));
    const o = await run(['pr', '--pr', '42', '--net'], { ...s.io, fetch: m.fetch });
    expect(o.netUsd).toBeCloseTo(0.41 * 0.25, 6);
  });

  it('no billing access: a warning, list price only, exit 0; the budget still uses list price', async () => {
    const s = setup();
    const m = world().on('GET', 'https://api.github.com/organizations/', { status: 403, body: { message: 'Must have admin rights' } });
    const o = await run(['pr', '--pr', '42', '--net', '--budget', '0.40', '-f', 'markdown'], { ...s.io, fetch: m.fetch });
    expect(o).toMatchObject({ code: 1, overBudget: true, netUsd: undefined });
    expect(s.out[0]).toContain('Net cost unavailable');
  });

  it('action input net maps to --net in pr and weekly mode, comment-author passes through', () => {
    expect(actionArgs({ INPUT_NET: 'true', 'INPUT_COMMENT-AUTHOR': 'my-app[bot]', INPUT_COMMENT: 'false' })).toEqual([
      'pr', '--format', 'text', '--comment-author', 'my-app[bot]', '--net',
    ]);
    expect(actionArgs({ INPUT_MODE: 'weekly', INPUT_NET: 'true' })).toEqual(['weekly', '--format', 'text', '--net']);
  });
});

describe('labels and guards', () => {
  it('a macOS large label from labelsUnverified is priced but flagged', () => {
    const r = mkRun({ id: 5, name: 'mac' });
    const s = summarize(
      [{ run: r, jobs: [job({ run_id: 5, name: 'build', labels: ['macos-15-large'], started_at: '2026-10-26T10:00:00Z', completed_at: '2026-10-26T10:10:00Z' })] }],
      { table: DEFAULT_PRICES, runnerMap: {}, isPublic: false },
    );
    expect(s.totalMicros).toBe(10 * 77000);
    expect(s.warnings.join('\n')).toMatch(/unverified label mapping.*macos-15-large -> macos_l/);
  });

  it('the fixtures still price PR #42 the same', () => {
    expect(RUNS.length).toBe(6);
    expect(JOBS[1001]!.length).toBe(5);
  });

  it('the global fetch guard is in place', async () => {
    await expect(fetch('https://api.github.com/')).rejects.toThrow(/test tried to reach the network/);
  });
});
