// Tollbook on GitLab CI and Bitbucket Pipelines, from fixtures shaped like the real API answers
// (checked against gitlab.com and bitbucket.org test projects on 2026-11-29).
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toStep } from '../src/bitbucket.js';
import { toJob } from '../src/gitlab.js';
import { changeNumber, ciHost } from '../src/platform.js';
import { BITBUCKET_PRICES, GITLAB_PRICES } from '../src/prices.js';
import { stickyMarker } from '../src/render.js';
import { run, resolveRepo } from '../src/run.js';
import { mockFetch } from './helpers/mockFetch.js';

const fixture = (n: string) => JSON.parse(readFileSync(join(__dirname, 'fixtures', n), 'utf8'));
const NOW = new Date('2026-11-29T12:00:00Z');
const GL = 'https://gitlab.com/api/v4/projects/acme%2Fshop';
const BB = 'https://api.bitbucket.org/2.0/repositories/acme/shop';
const esc = (s: string) => s.replace(/[.?*+^$()[\]{}|\\]/g, '\\$&');

function io(env: NodeJS.ProcessEnv) {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { cwd: mkdtempSync(join(tmpdir(), 'tollbook-pl-')), now: NOW, env, stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) } };
}

interface Note { id: number; body: string; system?: boolean; author: { username: string } }

function gitlab(notes: Note[] = []) {
  const m = mockFetch();
  m.on('GET', new RegExp(`^${esc(GL)}/merge_requests/5$`), { iid: 5, source_branch: 'feature-x', created_at: '2026-11-28T09:00:00Z' });
  m.on('GET', new RegExp(`^${esc(GL)}/merge_requests/5/pipelines`), [{ id: 500, sha: 'abc', ref: 'refs/merge-requests/5/head', status: 'running', source: 'merge_request_event' }]);
  m.on('GET', new RegExp(`^${esc(GL)}/pipelines/500/jobs`), fixture('gitlab-jobs.json'));
  m.on('GET', new RegExp(`^${esc(GL)}/pipelines/500/bridges`), []);
  m.on('GET', /\/api\/v4\/user$/, { username: 'cost-bot' });
  m.on('GET', new RegExp(`^${esc(GL)}/merge_requests/5/notes`), notes);
  m.on('POST', new RegExp(`^${esc(GL)}/merge_requests/5/notes$`), (c) => ({ id: 77, body: c.body.body }));
  m.on('PUT', new RegExp(`^${esc(GL)}/merge_requests/5/notes/\\d+$`), (c) => ({ id: 1, body: c.body.body }));
  m.on('GET', new RegExp(`^${esc(GL)}$`), { id: 42 });
  return m;
}

const CI_ENV = { GITLAB_CI: 'true', CI_PROJECT_PATH: 'acme/shop', CI_SERVER_URL: 'https://gitlab.com', CI_MERGE_REQUEST_IID: '5', CI_JOB_ID: '9006', GITLAB_TOKEN: 'glt' };

