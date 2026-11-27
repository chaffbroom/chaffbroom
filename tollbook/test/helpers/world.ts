import type { GhJob, GhRun } from '../../src/github.js';
import { mockFetch } from './mockFetch.js';

export const REPO = 'example-org/shop';
const GH = 'https://api.github.com/repos/example-org/shop';
export const NOW = new Date('2026-10-27T12:00:00Z');

let jobId = 1;
export function job(p: Partial<GhJob> & Pick<GhJob, 'run_id' | 'name'>): GhJob {
  return {
    id: jobId++,
    run_attempt: 1,
    status: 'completed',
    conclusion: 'success',
    started_at: null,
    completed_at: null,
    labels: ['ubuntu-latest'],
    runner_name: 'GitHub Actions 1',
    runner_group_name: 'GitHub Actions',
    workflow_name: undefined,
    ...p,
  };
}

export function run(p: Partial<GhRun> & Pick<GhRun, 'id' | 'name'>): GhRun {
  return {
    workflow_id: p.id * 10,
    run_attempt: 1,
    event: 'pull_request',
    status: 'completed',
    conclusion: 'success',
    head_branch: 'feature-cache',
    head_sha: 'abc',
    created_at: '2026-10-26T10:00:00Z',
    updated_at: '2026-10-26T11:00:00Z',
    pull_requests: [{ number: 42 }],
    head_repository: { full_name: REPO },
    ...p,
  };
}

const t = (hms: string) => `2026-10-26T${hms}Z`;

/**
 * PR #42 on a private repo:
 *  run 1001 "CI": attempt 1 test failed (11 min, rerun), attempt 2 test passed (10 min); lint 2 min with a
 *            carried-over duplicate in attempt 2; build-mac 4 min on macOS.
 *  run 1002 "CI": cancelled by concurrency: test 4 min cancelled, lint never started.
 *  run 1003 "Deploy preview": 20 min self-hosted ($0).
 *  run 1004 "E2E": 15 min on an org larger-runner label "org-8core" (unpriced unless mapped).
 *  run 1005 push on the same branch (not part of the PR), run 1006 another PR (#77) from the same branch name.
 */
export const RUNS: GhRun[] = [
  run({ id: 1001, name: 'CI', run_attempt: 2 }),
  run({ id: 1002, name: 'CI', conclusion: 'cancelled' }),
  run({ id: 1003, name: 'Deploy preview' }),
  run({ id: 1004, name: 'E2E' }),
  run({ id: 1005, name: 'CI', event: 'push', pull_requests: [] }),
  run({ id: 1006, name: 'CI', pull_requests: [{ number: 77 }] }),
];

export const JOBS: Record<number, GhJob[]> = {
  1001: [
    job({ run_id: 1001, name: 'test (node 20)', conclusion: 'failure', started_at: t('10:00:00'), completed_at: t('10:10:30') }),
    job({ run_id: 1001, name: 'lint', started_at: t('10:00:00'), completed_at: t('10:02:00') }),
    job({ run_id: 1001, name: 'build-mac', labels: ['macos-latest'], started_at: t('10:00:00'), completed_at: t('10:04:00') }),
    job({ run_id: 1001, run_attempt: 2, name: 'test (node 20)', started_at: t('10:20:00'), completed_at: t('10:29:10') }),
    job({ run_id: 1001, run_attempt: 2, name: 'lint', started_at: t('10:00:00'), completed_at: t('10:02:00') }),
  ],
  1002: [
    job({ run_id: 1002, name: 'test (node 20)', conclusion: 'cancelled', started_at: t('09:00:00'), completed_at: t('09:03:01') }),
    job({ run_id: 1002, name: 'lint', conclusion: 'cancelled', started_at: null, completed_at: t('09:03:01') }),
  ],
  1003: [job({ run_id: 1003, name: 'deploy', labels: ['self-hosted', 'linux', 'x64'], runner_group_name: 'Default', started_at: t('11:00:00'), completed_at: t('11:20:00') })],
  1004: [job({ run_id: 1004, name: 'playwright', labels: ['org-8core'], runner_group_name: 'larger', started_at: t('11:00:00'), completed_at: t('11:15:00') })],
  1005: [job({ run_id: 1005, name: 'test (node 20)', started_at: t('08:00:00'), completed_at: t('08:30:00') })],
  1006: [job({ run_id: 1006, name: 'test (node 20)', started_at: t('08:00:00'), completed_at: t('08:30:00') })],
};

export const PULL_42 = {
  number: 42,
  title: 'Speed up cache',
  state: 'open',
  head: { ref: 'feature-cache', sha: 'abc', repo: { full_name: REPO } },
  base: { ref: 'main', repo: { full_name: REPO, private: true } },
};

export interface WorldOptions {
  comments?: { id: number; body: string; user?: { login: string } }[];
  isPublic?: boolean;
  /** Login GET /user returns (a PAT); omitted = 403, as for GITHUB_TOKEN. */
  user?: string;
}

export function world(opts: WorldOptions = {}) {
  const m = mockFetch();
  m.on('GET', `${GH}/pulls/42`, { ...PULL_42, base: { ...PULL_42.base, repo: { ...PULL_42.base.repo, private: !opts.isPublic } } });
  m.on('GET', `${GH}/pulls/404`, { status: 404, body: { message: 'Not Found' } });
  m.on('GET', /\/actions\/runs\?/, (c) => {
    const u = new URL(c.url);
    const page = Number(u.searchParams.get('page'));
    const all = u.searchParams.get('branch') ? RUNS : RUNS;
    return { total_count: all.length, workflow_runs: page === 1 ? all : [] };
  });
  m.on('GET', /\/actions\/runs\/\d+\/jobs\?/, (c) => {
    const id = Number(/runs\/(\d+)\/jobs/.exec(c.url)![1]);
    if (!c.url.includes('filter=all')) throw new Error('jobs must be listed with filter=all');
    return { total_count: JOBS[id]!.length, jobs: JOBS[id] };
  });
  m.on('GET', `${GH}/actions/caches?`, {
    total_count: 2,
    actions_caches: [
      { id: 1, ref: 'refs/pull/42/merge', key: 'npm-linux-abc', version: 'v', last_accessed_at: '2026-10-26T10:01:00Z', created_at: '2026-10-25T10:00:00Z', size_in_bytes: 150 * 1024 * 1024 },
      { id: 2, ref: 'refs/pull/42/merge', key: 'npm-macos-abc', version: 'v', last_accessed_at: '2026-10-26T10:03:00Z', created_at: '2026-10-25T10:00:00Z', size_in_bytes: 50 * 1024 * 1024 },
    ],
  });
  m.on('GET', `${GH}/issues/42/comments?`, opts.comments ?? []);
  m.on('POST', `${GH}/issues/42/comments`, (c) => ({ id: 9001, body: c.body.body }));
  m.on('PATCH', `${GH}/issues/comments/`, (c) => ({ id: Number(c.url.split('/').pop()), body: c.body.body }));
  m.on('POST', `${GH}/issues`, (c) => ({ number: 500, html_url: 'https://github.com/example-org/shop/issues/500', title: c.body.title }));
  m.on('GET', /\/repos\/example-org\/shop$/, { full_name: REPO, private: !opts.isPublic });
  m.on('GET', /^https:\/\/api\.github\.com\/user$/, opts.user ? { login: opts.user } : { status: 403, body: { message: 'Resource not accessible by integration' } });
  return m;
}
