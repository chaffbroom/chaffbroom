import { isIgnored } from './config.js';
import type { GhCache, GhJob, GhPull, GhRun } from './github.js';
import { priceRunner, type PricingContext, type RunnerPrice } from './prices.js';

/**
 * What a job's minutes were spent on. Exactly one bucket per job, so totals add up:
 * - useful:      final execution of the job, succeeded/neutral
 * - failed:      final execution, failed or timed out (real signal, not counted as waste)
 * - rerun:       an execution later redone in a newer attempt of the same run (waste)
 * - cancelled:   final execution was cancelled, e.g. concurrency cancel-in-progress (waste)
 * - skipped:     never ran / skipped (0 minutes)
 * - in-progress: still running; not costed yet
 */
export type Bucket = 'useful' | 'failed' | 'rerun' | 'cancelled' | 'skipped' | 'in-progress';

export interface JobCost {
  jobId: number;
  runId: number;
  runAttempt: number;
  workflow: string;
  name: string;
  conclusion: string | null;
  bucket: Bucket;
  minutes: number;
  micros: number;
  runner: RunnerPrice;
}

export interface RunInput {
  run: GhRun;
  jobs: GhJob[];
}

export const workflowName = (run: GhRun) => run.name ?? run.path ?? `workflow ${run.workflow_id}`;

/** GitHub bills each job rounded up to the whole minute. */
export function billableMinutes(job: Pick<GhJob, 'started_at' | 'completed_at'>): number {
  if (!job.started_at || !job.completed_at) return 0;
  const ms = Date.parse(job.completed_at) - Date.parse(job.started_at);
  return ms > 0 ? Math.ceil(ms / 60_000) : 0;
}

export function costJobs(input: RunInput, pricing: PricingContext): JobCost[] {
  const { run } = input;
  const wf = workflowName(run);
  // De-duplicate by id, then by identical (name, started_at, completed_at): "re-run failed jobs"
  // can carry earlier results into the new attempt, and those must not be billed twice.
  // UNVERIFIED against a real payload: whether GitHub lists carried-over jobs again under the new
  // attempt (same or new id, same timestamps) is not documented. Both shapes are handled; if a real
  // payload shows a third, fix it here (README "Known limits").
  const seen = new Set<number>();
  const seenTiming = new Set<string>();
  const jobs: GhJob[] = [];
  for (const j of [...input.jobs].sort((a, b) => a.run_attempt - b.run_attempt || a.id - b.id)) {
    if (seen.has(j.id)) continue;
    seen.add(j.id);
    const timing = j.started_at && j.completed_at ? `${j.name}|${j.started_at}|${j.completed_at}` : undefined;
    if (timing && seenTiming.has(timing)) continue;
    if (timing) seenTiming.add(timing);
    jobs.push(j);
  }
  const latestAttemptByName = new Map<string, number>();
  for (const j of jobs) latestAttemptByName.set(j.name, Math.max(latestAttemptByName.get(j.name) ?? 0, j.run_attempt));

  return jobs.map((j) => {
    const runner = priceRunner(j, pricing);
    const completed = j.status === 'completed';
    const minutes = completed ? (j.minutes_override ?? billableMinutes(j)) : 0;
    let bucket: Bucket;
    if (!completed) bucket = 'in-progress';
    else if (j.run_attempt < (latestAttemptByName.get(j.name) ?? j.run_attempt) && minutes > 0) bucket = 'rerun';
    else if (j.conclusion === 'skipped' || minutes === 0) bucket = j.conclusion === 'cancelled' ? 'cancelled' : 'skipped';
    else if (j.conclusion === 'cancelled') bucket = 'cancelled';
    else if (j.conclusion === 'failure' || j.conclusion === 'timed_out') bucket = 'failed';
    else bucket = 'useful';
    return {
      jobId: j.id,
      runId: j.run_id,
      runAttempt: j.run_attempt,
      workflow: j.workflow_name ?? wf,
      name: j.name,
      conclusion: j.conclusion,
      bucket,
      minutes,
      micros: Math.round(minutes * runner.microsPerMinute),
      runner,
    };
  });
}

export interface JobLine {
  workflow: string;
  job: string;
  executions: number;
  minutes: number;
  micros: number;
  wasteMicros: number;
  runner: string;
}

export interface CacheInfo {
  ref: string;
  entries: number;
  bytes: number;
  lastAccessedAt: string | null;
  /** GitHub's REST API exposes cache entries, not hit/miss outcomes. */
  hitRateAvailable: false;
}

