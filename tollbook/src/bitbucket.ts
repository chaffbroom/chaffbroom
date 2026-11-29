import type { Change, CiHost, HostComment } from './ci.js';
import { numberAttempts } from './ci.js';
import type { RunInput } from './cost.js';
import type { GhJob, GhRun } from './github.js';
import { authHeaders } from './hosts.js';
import { qs, requestJson, type FetchLike } from './http.js';
import { OWN_RUNNER, type PriceTable } from './prices.js';

interface BbPage<T> {
  values?: T[];
  next?: string;
}

interface BbPipeline {
  uuid: string;
  build_number: number;
  run_number?: number;
  created_on?: string;
  completed_on?: string | null;
  state?: { name?: string; result?: { name?: string } | null } | null;
  target?: {
    type?: string;
    ref_type?: string;
    ref_name?: string;
    source?: string;
    destination?: string;
    selector?: { type?: string; pattern?: string } | null;
    pullrequest?: { id?: number } | null;
    commit?: { hash?: string } | null;
  } | null;
  trigger?: { name?: string } | null;
}

interface BbStep {
  uuid: string;
  name?: string | null;
  run_number?: number;
  started_on?: string | null;
  completed_on?: string | null;
  duration_in_seconds?: number | null;
  build_seconds_used?: number | null;
  state?: { name?: string; result?: { name?: string } | null } | null;
}

interface BbPull {
  id: number;
  created_on?: string;
  updated_on?: string;
  source?: { branch?: { name?: string }; repository?: { full_name?: string } | null };
}

const RESULT: Record<string, string> = { SUCCESSFUL: 'success', FAILED: 'failure', ERROR: 'failure', STOPPED: 'cancelled', EXPIRED: 'cancelled', NOT_RUN: 'skipped', SKIPPED: 'skipped' };

/** Which part of bitbucket-pipelines.yml ran: `pull-requests: <glob>`, `branches: <glob>`, `custom: <name>`, `default`. */
export function selectorName(p: BbPipeline): string {
  const s = p.target?.selector;
  if (!s?.type || s.type === 'default') return 'default';
  const kind = s.type === 'pull-requests' || s.type === 'pullrequests' ? 'pull-requests' : s.type;
  return s.pattern ? `${kind}: ${s.pattern}` : kind;
}

/** A numeric run id from a pipeline's build number and run (Bitbucket ids are uuids). */
export const runId = (p: BbPipeline) => p.build_number * 1000 + (p.run_number ?? 1);

const SIZES = [1, 2, 4, 8, 16, 24, 32];

/**
 * One Bitbucket step in the shape cost.ts reads. The minutes are Bitbucket's own
 * `build_seconds_used` / 60 (step time x size). A finished step that ran but used no build
 * seconds ran on a self-hosted runner: its step minutes are shown and priced like your own runners.
 * The size only names the row: the used/duration ratio, rounded to the nearest size.
 */
export function toStep(s: BbStep, id: number, pipelineRun: number, workflow: string, table: PriceTable): GhJob {
  const done = s.state?.name === 'COMPLETED';
  const result = s.state?.result?.name ?? '';
  const duration = s.duration_in_seconds ?? 0;
  const used = s.build_seconds_used ?? 0;
  let labels: string[];
  let minutes: number;
  if (used > 0 || duration === 0) {
    const ratio = duration >= 10 ? used / duration : 1;
    const size = SIZES.reduce((best, x) => (Math.abs(x - ratio) < Math.abs(best - ratio) ? x : best), 1);
    labels = [table.labels[`${size}x`] ? `${size}x` : '1x'];
    minutes = used / 60;
  } else {
    labels = [OWN_RUNNER];
    minutes = duration / 60;
  }
  return {
    id,
    run_id: pipelineRun,
    run_attempt: s.run_number ?? 1,
    name: s.name ?? 'step',
    workflow_name: workflow,
    status: done ? 'completed' : 'in_progress',
    conclusion: done ? (RESULT[result] ?? 'failure') : null,
    started_at: s.started_on ?? null,
    completed_at: s.completed_on ?? null,
    labels,
    minutes_override: done ? minutes : 0,
  };
}

/** Bitbucket Pipelines (Bitbucket Cloud) with a token that can read pipelines and pull requests. */
export class BitbucketCi implements CiHost {
  readonly platform = 'bitbucket' as const;
  private readonly headers: Record<string, string>;
  private readonly repo: string;
  private stepId = 1;
  /** The cost step itself (BITBUCKET_STEP_UUID): still running while it counts, so left out. */
  private readonly selfStep: string | undefined;