describe('GitLab CI', () => {
  it('compute minutes: duration x the machine cost factor; own runners count $0; retried, cancelled and manual jobs land in their buckets', async () => {
    const s = io(CI_ENV);
    const o = await run(['mr', '--format', 'json'], { ...s.io, fetch: gitlab().fetch });
    expect(o.code).toBe(0);
    const j = JSON.parse(s.out[0]!);
    expect(j.platform).toBe('gitlab');
    expect(j.pr).toBe(5);
    // e2e 5 min x 2 (medium) = 10; flaky 1.5 retried + 1 failed; lint 0.5 cancelled; build 2 min on our runner.
    expect(j.hostedMinutes).toBeCloseTo(13);
    expect(j.ownMinutes).toBeCloseTo(2);
    expect(j.totalMicros).toBe(130_000);
    expect(j.byBucket.rerun).toMatchObject({ jobs: 1, micros: 15_000 });
    expect(j.byBucket.cancelled).toMatchObject({ jobs: 1, micros: 5_000 });
    expect(j.byBucket.failed).toMatchObject({ jobs: 1, micros: 10_000 });
    expect(j.byBucket.skipped.jobs).toBe(1);
    // the cost job itself (CI_JOB_ID) is left out, so nothing is "still running"
    expect(j.byBucket['in-progress'].jobs).toBe(0);
    expect(j.warnings).toEqual([]);
  });

  it('the machine comes from the saas tag, else the runner description, else Linux small', () => {
    const base = { id: 1, name: 'x', status: 'success', duration: 60, runner: { is_shared: true, runner_type: 'instance_type', description: '' } };
    expect(toJob({ ...base, tag_list: ['saas-linux-xlarge-amd64'] }, 1, 'p', GITLAB_PRICES, true)).toMatchObject({ labels: ['saas-linux-xlarge-amd64'], minutes_override: 6 });
    expect(toJob({ ...base, runner: { ...base.runner, description: 'k8s.saas-linux-large-amd64.runners-manager.gitlab.com/x' } }, 1, 'p', GITLAB_PRICES, true).minutes_override).toBe(3);
    expect(toJob({ ...base }, 1, 'p', GITLAB_PRICES, true).minutes_override).toBe(1);
    // a self-managed server: every runner is the user's own
    expect(toJob({ ...base }, 1, 'p', GITLAB_PRICES, false).labels).toEqual(['own-runner']);
  });

  it('posts one sticky MR note as the token\'s user, updates it next time, and ignores a marker someone else pasted', async () => {
    const marker = stickyMarker('gitlab');
    const notes: Note[] = [
      { id: 1, body: `${marker}\nold`, author: { username: 'someone-else' } },
      { id: 2, body: 'lgtm', author: { username: 'cost-bot' } },
    ];
    let s = io(CI_ENV);
    let m = gitlab(notes);
    let o = await run(['mr', '--comment'], { ...s.io, fetch: m.fetch });
    expect(o.commentId).toBe(77);
    const posted = m.calls.find((c) => c.method === 'POST')!.body.body as string;
    expect(posted.startsWith('<!-- chaffbroom-tollbook:sticky -->\n### Chaffbroom Tollbook: $0.13 for this MR')).toBe(true);
    expect(posted).toContain('1 pipeline · 13 compute minutes + 2 min on your own runners · 1 retried job · 0 cancelled');
    expect(posted).toContain('| MR pipeline / build | self-hosted | 1 | 2 | $0.00 | - |');
    expect(s.out[0]).toMatch(/^MR !5: total \$0\.13/);

    s = io(CI_ENV);
    m = gitlab([...notes, { id: 3, body: posted, author: { username: 'cost-bot' } }]);
    o = await run(['mr', '--comment'], { ...s.io, fetch: m.fetch });
    expect(m.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.url.replace(GL, '')}`)).toEqual(['PUT /merge_requests/5/notes/3']);
  });

  it('the budget gate fails the job; a note that cannot be posted does not stop it', async () => {
    const s = io(CI_ENV);
    const m = gitlab();
    m.calls.length = 0;
    const failing = mockFetch().on('POST', /notes$/, { status: 403, body: { message: '403 Forbidden' } });
    const o = await run(['mr', '--comment', '--budget', '0.10'], { ...s.io, fetch: (u, i) => ((i?.method ?? 'GET') === 'POST' ? failing.fetch(u, i) : m.fetch(u, i)) });
    expect(o.code).toBe(1);
    expect(o.overBudget).toBe(true);
    expect(o.commentError).toMatch(/403/);
    expect(s.err.join('\n')).toMatch(/MR !5 CI cost \$0\.13 is over the \$0\.10 budget/);
  });

  it('finds the MR of a branch pipeline from CI_OPEN_MERGE_REQUESTS (this project only)', async () => {
    const host = ciHost({ platform: 'gitlab', path: 'acme/shop', api: 'https://gitlab.com/api/v4' }, {}, mockFetch().fetch, GITLAB_PRICES);
    expect(await changeNumber(host, undefined, { CI_OPEN_MERGE_REQUESTS: 'other/proj!3,acme/shop!12' })).toBe(12);
    expect(await changeNumber(host, 4, { CI_MERGE_REQUEST_IID: '9' })).toBe(4);
  });

  it('the open MR of a branch is this project\'s, never a fork\'s with the same branch name', async () => {
    const m = mockFetch()
      .on('GET', new RegExp(`^${esc(GL)}/merge_requests\\?`), [{ iid: 8, source_branch: 'b', source_project_id: 99 }, { iid: 3, source_branch: 'b', source_project_id: 42 }])
      .on('GET', new RegExp(`^${esc(GL)}$`), { id: 42 });
    const host = ciHost({ platform: 'gitlab', path: 'acme/shop', api: 'https://gitlab.com/api/v4' }, {}, m.fetch, GITLAB_PRICES);
    expect(await changeNumber(host, undefined, { CI_COMMIT_BRANCH: 'b' })).toBe(3);
    const only = mockFetch().on('GET', new RegExp(`^${esc(GL)}/merge_requests\\?`), [{ iid: 8, source_branch: 'b', source_project_id: 99 }]).on('GET', new RegExp(`^${esc(GL)}$`), { id: 42 });
    expect(await changeNumber(ciHost({ platform: 'gitlab', path: 'acme/shop', api: 'https://gitlab.com/api/v4' }, {}, only.fetch, GITLAB_PRICES), undefined, { CI_COMMIT_BRANCH: 'b' })).toBeUndefined();
  });

  it('weekly: MR pipelines by their ref, branch pipelines by the newest earlier MR of the branch, schedules by none; an issue', async () => {
    const m = mockFetch();
    m.on('GET', new RegExp(`^${esc(GL)}/pipelines\\?`), [
      { id: 600, ref: 'refs/merge-requests/8/head', status: 'success', source: 'merge_request_event', created_at: '2026-11-27T10:00:00Z' },
      { id: 601, ref: 'feature-y', status: 'success', source: 'push', created_at: '2026-11-27T11:00:00Z' },
      { id: 602, ref: 'main', status: 'success', source: 'schedule', created_at: '2026-11-27T12:00:00Z' },
      { id: 603, ref: 'main', status: 'success', source: 'push', created_at: '2026-11-10T12:00:00Z' },
    ]);
    m.on('GET', /\/pipelines\/\d+\/jobs/, [{ id: 1, name: 'test', status: 'success', duration: 120, tag_list: [], runner: { is_shared: true, runner_type: 'instance_type', description: '' } }]);
    m.on('GET', /\/pipelines\/\d+\/bridges/, []);
    m.on('GET', new RegExp(`^${esc(GL)}/merge_requests\\?`), [
      { iid: 11, source_branch: 'feature-y', source_project_id: 99, created_at: '2026-11-27T00:00:00Z' }, // a fork's, same branch name: ignored
      { iid: 9, source_branch: 'feature-y', source_project_id: 42, created_at: '2026-11-26T00:00:00Z' },
      { iid: 4, source_branch: 'feature-y', source_project_id: 42, created_at: '2026-11-01T00:00:00Z' },
    ]);
    m.on('GET', new RegExp(`^${esc(GL)}$`), { id: 42 });
    m.on('POST', new RegExp(`^${esc(GL)}/issues$`), { web_url: 'https://gitlab.com/acme/shop/-/issues/3' });
    const s = io({ GITLAB_TOKEN: 'glt' });
    const o = await run(['weekly', '--platform', 'gitlab', '--repo', 'acme/shop', '--issue', '--format', 'markdown'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    expect(o.issueUrl).toBe('https://gitlab.com/acme/shop/-/issues/3');
    const md = s.out[0]!;
    expect(md).toContain('**$0.06** across 3 pipelines, 6 compute minutes.');
    expect(md).toContain('#### Most expensive MRs');
    expect(md).toContain('- !8: $0.02 over 1 run');
    expect(md).toContain('- !9: $0.02 over 1 run');
    expect(md).toContain('| 1 | MR pipeline |');
    const issue = m.calls.find((c) => c.method === 'POST')!;
    expect(issue.body).toMatchObject({ labels: 'tollbook' });
  });
});

function bitbucket(comments: { id: number; content: { raw: string }; user: { uuid: string } }[] = [], hasIssues = false) {
  const m = mockFetch();
  m.on('GET', new RegExp(`^${esc(BB)}/pullrequests/7$`), { id: 7, created_on: '2026-11-28T09:00:00+00:00', source: { branch: { name: 'feature-x' } } });
  m.on('GET', new RegExp(`^${esc(BB)}/pipelines/\\?`), {
    values: [
      { uuid: '{p-20}', build_number: 20, state: { name: 'IN_PROGRESS' }, created_on: '2026-11-28T10:00:00Z', target: { type: 'pipeline_pullrequest_target', pullrequest: { id: 7 }, selector: { type: 'pull-requests', pattern: '**' } } },
      { uuid: '{p-19}', build_number: 19, state: { name: 'COMPLETED', result: { name: 'SUCCESSFUL' } }, created_on: '2026-11-28T09:30:00Z', target: { type: 'pipeline_pullrequest_target', pullrequest: { id: 8 } } },
      { uuid: '{p-18}', build_number: 18, state: { name: 'COMPLETED', result: { name: 'SUCCESSFUL' } }, created_on: '2026-11-28T08:00:00Z', target: { type: 'pipeline_ref_target', ref_type: 'branch', ref_name: 'feature-x' } },
    ],
  });
  m.on('GET', /\/pipelines\/%7Bp-20%7D\/steps\//, fixture('bitbucket-steps.json'));
  m.on('GET', /\/2\.0\/user$/, { uuid: '{bot}' });
  m.on('GET', new RegExp(`^${esc(BB)}/pullrequests/7/comments`), { values: comments });
  m.on('POST', new RegExp(`^${esc(BB)}/pullrequests/7/comments$`), { id: 501 });
  m.on('PUT', new RegExp(`^${esc(BB)}/pullrequests/7/comments/\\d+$`), { id: 1 });
  m.on('GET', new RegExp(`^${esc(BB)}$`), { has_issues: hasIssues });
  return m;
}

const BB_ENV = { BITBUCKET_REPO_FULL_NAME: 'acme/shop', BITBUCKET_PR_ID: '7', BITBUCKET_STEP_UUID: '{s-self}', BITBUCKET_TOKEN: 'bbt' };

describe('Bitbucket Pipelines', () => {
  it('build minutes are Bitbucket\'s own build_seconds_used (size included); step reruns are waste; self-hosted steps $0', async () => {
    const s = io(BB_ENV);
    const m = bitbucket();
    const o = await run(['pr', '--format', 'json'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    const j = JSON.parse(s.out[0]!);
    expect(j.platform).toBe('bitbucket');
    expect(j.runs).toBe(1); // #19 is another PR's, #18 ran before this PR was opened
    expect(j.hostedMinutes).toBeCloseTo(4.65);
    expect(j.ownMinutes).toBeCloseTo(10);
    expect(j.totalMicros).toBe(46_500);
    expect(j.byBucket.rerun).toMatchObject({ jobs: 1, micros: 20_000 });
    expect(j.jobs.find((x: { job: string }) => x.job === 'build 2x').runner).toBe('bitbucket_2x');
    expect(j.byBucket['in-progress'].jobs).toBe(0);
    expect(m.calls.every((c) => c.headers.authorization === 'Bearer bbt')).toBe(true);
  });

  it('the marker is an empty link reference (Bitbucket shows HTML comments as text); one comment, updated', async () => {
    expect(stickyMarker('bitbucket')).toBe('[//]: # (chaffbroom-tollbook:sticky)');
    let m = bitbucket();
    let s = io(BB_ENV);
    await run(['pr', '--comment'], { ...s.io, fetch: m.fetch });
    const body = m.calls.find((c) => c.method === 'POST')!.body.content.raw as string;
    expect(body.split('\n')[0]).toBe('[//]: # (chaffbroom-tollbook:sticky)');
    expect(body).not.toContain('<!--');
    expect(body).toContain('| Pipeline / step |');
    m = bitbucket([{ id: 9, content: { raw: body }, user: { uuid: '{bot}' } }]);
    s = io(BB_ENV);
    await run(['pr', '--comment'], { ...s.io, fetch: m.fetch });
    expect(m.calls.filter((c) => c.method !== 'GET').map((c) => c.method + ' ' + c.url.replace(BB, ''))).toEqual(['PUT /pullrequests/7/comments/9']);
  });

  it('size names the row from used/duration; a finished step with no build seconds ran on a self-hosted runner', () => {
    const step = (used: number, duration = 100) => toStep({ uuid: 'x', name: 's', state: { name: 'COMPLETED', result: { name: 'SUCCESSFUL' } }, duration_in_seconds: duration, build_seconds_used: used }, 1, 1, 'w', BITBUCKET_PRICES);
    expect(step(400).labels).toEqual(['4x']);
    expect(step(790).labels).toEqual(['8x']);
    expect(step(0)).toMatchObject({ labels: ['own-runner'], minutes_override: 100 / 60 });
  });

  it('weekly --issue with the issue tracker off opens nothing and says so; the summary is in --out', async () => {
    const m = mockFetch();
    m.on('GET', new RegExp(`^${esc(BB)}/pipelines/\\?`), { values: [] });
    m.on('GET', new RegExp(`^${esc(BB)}$`), { has_issues: false });
    const s = io({ BITBUCKET_REPO_FULL_NAME: 'acme/shop', BITBUCKET_TOKEN: 'bbt' });
    const o = await run(['weekly', '--issue', '--out', 'w.md'], { ...s.io, fetch: m.fetch });
    expect(o.code).toBe(0);
    expect(o.issueSkipped).toMatch(/issue tracker of this repository is off/);
    expect(m.calls.some((c) => c.method === 'POST')).toBe(false);
    expect(readFileSync(join(s.io.cwd, 'w.md'), 'utf8')).toContain('weekly summary');
  });

  it('the open PR of a branch is this repository\'s, never a fork\'s with the same branch name', async () => {
    const m = mockFetch().on('GET', new RegExp(`^${esc(BB)}/pullrequests\\?`), { values: [{ id: 8, source: { branch: { name: 'b' }, repository: { full_name: 'someone/shop' } } }, { id: 3, source: { branch: { name: 'b' }, repository: { full_name: 'acme/shop' } } }] });
    const host = ciHost({ platform: 'bitbucket', path: 'acme/shop', api: 'https://api.bitbucket.org/2.0' }, {}, m.fetch, BITBUCKET_PRICES);
    expect(await changeNumber(host, undefined, { BITBUCKET_BRANCH: 'b' })).toBe(3);
    expect(new URL(m.calls[0]!.url).searchParams.get('q')).toBe('source.branch.name = "b" AND source.repository.full_name = "acme/shop" AND state = "OPEN"');
  });

  it('a next link to another host is not followed', async () => {
    const m = mockFetch();
    m.on('GET', new RegExp(`^${esc(BB)}/pipelines/\\?`), { values: [], next: 'https://evil.example/2.0/repositories/acme/shop/pipelines/?page=2' });
    m.on('GET', new RegExp(`^${esc(BB)}$`), { has_issues: false });
    const s = io({ BITBUCKET_REPO_FULL_NAME: 'acme/shop', BITBUCKET_TOKEN: 'bbt' });
    await run(['weekly'], { ...s.io, fetch: m.fetch });
    expect(m.calls.every((c) => c.url.startsWith(BB))).toBe(true);
  });
});

describe('which repository', () => {
  it('flags, else the CI variables; GitHub stays the default', () => {
    expect(resolveRepo({ platform: 'gitlab', repo: 'a/b/c', 'gitlab-url': 'https://git.example.com' }, {}, '/nonexistent')).toEqual({ platform: 'gitlab', path: 'a/b/c', api: 'https://git.example.com/api/v4' });
    expect(resolveRepo({}, { BITBUCKET_REPO_FULL_NAME: 'w/r' }, '/nonexistent')?.platform).toBe('bitbucket');
    expect(resolveRepo({ repo: 'o/n' }, {}, '/nonexistent')?.platform).toBe('github');
    expect(() => resolveRepo({ platform: 'svn' }, {}, '/x')).toThrow(/--platform/);
  });

  it('billing is on GitHub for now; prices answers on every platform', async () => {
    const s = io({ GITLAB_CI: 'true', CI_PROJECT_PATH: 'acme/shop', GITLAB_TOKEN: 't' });
    const o = await run(['prices', '--platform', 'bitbucket'], { ...s.io, fetch: mockFetch().fetch });
    expect(o.code).toBe(0);
    expect(s.out[0]).toContain('bitbucket_2x');
  });
});
