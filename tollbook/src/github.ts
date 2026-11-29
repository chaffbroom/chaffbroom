import { GITHUB_API } from './endpoints.js';
import { HttpError, qs, requestJson, type FetchLike } from './http.js';

export interface GhPull {
  number: number;
  title: string;
  state: 'open' | 'closed';
  head: { ref: string; sha: string; repo: { full_name: string } | null };
  base: { ref: string; repo: { full_name: string; private: boolean } };
  created_at?: string;
  updated_at?: string;
}

export interface GhRun {
  id: number;
  name: string | null;
  path?: string;
  workflow_id: number;
  run_attempt: number;
  event: string;
  status: string | null;
  conclusion: string | null;
  head_branch: string | null;
  head_sha: string;
  created_at: string;
  run_started_at?: string;
  updated_at: string;
  html_url?: string;
  pull_requests: { number: number }[] | null;
  head_repository?: { full_name: string } | null;
}

export interface GhJob {
  id: number;
  run_id: number;
  run_attempt: number;
  name: string;
  workflow_name?: string | null;
  status: string;
  conclusion: string | null;
  created_at?: string;
  started_at: string | null;
  completed_at: string | null;
  labels: string[];
  runner_id?: number | null;
  runner_name?: string | null;
  runner_group_name?: string | null;
  /**
   * GitLab and Bitbucket jobs: the minutes the platform counts (compute or build minutes on its
   * hosted runners; job minutes on your own), already worked out by the adapter, not rounded.
   * GitHub jobs leave it out and are billed per job rounded up to the minute.
   */
  minutes_override?: number;
}

export interface GhCache {
  id: number;
  ref: string;
  key: string;
  version?: string;
  last_accessed_at: string;
  created_at: string;
  size_in_bytes: number;
}

export interface GhComment {
  id: number;
  body: string;
  html_url?: string;
  user?: { login?: string | null } | null;
}

export interface BillingUsageItem {
  date: string;
  product: string;
  sku: string;
  quantity: number;
  unitType: string;
  pricePerUnit: number;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  organizationName?: string;
  repositoryName?: string;
}