  constructor(
    readonly path: string,
    env: NodeJS.ProcessEnv,
    private readonly fetchFn: FetchLike,
    private readonly api: string,
    private readonly table: PriceTable,
  ) {
    this.headers = authHeaders('bitbucket', env);
    this.selfStep = env.BITBUCKET_STEP_UUID || undefined;
    const [ws, name] = path.split('/');
    this.repo = `${api}/repositories/${encodeURIComponent(ws ?? '')}/${encodeURIComponent(name ?? '')}`;
  }

  private get<T>(url: string) {
    return requestJson<T>(this.fetchFn, url, { headers: this.headers, redirect: 'error' });
  }

  private send<T>(method: string, url: string, body: unknown) {
    return requestJson<T>(this.fetchFn, url, { method, headers: this.headers, body, redirect: 'error' });
  }

  /** Follows `next` links, but only ones on this repository's API path (a page never sends the token elsewhere). */
  private async pages<T>(first: string, max: number, stop?: (page: T[]) => boolean): Promise<T[]> {
    const out: T[] = [];
    let url: string | undefined = first;
    for (let i = 0; url && out.length < max && i < 1000; i++) {
      const res: BbPage<T> = (await this.get<BbPage<T>>(url)) ?? {};
      const items = res.values ?? [];
      out.push(...items);
      if (stop?.(items)) break;
      url = res.next && res.next.startsWith(`${this.repo}/`) ? res.next : undefined;
    }
    return out.slice(0, max);
  }

  async getChange(id: number): Promise<Change> {
    const pr = await this.get<BbPull>(`${this.repo}/pullrequests/${id}`);
    return { number: pr.id, sourceBranch: pr.source?.branch?.name ?? '', createdAt: pr.created_on };
  }

  async findOpenChange(branch: string): Promise<number | undefined> {
    const q = `source.branch.name = ${JSON.stringify(branch)} AND source.repository.full_name = ${JSON.stringify(this.path)} AND state = "OPEN"`;
    const res = await this.get<BbPage<BbPull>>(`${this.repo}/pullrequests${qs({ q, sort: '-created_on', pagelen: 5 })}`);
    return (res?.values ?? []).find((p) => p.source?.branch?.name === branch && this.ours(p))?.id;
  }

  /** A PR from this repository, not from a fork with a branch of the same name. */
  private ours(p: BbPull): boolean {
    return p.source?.repository?.full_name?.toLowerCase() === this.path.toLowerCase();
  }

  private async steps(p: BbPipeline): Promise<GhJob[]> {
    const workflow = selectorName(p);
    const steps = (await this.pages<BbStep>(`${this.repo}/pipelines/${encodeURIComponent(p.uuid)}/steps/${qs({ pagelen: 100 })}`, 10_000)).filter((s) => s.uuid !== this.selfStep);
    const jobs = steps.map((s) => toStep(s, this.stepId++, runId(p), workflow, this.table));
    // A step rerun shows up again with a higher run_number; keep Bitbucket's numbers when there are
    // any, else number same-name steps by start time.
    if (!steps.some((s) => (s.run_number ?? 1) > 1)) numberAttempts(jobs, (a, b) => (a.started_at ?? '').localeCompare(b.started_at ?? '') || a.id - b.id);
    return jobs;
  }

  private toRun(p: BbPipeline, pr?: number): GhRun {
    const done = p.state?.name === 'COMPLETED';
    return {
      id: runId(p),
      name: selectorName(p),
      workflow_id: 0,
      run_attempt: p.run_number ?? 1,
      event: p.target?.type === 'pipeline_pullrequest_target' ? 'pull_request' : (p.trigger?.name ?? 'push').toLowerCase(),
      status: done ? 'completed' : 'in_progress',
      conclusion: done ? (RESULT[p.state?.result?.name ?? ''] ?? 'failure') : null,
      head_branch: p.target?.ref_name ?? p.target?.source ?? null,
      head_sha: p.target?.commit?.hash ?? '',
      created_at: p.created_on ?? '',
      updated_at: p.completed_on ?? p.created_on ?? '',
      pull_requests: pr !== undefined ? [{ number: pr }] : [],
    };
  }

