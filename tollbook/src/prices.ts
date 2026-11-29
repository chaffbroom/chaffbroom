import { readFileSync } from 'node:fs';
import bitbucketTable from './prices/bitbucket-pipelines.json' with { type: 'json' };
import defaultTable from './prices/github-actions.json' with { type: 'json' };
import gitlabTable from './prices/gitlab-compute.json' with { type: 'json' };
import type { Platform } from './hosts.js';

export interface SkuPrice {
  /** USD per minute: per job minute on GitHub; per compute (GitLab) or build (Bitbucket) minute. */
  rate: number;
  name: string;
  standard?: boolean;
  /** GitLab cost factor / Bitbucket size: compute or build minutes per minute of job time. */
  factor?: number;
}

export interface PriceTable {
  /** The CI the table prices; GitHub Actions when absent. */
  platform?: Platform;
  /** The minutes the platform counts against a quota: "compute minutes" (GitLab), "build minutes" (Bitbucket). */
  unit?: string;
  /** The price footnote of the comment and the summary, for GitLab and Bitbucket. */
  footnote?: string;
  priceSource?: string;
  source: string;
  retrieved: string;
  effective: string;
  currency: string;
  selfHosted: { rate: number; note: string };
  skus: Record<string, SkuPrice>;
  labels: Record<string, string>;
  labelsUnverified?: Record<string, string>;
}

export const DEFAULT_PRICES: PriceTable = defaultTable as unknown as PriceTable;
export const GITLAB_PRICES: PriceTable = gitlabTable as unknown as PriceTable;
export const BITBUCKET_PRICES: PriceTable = bitbucketTable as unknown as PriceTable;

/** The bundled table for a CI platform. */
export function pricesFor(platform: Platform = 'github'): PriceTable {
  return platform === 'gitlab' ? GITLAB_PRICES : platform === 'bitbucket' ? BITBUCKET_PRICES : DEFAULT_PRICES;
}

export function loadPriceTable(path?: string, platform: Platform = 'github'): PriceTable {
  if (!path) return pricesFor(platform);
  const t = JSON.parse(readFileSync(path, 'utf8')) as PriceTable;
  if (!t.skus || !t.labels) throw new Error(`${path}: price table needs "skus" and "labels"`);
  return t;
}

/** USD per minute -> integer micro-dollars per minute (avoids float drift when summing). */
export const toMicros = (usd: number) => Math.round(usd * 1_000_000);

/** A runner_map value: a SKU id, "self-hosted", or a custom USD/min rate. */
export type RunnerMapValue = string | number;

export interface PricingContext {
  table: PriceTable;
  runnerMap: Record<string, RunnerMapValue>;
  /** Public repo: standard hosted runners are free. */
  isPublic: boolean;
}

export interface RunnerPrice {
  kind: 'hosted' | 'self-hosted' | 'custom' | 'unknown';
  sku?: string;
  label?: string;
  microsPerMinute: number;
  /** Billed at $0 because the repo is public and the runner is a standard one. */
  free: boolean;
  /** Priced through `labelsUnverified` (a label not on GitHub's reference page when checked). */
  unverified?: boolean;
}

export interface JobRunnerInfo {
  labels?: string[] | null;
  runner_name?: string | null;
  runner_group_name?: string | null;
}

/** The label GitLab and Bitbucket adapters give a job on a runner of the user's own. */
export const OWN_RUNNER = 'own-runner';

export function priceRunner(job: JobRunnerInfo, ctx: PricingContext): RunnerPrice {
  const labels = job.labels ?? [];
  const selfHosted = (label?: string): RunnerPrice => ({
    kind: 'self-hosted',
    label,
    microsPerMinute: toMicros(ctx.table.selfHosted?.rate ?? 0),
    free: false,
  });
  const fromSku = (sku: string, label: string): RunnerPrice | undefined => {
    const p = ctx.table.skus[sku];
    if (!p) return undefined;
    const free = ctx.isPublic && Boolean(p.standard);
    return { kind: 'hosted', sku, label, microsPerMinute: free ? 0 : toMicros(p.rate), free };
  };

  if (labels.some((l) => l.toLowerCase() === 'self-hosted')) return selfHosted('self-hosted');
  for (const label of labels) {
    const mapped = ctx.runnerMap[label];
    if (mapped === undefined) continue;
    if (typeof mapped === 'number') return { kind: 'custom', label, microsPerMinute: toMicros(mapped), free: false };
    if (mapped === 'self-hosted') return selfHosted(label);
    const p = fromSku(mapped, label);
    if (p) return p;
  }
  for (const label of labels) {
    const verified = ctx.table.labels[label];
    const unverified = verified ? undefined : ctx.table.labelsUnverified?.[label];
    const sku = verified ?? unverified;
    if (sku) {
      const p = fromSku(sku, label);
      if (p) return unverified ? { ...p, unverified: true } : p;
    }
  }
  // GitLab and Bitbucket jobs on the user's own runners (the adapters add this label): $0, or
  // what runner_map gives one of their tags above.
  if (labels.includes(OWN_RUNNER)) return selfHosted(OWN_RUNNER);
  return { kind: 'unknown', label: labels.join(','), microsPerMinute: 0, free: false };
}