export class GitHub {
  private readonly headers: Record<string, string>;
  constructor(
    readonly owner: string,
    readonly repo: string,
    token: string | undefined,
    private readonly fetchFn: FetchLike,
    private readonly base = GITHUB_API,
  ) {
    this.headers = {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
  }

  private url(path: string, params: Record<string, string | number | undefined> = {}) {
    return `${this.base}/repos/${this.owner}/${this.repo}${path}${qs(params)}`;
  }

  private get<T>(url: string) {
    return requestJson<T>(this.fetchFn, url, { headers: this.headers });
  }

  /** Page through a list endpoint until a short page or `max` items. */
  private async paginate<T>(path: string, params: Record<string, string | number | undefined>, pick: (r: any) => T[], max: number): Promise<T[]> {
    const out: T[] = [];
    for (let page = 1; out.length < max; page++) {
      const res = await this.get<any>(this.url(path, { ...params, per_page: 100, page }));
      const items = pick(res) ?? [];
      out.push(...items);
      if (items.length < 100) break;
    }
    return out.slice(0, max);
  }

  /** `GET /user`: works for a PAT, fails (403) for GITHUB_TOKEN and installation tokens. */
  getAuthenticatedUser() {
    return this.get<{ login?: string } | null>(`${this.base}/user`);
  }

  getRepo() {
    return this.get<{ full_name: string; private: boolean }>(this.url(''));
  }

  /**
   * A file of the repository at `ref` (a branch), as text; null when there is none (404).
   * Used for the config of the PR's base branch, which the PR cannot change.
   */
  async getFile(path: string, ref: string): Promise<string | null> {
    const enc = path.replace(/^\.\//, '').split('/').map(encodeURIComponent).join('/');
    try {
      const body = await requestJson<unknown>(this.fetchFn, this.url(`/contents/${enc}`, { ref }), { headers: { ...this.headers, accept: 'application/vnd.github.raw+json' } });
      if (body === undefined || body === null) return '';
      return typeof body === 'string' ? body : JSON.stringify(body);
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  getPull(n: number) {
    return this.get<GhPull>(this.url(`/pulls/${n}`));
  }

  /**
   * Workflow runs that belong to a PR: runs on the PR's head branch whose `pull_requests` lists the PR,
   * or (fork PRs, where `pull_requests` is empty) pull_request* runs from the PR's head repo and branch.
   */
  async listRunsForPull(pr: GhPull, max: number): Promise<GhRun[]> {
    const runs = await this.paginate<GhRun>('/actions/runs', { branch: pr.head.ref }, (r) => r.workflow_runs, max);
    const headRepo = pr.head.repo?.full_name;
    return runs.filter((run) => {
      if (run.pull_requests?.some((p) => p.number === pr.number)) return true;
      return (
        run.event.startsWith('pull_request') &&
        run.head_branch === pr.head.ref &&
        (!headRepo || !run.head_repository || run.head_repository.full_name === headRepo) &&
        !(run.pull_requests?.length)
      );
    });
  }

  /**
   * Pull requests of any state updated on or after `sinceDate` (YYYY-MM-DD), newest first. A PR
   * that ran a workflow in the window was updated in it too, so this finds every one of them.
   */
  async listPullsUpdatedSince(sinceDate: string, max: number): Promise<GhPull[]> {
    const out: GhPull[] = [];
    for (let page = 1; out.length < max; page++) {
      const items = (await this.get<GhPull[]>(this.url('/pulls', { state: 'all', sort: 'updated', direction: 'desc', per_page: 100, page }))) ?? [];
      const recent = items.filter((p) => !p.updated_at || p.updated_at.slice(0, 10) >= sinceDate);
      out.push(...recent);
      if (items.length < 100 || recent.length < items.length) break;
    }
    return out.slice(0, max);
  }

  listRunsCreatedSince(sinceDate: string, max: number): Promise<GhRun[]> {
    return this.paginate<GhRun>('/actions/runs', { created: `>=${sinceDate}` }, (r) => r.workflow_runs, max);
  }

  /** filter=all includes jobs from every attempt (reruns), not just the latest. */
  listJobs(runId: number): Promise<GhJob[]> {
    return this.paginate<GhJob>(`/actions/runs/${runId}/jobs`, { filter: 'all' }, (r) => r.jobs, 10_000);
  }

  listCaches(ref: string): Promise<GhCache[]> {
    return this.paginate<GhCache>('/actions/caches', { ref }, (r) => r.actions_caches, 1000);
  }

  listIssueComments(n: number): Promise<GhComment[]> {
    return this.paginate<GhComment>(`/issues/${n}/comments`, {}, (r) => r, 5000);
  }

  createIssueComment(n: number, body: string) {
    return requestJson<GhComment>(this.fetchFn, this.url(`/issues/${n}/comments`), { method: 'POST', headers: this.headers, body: { body } });
  }

  updateIssueComment(id: number, body: string) {
    return requestJson<GhComment>(this.fetchFn, this.url(`/issues/comments/${id}`), { method: 'PATCH', headers: this.headers, body: { body } });
  }

  createIssue(title: string, body: string, labels: string[]) {
    return requestJson<{ number: number; html_url: string }>(this.fetchFn, this.url('/issues'), {
      method: 'POST',
      headers: this.headers,
      body: { title, body, labels },
    });
  }

  /**
   * Organization billing usage report (repo-level, not per workflow/PR). Needs an org admin/billing token.
   * GET /organizations/{org}/settings/billing/usage?year&month&day
   */
  async billingUsage(org: string, params: { year?: number; month?: number; day?: number }): Promise<BillingUsageItem[]> {
    const res = await this.get<{ usageItems: BillingUsageItem[] }>(
      `${this.base}/organizations/${encodeURIComponent(org)}/settings/billing/usage${qs(params)}`,
    );
    return res.usageItems ?? [];
  }

  /**
   * Billing usage for whoever owns this repo: the organization report, or for a personal account
   * (404 on the org path) GET /users/{username}/settings/billing/usage.
   */
  async ownerBillingUsage(params: { year?: number; month?: number }): Promise<BillingUsageItem[]> {
    try {
      return await this.billingUsage(this.owner, params);
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 404)) throw e;
    }
    const res = await this.get<{ usageItems: BillingUsageItem[] }>(
      `${this.base}/users/${encodeURIComponent(this.owner)}/settings/billing/usage${qs(params)}`,
    );
    return res.usageItems ?? [];
  }
}

export { HttpError };
