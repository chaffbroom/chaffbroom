/**
 * `tollbook pr|mr` and `tollbook weekly` on GitLab CI and Bitbucket Pipelines: the same numbers,
 * comment, summary and budget gate as on GitHub (cost.ts, render.ts), read through a CiHost.
 */
import { BitbucketCi } from './bitbucket.js';
import type { CiHost } from './ci.js';
import type { CicostConfig } from './config.js';
import { ConfigError } from './config.js';
import { summarize, weekly, type CostSummary, type WeeklySummary } from './cost.js';
import { GitLabCi } from './gitlab.js';
import type { RepoRef } from './hosts.js';
import type { FetchLike } from './http.js';
import type { PriceTable, PricingContext } from './prices.js';
import { prComment, stickyMarker, weeklyMarkdown } from './render.js';
import { findSticky } from './sticky.js';

export function ciHost(ref: RepoRef, env: NodeJS.ProcessEnv, fetchFn: FetchLike, table: PriceTable): CiHost {
  if (ref.platform === 'gitlab') return new GitLabCi(ref.path, env, fetchFn, ref.api, table);
  if (ref.platform === 'bitbucket') return new BitbucketCi(ref.path, env, fetchFn, ref.api, table);
  throw new Error('GitHub goes through github.ts');
}

/**
 * The change this run is about: --pr / --mr, else the CI's own variable (GitLab
 * CI_MERGE_REQUEST_IID, or this project's entry in CI_OPEN_MERGE_REQUESTS on a branch pipeline;
 * Bitbucket BITBUCKET_PR_ID), else the open change from the pipeline's branch.
 */
export async function changeNumber(host: CiHost, given: number | undefined, env: NodeJS.ProcessEnv): Promise<number | undefined> {
  if (given !== undefined) return given;
  if (host.platform === 'gitlab') {
    if (env.CI_MERGE_REQUEST_IID && /^\d+$/.test(env.CI_MERGE_REQUEST_IID)) return Number(env.CI_MERGE_REQUEST_IID);
    for (const ref of (env.CI_OPEN_MERGE_REQUESTS ?? '').split(',')) {
      const m = /^(.+)!(\d+)$/.exec(ref.trim());
      if (m && m[1] === host.path) return Number(m[2]);
    }
    const branch = env.CI_COMMIT_BRANCH;
    return branch ? host.findOpenChange(branch) : undefined;
  }
  if (env.BITBUCKET_PR_ID && /^\d+$/.test(env.BITBUCKET_PR_ID)) return Number(env.BITBUCKET_PR_ID);
  return env.BITBUCKET_BRANCH ? host.findOpenChange(env.BITBUCKET_BRANCH) : undefined;
}

export interface HostPrResult {
  summary: CostSummary;
  overBudget: boolean;
  markdown: string;
}

export async function hostPrCost(host: CiHost, n: number, config: CicostConfig, table: PriceTable, budgetUsd: number | undefined, now: Date): Promise<HostPrResult> {
  const change = await host.getChange(n);
  const { inputs, warnings } = await host.changeRuns(change, config.maxRuns);
  // Public projects get no discount on GitLab.com's or Bitbucket's hosted runners.
  const pricing: PricingContext = { table, runnerMap: config.runnerMap, isPublic: false };
  const summary = summarize(inputs, pricing, config.ignoreWorkflows);
  summary.warnings.push(...warnings);
  const budget = budgetUsd ?? config.budgetUsd;
  const overBudget = budget !== undefined && summary.totalMicros > Math.round(budget * 1_000_000);
  const markdown = prComment(summary, { pr: n, table, budgetUsd: budget, checkedAt: now, platform: host.platform });
  return { summary, overBudget, markdown };
}

/** Create or update the one comment that starts with the marker AND was posted by `author`. */
export async function upsertHostComment(host: CiHost, n: number, body: string, author: string): Promise<{ id: number; created: boolean }> {
  const marker = stickyMarker(host.platform);
  if (!body.startsWith(marker)) throw new Error('sticky comment body must start with the marker');
  const comments = (await host.listComments(n)).map((c) => ({ id: c.id, body: c.body, user: { login: c.author } }));
  const mine = findSticky(comments, marker, author);
  if (mine) {
    await host.updateComment(n, mine.id, body);
    return { id: mine.id, created: false };
  }
  return { ...(await host.createComment(n, body)), created: true };
}

/** Who the comment is posted as: --comment-author, else what the host says the token is. */
export async function hostCommentAuthor(host: CiHost, override?: string): Promise<string> {
  if (override?.trim()) return override.trim();
  const me = await host.whoAmI();
  if (me) return me;
  const what = host.platform === 'gitlab' ? 'username' : 'account uuid ({...})';
  throw new ConfigError(`cannot tell who this token posts as (GET /user failed); pass --comment-author with its ${what}`);
}

export async function hostWeekly(host: CiHost, config: CicostConfig, table: PriceTable, opts: { days: number; now: Date; top: number }): Promise<{ w: WeeklySummary; markdown: string }> {
  const sinceDate = new Date(opts.now.getTime() - opts.days * 86_400_000).toISOString().slice(0, 10);
  const { inputs, prByRun, warnings } = await host.weeklyRuns(sinceDate, config.maxRuns);
  const pricing: PricingContext = { table, runnerMap: config.runnerMap, isPublic: false };
  const w = weekly(inputs, pricing, sinceDate, opts.now.toISOString().slice(0, 10), config.ignoreWorkflows, prByRun);
  w.totals.warnings.push(...warnings);
  return { w, markdown: weeklyMarkdown(w, table, opts.top, host.platform) };
}
