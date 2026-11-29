import { parseConfig } from '../src/config.js';
import { describe, expect, it } from 'vitest';
import { billableMinutes, costJobs, summarize, weekly } from '../src/cost.js';
import { DEFAULT_PRICES, type PricingContext } from '../src/prices.js';
import { BRAND } from '../src/brand.js';
import { prComment, usd, weeklyMarkdown } from '../src/render.js';
import { JOBS, RUNS, job, run } from './helpers/world.js';

const pricing = (runnerMap = {}, isPublic = false): PricingContext => ({ table: DEFAULT_PRICES, runnerMap, isPublic });
const prInputs = RUNS.filter((r) => r.pull_requests?.some((p) => p.number === 42) && r.event === 'pull_request').map((r) => ({ run: r, jobs: JOBS[r.id]! }));

describe('billableMinutes', () => {
  it('rounds each job up to the whole minute', () => {
    expect(billableMinutes({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:00:01Z' })).toBe(1);
    expect(billableMinutes({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:02:00Z' })).toBe(2);
    expect(billableMinutes({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:02:00.001Z' })).toBe(3);
    expect(billableMinutes({ started_at: null, completed_at: '2026-01-01T00:00:00Z' })).toBe(0);
  });
});

describe('costJobs', () => {
  it('splits reruns, carry-overs, cancelled and skipped', () => {
    const c1 = costJobs({ run: RUNS[0]!, jobs: JOBS[1001]! }, pricing());
    expect(c1.map((j) => [j.name, j.runAttempt, j.bucket, j.minutes, j.micros])).toEqual([
      ['test (node 20)', 1, 'rerun', 11, 66000],
      ['lint', 1, 'useful', 2, 12000],
      ['build-mac', 1, 'useful', 4, 248000],
      ['test (node 20)', 2, 'useful', 10, 60000],
      // attempt-2 "lint" carry-over has identical timing and is dropped
    ]);
    const c2 = costJobs({ run: RUNS[1]!, jobs: JOBS[1002]! }, pricing());
    expect(c2.map((j) => [j.name, j.bucket, j.minutes])).toEqual([
      ['test (node 20)', 'cancelled', 4],
      ['lint', 'cancelled', 0],
    ]);
  });

  it('a job still running is not costed', () => {
    const r = run({ id: 1, name: 'CI' });
    const c = costJobs({ run: r, jobs: [job({ run_id: 1, name: 'x', status: 'in_progress', started_at: '2026-10-26T10:00:00Z' })] }, pricing());
    expect(c[0]).toMatchObject({ bucket: 'in-progress', minutes: 0 });
  });
});

describe('summarize (PR #42)', () => {
  it('totals with an unpriced larger runner', () => {
    const s = summarize(prInputs, pricing());
    expect(s.runs).toBe(4);
    expect(s.rerunRuns).toBe(1);
    expect(s.cancelledRuns).toBe(1);
    expect(s.minutes).toBe(11 + 2 + 4 + 10 + 4 + 20 + 15);
    expect(s.totalMicros).toBe(66000 + 12000 + 248000 + 60000 + 24000);
    expect(s.byBucket.rerun).toEqual({ minutes: 11, micros: 66000, jobs: 1 });
    expect(s.byBucket.cancelled.micros).toBe(24000);
    expect(s.warnings[0]).toMatch(/Unpriced runner labels.*org-8core/);
    expect(s.jobs[0]).toMatchObject({ workflow: 'CI', job: 'build-mac', micros: 248000, runner: 'actions_macos' });
    const test = s.jobs.find((j) => j.job === 'test (node 20)')!;
    expect(test).toMatchObject({ executions: 3, minutes: 25, micros: 150000, wasteMicros: 90000 });
    expect(s.bySku.map((x) => x.sku)).toEqual(['actions_macos', 'actions_linux', 'self-hosted', 'unknown']);
  });

  it('runner_map prices the larger runner', () => {
    const s = summarize(prInputs, pricing({ 'org-8core': 'linux_8_core' }));
    expect(s.totalMicros).toBe(410000 + 15 * 22000);
    expect(s.warnings).toEqual([]);
  });

  it('public repo: standard runners free', () => {
    const s = summarize(prInputs, pricing({ 'org-8core': 'linux_8_core' }, true));
    expect(s.totalMicros).toBe(15 * 22000);
  });

  it('ignore_workflows drops a workflow by its file or id, never by its name', () => {
    const withPath = prInputs.map((i) => ({ ...i, run: { ...i.run, path: i.run.name === 'CI' ? '.github/workflows/ci.yml@refs/pull/42/merge' : '.github/workflows/other.yml' } }));
    expect(summarize(withPath, pricing(), ['.github/workflows/ci.yml']).runs).toBe(2);
    expect(summarize(withPath, pricing(), ['ci.yml']).runs).toBe(2);
    expect(summarize(withPath, pricing(), [String(withPath[0]!.run.workflow_id)]).runs).toBe(3);
  });

  // Finding 8: a PR renames its expensive workflow to the ignored name; its cost must still count.
  it('a workflow renamed to an ignored name is still counted (names are not matched)', () => {
    const spoofed = prInputs.map((i) => ({ ...i, run: { ...i.run, name: 'Chaffbroom Tollbook', path: '.github/workflows/ci.yml' } }));
    const all = summarize(spoofed, pricing()).totalMicros;
    expect(summarize(spoofed, pricing(), ['.github/workflows/tollbook-pr.yml']).totalMicros).toBe(all);
    expect(all).toBeGreaterThan(0);
    expect(() => parseConfig('ignore_workflows: [Chaffbroom Tollbook]')).toThrow(/not a workflow file or id/);
    expect(parseConfig('ignore_workflows: [.github/workflows/tollbook-pr.yml, 1234]').ignoreWorkflows).toEqual(['.github/workflows/tollbook-pr.yml', '1234']);
  });
});

describe('render', () => {
  it('usd formatting', () => {
    expect(usd(0)).toBe('$0.00');
    expect(usd(2000)).toBe('<$0.01');
    expect(usd(410000)).toBe('$0.41');
    expect(usd(12_345_678)).toBe('$12.35');
  });

  it('PR comment carries the marker, totals, waste, job table, budget and price source', () => {
    const s = summarize(prInputs, pricing({ 'org-8core': 'linux_8_core' }));
    const md = prComment(s, { pr: 42, table: DEFAULT_PRICES, budgetUsd: 0.5 });
    expect(md.split('\n')[0]).toBe(BRAND.commentMarker);
    expect(md).toContain(`### ${BRAND.displayName}: $0.74 for this PR`);
    expect(md).toContain('4 workflow runs · 66 billable minutes · 1 rerun · 1 cancelled');
    expect(md).toContain('**Waste:** $0.09 (reruns $0.07 / 11 min, cancelled $0.02 / 4 min)');
    expect(md).toContain('**Over budget:** $0.74 > $0.50');
    // names and runner labels are escaped (mdText): `_` and `(` are backslash-escaped
    expect(md).toContain('| E2E / playwright | linux\\_8\\_core | 1 | 15 | $0.33 | - |');
    expect(md).toContain('| CI / test \\(node 20\\) | actions\\_linux | 3 | 25 | $0.15 | $0.09 |');
    expect(md).toContain('Budget checked against list price');
    expect(md).toContain('effective 2026-01-01');
    expect(md).toContain('https://docs.github.com/en/billing/reference/actions-runner-pricing');
  });

  it('weekly: top workflows by cost and rerun waste', () => {
    const all = RUNS.map((r) => ({ run: r, jobs: JOBS[r.id]! }));
    const w = weekly(all, pricing({ 'org-8core': 'linux_8_core' }), '2026-10-20', '2026-10-27');
    expect(w.workflows.map((x) => [x.workflow, x.runs, x.micros, x.rerunMicros])).toEqual([
      ['CI', 4, 410000 + 2 * 30 * 6000, 66000],
      ['E2E', 1, 330000, 0],
      ['Deploy preview', 1, 0, 0],
    ]);
    expect(w.prs.map((p) => [p.number, p.micros])).toEqual([
      [42, 740000],
      [77, 180000],
    ]);
    const md = weeklyMarkdown(w, DEFAULT_PRICES, 2);
    expect(md).toContain('#### Top 2 most expensive workflows');
    expect(md).toContain('**Rerun waste: $0.07** (11 min)');
    expect(md).toContain('| 1 | CI | 4 | 91 | $0.77 | $0.07 | $0.02 |');
    expect(md).not.toContain('| 3 |');
  });
});