  /**
   * The PR's pipelines: pull-request pipelines of this PR, and branch pipelines of its source
   * branch created after the PR was opened (Bitbucket does not link those to the PR).
   */
  async changeRuns(change: Change, max: number): Promise<{ inputs: RunInput[]; warnings: string[] }> {
    const list = await this.pages<BbPipeline>(`${this.repo}/pipelines/${qs({ 'target.branch': change.sourceBranch, sort: '-created_on', pagelen: 100 })}`, max);
    const mine = list.filter((p) => {
      if (p.target?.pullrequest?.id !== undefined) return p.target.pullrequest.id === change.number;
      return p.target?.ref_type === 'branch' && p.target.ref_name === change.sourceBranch && (!change.createdAt || !p.created_on || p.created_on >= change.createdAt);
    });
    const inputs: RunInput[] = [];
    for (const p of mine) inputs.push({ run: this.toRun(p, change.number), jobs: await this.steps(p) });
    return { inputs, warnings: [] };
  }

  async weeklyRuns(sinceDate: string, max: number): Promise<{ inputs: RunInput[]; prByRun: Map<number, number>; warnings: string[] }> {
    const since = `${sinceDate}T00:00:00`;
    const all = await this.pages<BbPipeline>(`${this.repo}/pipelines/${qs({ sort: '-created_on', pagelen: 100 })}`, max, (page) => page.some((p) => (p.created_on ?? '') < since));
    const pipelines = all.filter((p) => (p.created_on ?? '') >= since);
    const warnings: string[] = [];
    const prByRun = new Map<number, number>();
    let pulls: BbPull[] = [];
    if (pipelines.some((p) => p.target?.pullrequest?.id === undefined && p.target?.ref_type === 'branch')) {
      try {
        const q = `updated_on >= ${sinceDate}T00:00:00+00:00`;
        pulls = (await this.pages<BbPull>(`${this.repo}/pullrequests${qs({ q, pagelen: 50 })}&state=OPEN&state=MERGED&state=DECLINED&state=SUPERSEDED`, 1000)).filter((x) => this.ours(x));
      } catch (e) {
        warnings.push(`Branch pipelines not matched to pull requests (could not list pull requests: ${(e as Error).message.split('\n')[0]?.slice(0, 200)})`);
      }
    }
    const inputs: RunInput[] = [];
    for (const p of pipelines) {
      let pr = p.target?.pullrequest?.id;
      if (pr === undefined && p.target?.ref_type === 'branch' && p.target.selector?.type !== 'custom') {
        pr = pulls
          .filter((x) => x.source?.branch?.name === p.target?.ref_name && (!x.created_on || !p.created_on || x.created_on <= p.created_on))
          .sort((a, b) => (b.created_on ?? '').localeCompare(a.created_on ?? ''))[0]?.id;
      }
      if (pr !== undefined) prByRun.set(runId(p), pr);
      inputs.push({ run: this.toRun(p, pr), jobs: await this.steps(p) });
    }
    return { inputs, prByRun, warnings };
  }

  async whoAmI(): Promise<string | undefined> {
    try {
      return (await this.get<{ uuid?: string }>(`${this.api}/user`))?.uuid || undefined;
    } catch {
      return undefined;
    }
  }

  async listComments(id: number): Promise<HostComment[]> {
    const list = await this.pages<{ id: number; deleted?: boolean; content?: { raw?: string }; user?: { uuid?: string } }>(`${this.repo}/pullrequests/${id}/comments${qs({ pagelen: 100 })}`, 5000);
    return list.filter((c) => !c.deleted).map((c) => ({ id: c.id, body: c.content?.raw ?? '', author: c.user?.uuid ?? '' }));
  }

  async createComment(id: number, body: string): Promise<{ id: number }> {
    const c = await this.send<{ id: number }>('POST', `${this.repo}/pullrequests/${id}/comments`, { content: { raw: body } });
    return { id: c.id };
  }

  async updateComment(id: number, commentId: number, body: string): Promise<void> {
    await this.send('PUT', `${this.repo}/pullrequests/${id}/comments/${commentId}`, { content: { raw: body } });
  }

  /** Only when the repository's issue tracker is on; it is off by default on Bitbucket. */
  async createIssue(title: string, body: string): Promise<{ url: string } | { skipped: string }> {
    const repo = await this.get<{ has_issues?: boolean }>(this.repo);
    if (!repo?.has_issues) return { skipped: 'the issue tracker of this repository is off (Repository settings > Issue tracker), so no issue was opened' };
    const i = await this.send<{ links?: { html?: { href?: string } } }>('POST', `${this.repo}/issues`, { title, content: { raw: body }, kind: 'task' });
    return { url: i.links?.html?.href ?? '' };
  }
}
