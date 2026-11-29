import type { Change, CiHost, HostComment } from './ci.js';
import { numberAttempts } from './ci.js';
import type { RunInput } from './cost.js';
import type { GhJob, GhRun } from './github.js';
import { authHeaders, HOST_API } from './hosts.js';
import { qs, requestJson, type FetchLike } from './http.js';
import { OWN_RUNNER, type PriceTable } from './prices.js';

interface GlPipeline {
  id: number;
  sha?: string;
  ref?: string;
  status?: string;
  source?: string;
  name?: string | null;
  created_at?: string;
  updated_at?: string;
  web_url?: string;
}

interface GlJob {
  id: number;
  name: string;
  stage?: string;
  status: string;
  allow_failure?: boolean;
  created_at?: string;
  started_at?: string | null;
  finished_at?: string | null;
  duration?: number | null;
  tag_list?: string[];
  runner?: { id?: number; description?: string | null; is_shared?: boolean; runner_type?: string } | null;
}

interface GlBridge {
  downstream_pipeline?: { id: number; project_id?: number } | null;
}

interface GlMr {
  iid: number;
  source_branch: string;
  /** A fork's MR from a branch of the same name has another source project: never this project's change. */
  source_project_id?: number;
  created_at?: string;
  updated_at?: string;
}

/** A pipeline's name in the tables: its `workflow:name`, else what started it. */
export function pipelineName(p: GlPipeline): string {
  if (p.name) return p.name;
  const by: Record<string, string> = {
    push: 'branch pipeline',
    merge_request_event: 'MR pipeline',
    schedule: 'scheduled pipeline',
    web: 'pipeline run from the UI',
    api: 'pipeline run from the API',
    trigger: 'triggered pipeline',
    parent_pipeline: 'child pipeline',
    pipeline: 'multi-project pipeline',
    external_pull_request_event: 'external PR pipeline',
  };
  return by[p.source ?? ''] ?? `${p.source ?? 'other'} pipeline`;
}

const MR_REF = /^refs\/merge-requests\/(\d+)\/(?:head|merge|train)$/;

const FINISHED: Record<string, string> = { success: 'success', failed: 'failure', canceled: 'cancelled', skipped: 'skipped', manual: 'skipped' };

/**
 * One GitLab job in the shape cost.ts reads. On a GitLab.com instance runner the minutes are
 * compute minutes (duration / 60 x the machine's cost factor); the machine is the job's
 * `saas-*` tag, else the runner's description, else Linux small (GitLab.com's default). Any other
 * runner (project, group, or every runner of a self-managed server) is the user's own: job minutes.
 */
export function toJob(j: GlJob, pipelineId: number, workflow: string, table: PriceTable, gitlabCom: boolean): GhJob {
  const finished = FINISHED[j.status];
  const instance = gitlabCom && Boolean(j.runner && (j.runner.runner_type === 'instance_type' || j.runner.is_shared));
  const tags = j.tag_list ?? [];
  let labels: string[];
  let minutes = (j.duration ?? 0) > 0 ? (j.duration as number) / 60 : 0;
  if (instance) {
    const fromTag = tags.find((t) => table.labels[t]);
    const fromRunner = /(saas-[a-z0-9-]+?)\.runners-manager/.exec(j.runner?.description ?? '')?.[1];
    const machine = fromTag ?? (fromRunner && table.labels[fromRunner] ? fromRunner : 'saas-linux-small-amd64');
    const factor = table.skus[table.labels[machine] ?? '']?.factor ?? 1;
    labels = [machine, ...tags.filter((t) => t !== machine)];
    minutes *= factor;
  } else {
    labels = [...tags, OWN_RUNNER];
  }
  return {
    id: j.id,
    run_id: pipelineId,
    run_attempt: 1,
    name: j.name,
    workflow_name: workflow,
    status: finished ? 'completed' : 'in_progress',
    conclusion: finished ?? null,
    created_at: j.created_at,
    started_at: j.started_at ?? null,
    completed_at: j.finished_at ?? null,
    labels,
    runner_name: j.runner?.description ?? null,
    minutes_override: finished ? minutes : 0,
  };
}