export interface CostSummary {
  totalMicros: number;
  minutes: number;
  byBucket: Record<Bucket, { minutes: number; micros: number; jobs: number }>;
  runs: number;
  /** Runs with more than one attempt. */
  rerunRuns: number;
  cancelledRuns: number;
  jobs: JobLine[];
  bySku: { sku: string; minutes: number; micros: number }[];
  warnings: string[];
  cache?: CacheInfo;
  /** Minutes on the platform's hosted runners (GitLab compute minutes, Bitbucket build minutes, GitHub job minutes). */
  hostedMinutes: number;
  /** Minutes on runners of your own (self-hosted, or priced by runner_map). */
  ownMinutes: number;
  /** Only with --net: an estimate of what GitHub actually bills after included minutes/discounts. */
  net?: NetEstimate;
}

export interface NetEstimate {
  /** netAmount / grossAmount of this repo's Actions minutes in `month`, from the billing usage report. */
  factor: number;
  /** YYYY-MM the factor was taken from. */
  month: string;
  micros: number;
}

const emptyBuckets = (): CostSummary['byBucket'] => ({
  useful: { minutes: 0, micros: 0, jobs: 0 },
  failed: { minutes: 0, micros: 0, jobs: 0 },
  rerun: { minutes: 0, micros: 0, jobs: 0 },
  cancelled: { minutes: 0, micros: 0, jobs: 0 },
  skipped: { minutes: 0, micros: 0, jobs: 0 },
  'in-progress': { minutes: 0, micros: 0, jobs: 0 },
});

const runnerLabel = (r: RunnerPrice) =>
  r.kind === 'hosted' ? `${r.sku}${r.free ? ' (free: public repo)' : ''}` : r.kind === 'unknown' ? `unpriced (${r.label || 'no labels'})` : r.kind;

export function summarize(inputs: RunInput[], pricing: PricingContext, ignoreWorkflows: string[] = []): CostSummary {
  const s: CostSummary = {
    totalMicros: 0,
    minutes: 0,
    byBucket: emptyBuckets(),
    runs: 0,
    rerunRuns: 0,
    cancelledRuns: 0,
    jobs: [],
    bySku: [],
    warnings: [],
    hostedMinutes: 0,
    ownMinutes: 0,
  };
  const lines = new Map<string, JobLine>();
  const skus = new Map<string, { sku: string; minutes: number; micros: number }>();
  const unknownLabels = new Set<string>();
  const unverifiedLabels = new Set<string>();

  for (const input of inputs) {
    if (isIgnored(input.run, ignoreWorkflows)) continue;
    s.runs++;
    if (input.run.run_attempt > 1) s.rerunRuns++;
    if (input.run.conclusion === 'cancelled') s.cancelledRuns++;
    for (const j of costJobs(input, pricing)) {
      const b = s.byBucket[j.bucket];
      b.minutes += j.minutes;
      b.micros += j.micros;
      b.jobs++;
      s.minutes += j.minutes;
      s.totalMicros += j.micros;
      if (j.runner.kind === 'hosted') s.hostedMinutes += j.minutes;
      else s.ownMinutes += j.minutes;
      if (j.runner.kind === 'unknown' && j.minutes > 0) unknownLabels.add(j.runner.label || '(none)');
      if (j.runner.unverified && j.minutes > 0) unverifiedLabels.add(`${j.runner.label} -> ${j.runner.sku}`);

      const k = `${j.workflow}\u0000${j.name}`;
      const line = lines.get(k) ?? { workflow: j.workflow, job: j.name, executions: 0, minutes: 0, micros: 0, wasteMicros: 0, runner: runnerLabel(j.runner) };
      if (j.bucket !== 'skipped' && j.bucket !== 'in-progress') line.executions++;
      line.minutes += j.minutes;
      line.micros += j.micros;
      if (j.bucket === 'rerun' || j.bucket === 'cancelled') line.wasteMicros += j.micros;
      lines.set(k, line);

      const skuKey = j.runner.sku ?? j.runner.kind;
      const sk = skus.get(skuKey) ?? { sku: skuKey, minutes: 0, micros: 0 };
      sk.minutes += j.minutes;
      sk.micros += j.micros;
      skus.set(skuKey, sk);
    }
  }
  s.jobs = [...lines.values()].sort((a, b) => b.micros - a.micros || b.minutes - a.minutes);
  s.bySku = [...skus.values()].filter((x) => x.minutes > 0).sort((a, b) => b.micros - a.micros);
  if (unknownLabels.size) {
    s.warnings.push(`Unpriced runner labels (counted $0; map them in runner_map): ${[...unknownLabels].sort().join('; ')}`);
  }
  if (unverifiedLabels.size) {
    s.warnings.push(
      `Priced from an unverified label mapping (not on GitHub's runner reference page when the table was checked; confirm it in runner_map): ${[...unverifiedLabels].sort().join('; ')}`,
    );
  }
  if (s.byBucket['in-progress'].jobs) {
    s.warnings.push(`${s.byBucket['in-progress'].jobs} job(s) still running are not included yet.`);
  }
  return s;
}

