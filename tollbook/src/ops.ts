import { BRAND } from './brand.js';
import type { CicostConfig } from './config.js';
import { cacheInfo, prsForUnlinkedRuns, summarize, weekly, type CostSummary, type NetEstimate, type RunInput, type WeeklySummary } from './cost.js';
import type { BillingUsageItem, GitHub, GhPull } from './github.js';
import { oneLine } from './markdown.js';
import type { PriceTable, PricingContext } from './prices.js';
import { findSticky } from './sticky.js';

export async function collectJobs(gh: GitHub, runs: RunInput['run'][]): Promise<RunInput[]> {
  const out: RunInput[] = [];
  for (const run of runs) out.push({ run, jobs: await gh.listJobs(run.id) });
  return out;
}

export interface PrCostResult {
  pr: GhPull;
  summary: CostSummary;
  overBudget: boolean;
}

export async function prCost(gh: GitHub, prNumber: number, config: CicostConfig, table: PriceTable, budgetUsd?: number): Promise<PrCostResult> {
  const pr = await gh.getPull(prNumber);
  const pricing: PricingContext = { table, runnerMap: config.runnerMap, isPublic: !pr.base.repo.private };
  const runs = await gh.listRunsForPull(pr, config.maxRuns);
  const inputs = await collectJobs(gh, runs);
  const summary = summarize(inputs, pricing, config.ignoreWorkflows);
  try {
    summary.cache = cacheInfo(`refs/pull/${prNumber}/merge`, await gh.listCaches(`refs/pull/${prNumber}/merge`));
  } catch (e) {
    summary.warnings.push(`Cache info unavailable: ${(e as Error).message.split('\n')[0]}`);
  }
  const budget = budgetUsd ?? config.budgetUsd;
  return { pr, summary, overBudget: budget !== undefined && summary.totalMicros > Math.round(budget * 1_000_000) };
}

/**
 * Create or update the one comment that starts with our marker AND was written by `author` (see
 * sticky.ts). A marker pasted into someone else's comment is ignored. Returns the comment id and
 * whether it was new.
 */
export async function upsertStickyComment(gh: GitHub, prNumber: number, body: string, author: string): Promise<{ id: number; created: boolean }> {
  if (!body.startsWith(BRAND.commentMarker)) throw new Error('sticky comment body must start with the marker');
  const comments = await gh.listIssueComments(prNumber);
  const existing = findSticky(comments, BRAND.commentMarker, author);
  if (existing) {
    await gh.updateIssueComment(existing.id, body);
    return { id: existing.id, created: false };
  }
  const c = await gh.createIssueComment(prNumber, body);
  return { id: c.id, created: true };
}

export async function weeklyReport(
  gh: GitHub,
  config: CicostConfig,
  table: PriceTable,
  opts: { days: number; now: Date; isPublic: boolean },
): Promise<WeeklySummary> {
  const sinceDate = new Date(opts.now.getTime() - opts.days * 86_400_000).toISOString().slice(0, 10);
  const runs = await gh.listRunsCreatedSince(sinceDate, config.maxRuns);
  const inputs = await collectJobs(gh, runs);
  const pricing: PricingContext = { table, runnerMap: config.runnerMap, isPublic: opts.isPublic };
  // GitHub empties a run's pull_requests once its PR is merged or the branch deleted: find
  // those PRs by head branch, as `pr` mode does. Only asked when such a run exists.
  let prByRun = new Map<number, number>();
  let warning: string | undefined;
  if (runs.some((r) => !r.pull_requests?.length && r.event.startsWith('pull_request') && r.event !== 'pull_request_target')) {
    try {
      prByRun = prsForUnlinkedRuns(runs, await gh.listPullsUpdatedSince(sinceDate, 1000));
    } catch (e) {
      warning = `PRs of merged or deleted branches not listed (could not read pull requests: ${oneLine((e as Error).message).slice(0, 200)})`;
    }
  }
  const w = weekly(inputs, pricing, sinceDate, opts.now.toISOString().slice(0, 10), config.ignoreWorkflows, prByRun);
  if (warning) w.totals.warnings.push(warning);
  return w;
}

export interface BillingRepoLine {
  repository: string;
  quantity: number;
  grossAmount: number;
  netAmount: number;
}

/** GitHub's own Actions spend per repository from the billing usage report, for reconciling estimates. */
export function billingByRepo(items: BillingUsageItem[]): BillingRepoLine[] {
  const m = new Map<string, BillingRepoLine>();
  for (const i of items) {
    if (i.product.toLowerCase() !== 'actions') continue;
    if (i.unitType && !/minute/i.test(i.unitType)) continue; // skip storage (GB-hours) lines
    const repo = i.repositoryName || '(no repository)';
    const l = m.get(repo) ?? { repository: repo, quantity: 0, grossAmount: 0, netAmount: 0 };
    l.quantity += i.quantity;
    l.grossAmount += i.grossAmount;
    l.netAmount += i.netAmount;
    m.set(repo, l);
  }
  return [...m.values()].sort((a, b) => b.grossAmount - a.grossAmount);
}

/**
 * `--net`: how much of this repo's list-price Actions spend GitHub actually billed this month
 * (net / gross of the billing usage report, Actions minutes only), applied to `grossMicros`.
 * Approximate: included minutes are used up first, so the factor is low early in a month and
 * rises once the plan's quota is gone. Needs a token that can read the owner's billing report.
 */
export async function netEstimate(gh: GitHub, grossMicros: number, now: Date): Promise<NetEstimate> {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const items = await gh.ownerBillingUsage({ year, month });
  const full = `${gh.owner}/${gh.repo}`.toLowerCase();
  const mine = billingByRepo(items).filter((l) => [full, gh.repo.toLowerCase()].includes(l.repository.toLowerCase()));
  const gross = mine.reduce((a, l) => a + l.grossAmount, 0);
  const net = mine.reduce((a, l) => a + l.netAmount, 0);
  const label = `${year}-${String(month).padStart(2, '0')}`;
  if (!(gross > 0)) throw new Error(`no billed Actions minutes for ${full} in ${label} in the billing usage report`);
  const factor = Math.min(1, Math.max(0, net / gross));
  return { factor, month: label, micros: Math.round(grossMicros * factor) };
}

/** Adds `summary.net`, or a warning when the billing report cannot be read. */
export async function addNet(gh: GitHub, summary: CostSummary, now: Date): Promise<void> {
  try {
    summary.net = await netEstimate(gh, summary.totalMicros, now);
  } catch (e) {
    summary.warnings.push(
      `Net cost unavailable (${oneLine((e as Error).message).slice(0, 200)}); showing list price only. --net reads the billing usage report, which needs an org owner / billing manager token (GITHUB_TOKEN cannot).`,
    );
  }
}