/** GitLab CI (gitlab.com or a self-managed server) with a token that can read the project's pipelines. */
export class GitLabCi implements CiHost {
  readonly platform = 'gitlab' as const;
  private readonly headers: Record<string, string>;
  private readonly project: string;
  private readonly gitlabCom: boolean;
  /** The cost job itself (CI_JOB_ID): still running while it counts, so left out rather than reported as running. */
  private readonly selfJob: number | undefined;

  constructor(
    readonly path: string,
    env: NodeJS.ProcessEnv,
    private readonly fetchFn: FetchLike,
    private readonly api: string,
    private readonly table: PriceTable,
  ) {
    this.headers = authHeaders('gitlab', env);
    this.selfJob = env.GITLAB_CI === 'true' && env.CI_JOB_ID ? Number(env.CI_JOB_ID) : undefined;
    this.project = `${api}/projects/${encodeURIComponent(path)}`;
    this.gitlabCom = api === HOST_API.gitlab;
  }

  private get<T>(url: string) {
    return requestJson<T>(this.fetchFn, url, { headers: this.headers, redirect: 'error' });
  }

  private send<T>(method: string, url: string, body: unknown) {
    return requestJson<T>(this.fetchFn, url, { method, headers: this.headers, body, redirect: 'error' });
  }

  private async pages<T>(path: string, params: Record<string, string | number | undefined>, max: number, stop?: (page: T[]) => boolean): Promise<T[]> {
    const out: T[] = [];
    for (let page = 1; out.length < max; page++) {
      const items = (await this.get<T[]>(`${this.project}${path}${qs({ ...params, per_page: 100, page })}`)) ?? [];
      out.push(...items);
      if (items.length < 100 || stop?.(items)) break;
    }
    return out.slice(0, max);
  }

  async getChange(iid: number): Promise<Change> {
    const mr = await this.get<GlMr>(`${this.project}/merge_requests/${iid}`);
    return { number: mr.iid, sourceBranch: mr.source_branch, createdAt: mr.created_at };
  }

  async findOpenChange(branch: string): Promise<number | undefined> {
    const [id, list] = await Promise.all([this.projectId(), this.get<GlMr[]>(`${this.project}/merge_requests${qs({ source_branch: branch, state: 'opened', order_by: 'created_at', sort: 'desc', per_page: 20 })}`)]);
    return (list ?? []).find((m) => m.source_branch === branch && id !== undefined && m.source_project_id === id)?.iid;
  }

  /** The pipeline's jobs, retried ones included, and the jobs of its child pipelines (same project, 3 levels). */
  private async pipelineJobs(p: GlPipeline, depth = 0): Promise<GhJob[]> {
    const name = pipelineName(p);
    const jobs = (await this.pages<GlJob>(`/pipelines/${p.id}/jobs`, { include_retried: 'true' }, 10_000)).filter((j) => j.id !== this.selfJob).map((j) => toJob(j, p.id, name, this.table, this.gitlabCom));
    numberAttempts(jobs);
    if (depth >= 3) return jobs;
    const bridges = await this.pages<GlBridge>(`/pipelines/${p.id}/bridges`, {}, 1000);
    for (const b of bridges) {
      const child = b.downstream_pipeline;
      if (!child || (child.project_id !== undefined && String(child.project_id) !== String(await this.projectId()))) continue;
      const cp = await this.get<GlPipeline>(`${this.project}/pipelines/${child.id}`);
      for (const j of await this.pipelineJobs({ ...cp, name: cp.name ?? `${name} (child)` }, depth + 1)) jobs.push({ ...j, run_id: p.id });
    }
    return jobs;
  }

  private pid: Promise<number | undefined> | undefined;
  private projectId(): Promise<number | undefined> {
    this.pid ??= this.get<{ id: number }>(this.project).then((x) => x?.id, () => undefined);
    return this.pid;
  }