export function cacheInfo(ref: string, caches: GhCache[]): CacheInfo {
  const last = caches.map((c) => c.last_accessed_at).filter(Boolean).sort().at(-1) ?? null;
  return { ref, entries: caches.length, bytes: caches.reduce((a, c) => a + (c.size_in_bytes ?? 0), 0), lastAccessedAt: last, hitRateAvailable: false };
}

export interface WorkflowLine {
  workflow: string;
  runs: number;
  minutes: number;
  micros: number;
  rerunMicros: number;
  cancelledMicros: number;
}

export interface PrLine {
  number: number;
  micros: number;
  runs: number;
}

export interface WeeklySummary {
  since: string;
  until: string;
  totals: CostSummary;
  workflows: WorkflowLine[];
  prs: PrLine[];
}

/**
 * The PR of each pull_request run whose `pull_requests` GitHub has emptied (it does so once the
 * PR is merged or its branch deleted, and for fork PRs). The same rule as `pr` mode
 * (GitHub.listRunsForPull): same head branch, and same head repository when both are known.
 * When a branch had more than one PR, the run goes to the newest PR opened before it started.
 */
export function prsForUnlinkedRuns(runs: GhRun[], pulls: GhPull[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const run of runs) {
    if (run.pull_requests?.length || !run.event.startsWith('pull_request') || run.event === 'pull_request_target' || !run.head_branch) continue;
    const repo = run.head_repository?.full_name;
    const match = pulls
      .filter((p) => p.head.ref === run.head_branch && (!repo || !p.head.repo || p.head.repo.full_name === repo))
      .filter((p) => !p.created_at || p.created_at <= run.created_at)
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0];
    if (match) out.set(run.id, match.number);
  }
  return out;
}

export function weekly(
  inputs: RunInput[],
  pricing: PricingContext,
  since: string,
  until: string,
  ignoreWorkflows: string[] = [],
  /** Run id to PR number for runs GitHub no longer links to their PR (prsForUnlinkedRuns). */
  prByRun: ReadonlyMap<number, number> = new Map(),
): WeeklySummary {
  const kept = inputs.filter((i) => !isIgnored(i.run, ignoreWorkflows));
  const totals = summarize(kept, pricing);
  const wfs = new Map<string, WorkflowLine>();
  const prs = new Map<number, PrLine>();
  for (const input of kept) {
    const name = workflowName(input.run);
    const w = wfs.get(name) ?? { workflow: name, runs: 0, minutes: 0, micros: 0, rerunMicros: 0, cancelledMicros: 0 };
    w.runs++;
    let runMicros = 0;
    for (const j of costJobs(input, pricing)) {
      w.minutes += j.minutes;
      w.micros += j.micros;
      runMicros += j.micros;
      if (j.bucket === 'rerun') w.rerunMicros += j.micros;
      if (j.bucket === 'cancelled') w.cancelledMicros += j.micros;
    }
    wfs.set(name, w);
    const linked = input.run.pull_requests?.length ? input.run.pull_requests : prByRun.has(input.run.id) ? [{ number: prByRun.get(input.run.id)! }] : [];
    for (const pr of linked) {
      const p = prs.get(pr.number) ?? { number: pr.number, micros: 0, runs: 0 };
      p.micros += runMicros;
      p.runs++;
      prs.set(pr.number, p);
    }
  }
  return {
    since,
    until,
    totals,
    workflows: [...wfs.values()].sort((a, b) => b.micros - a.micros || b.minutes - a.minutes),
    prs: [...prs.values()].sort((a, b) => b.micros - a.micros),
  };
}