  private toRun(p: GlPipeline, mr?: number): GhRun {
    const status = p.status ?? '';
    const done = ['success', 'failed', 'canceled', 'skipped'].includes(status);
    return {
      id: p.id,
      name: pipelineName(p),
      workflow_id: 0,
      run_attempt: 1,
      event: p.source ?? 'unknown',
      status: done ? 'completed' : 'in_progress',
      conclusion: done ? (FINISHED[status] ?? null) : null,
      head_branch: p.ref ?? null,
      head_sha: p.sha ?? '',
      created_at: p.created_at ?? '',
      updated_at: p.updated_at ?? '',
      html_url: p.web_url,
      pull_requests: mr !== undefined ? [{ number: mr }] : [],
    };
  }

  async changeRuns(change: Change, max: number): Promise<{ inputs: RunInput[]; warnings: string[] }> {
    // Every pipeline GitLab lists for the MR: merge request pipelines and the branch pipelines of its commits.
    const pipelines = await this.pages<GlPipeline>(`/merge_requests/${change.number}/pipelines`, {}, max);
    const inputs: RunInput[] = [];
    for (const p of pipelines) inputs.push({ run: this.toRun(p, change.number), jobs: await this.pipelineJobs(p) });
    return { inputs, warnings: [] };
  }

  async weeklyRuns(sinceDate: string, max: number): Promise<{ inputs: RunInput[]; prByRun: Map<number, number>; warnings: string[] }> {
    const since = `${sinceDate}T00:00:00Z`;
    const all = await this.pages<GlPipeline>('/pipelines', { updated_after: since, order_by: 'id', sort: 'desc' }, max);
    // Child pipelines are costed with their parent.
    const pipelines = all.filter((p) => (p.created_at ?? since) >= since && p.source !== 'parent_pipeline');
    const prByRun = new Map<number, number>();
    const warnings: string[] = [];
    const branchRuns = pipelines.filter((p) => !MR_REF.test(p.ref ?? ''));
    let mrs: GlMr[] = [];
    if (branchRuns.length) {
      try {
        const id = await this.projectId();
        mrs = (await this.pages<GlMr>('/merge_requests', { state: 'all', updated_after: since, order_by: 'updated_at', sort: 'desc' }, 1000)).filter((m) => id !== undefined && m.source_project_id === id);
      } catch (e) {
        warnings.push(`Branch pipelines not matched to merge requests (could not list merge requests: ${(e as Error).message.split('\n')[0]?.slice(0, 200)})`);
      }
    }
    const inputs: RunInput[] = [];
    for (const p of pipelines) {
      const fromRef = MR_REF.exec(p.ref ?? '')?.[1];
      let mr = fromRef ? Number(fromRef) : undefined;
      if (mr === undefined && p.source !== 'schedule') {
        // A branch pipeline belongs to the newest MR from that branch opened before it started.
        const match = mrs
          .filter((m) => m.source_branch === p.ref && (!m.created_at || !p.created_at || m.created_at <= p.created_at))
          .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0];
        mr = match?.iid;
      }
      if (mr !== undefined) prByRun.set(p.id, mr);
      inputs.push({ run: this.toRun(p, mr), jobs: await this.pipelineJobs(p) });
    }
    return { inputs, prByRun, warnings };
  }

  async whoAmI(): Promise<string | undefined> {
    try {
      return (await this.get<{ username?: string }>(`${this.api}/user`))?.username || undefined;
    } catch {
      return undefined;
    }
  }

  async listComments(iid: number): Promise<HostComment[]> {
    const notes = await this.pages<{ id: number; body: string; system?: boolean; author?: { username?: string } }>(`/merge_requests/${iid}/notes`, { sort: 'asc', order_by: 'created_at' }, 5000);
    return notes.filter((n) => !n.system).map((n) => ({ id: n.id, body: n.body ?? '', author: n.author?.username ?? '' }));
  }

  async createComment(iid: number, body: string): Promise<{ id: number }> {
    const n = await this.send<{ id: number }>('POST', `${this.project}/merge_requests/${iid}/notes`, { body });
    return { id: n.id };
  }

  async updateComment(iid: number, id: number, body: string): Promise<void> {
    await this.send('PUT', `${this.project}/merge_requests/${iid}/notes/${id}`, { body });
  }

  async createIssue(title: string, body: string, label: string): Promise<{ url: string }> {
    const i = await this.send<{ web_url: string }>('POST', `${this.project}/issues`, { title, description: body, labels: label });
    return { url: i.web_url };
  }
}
