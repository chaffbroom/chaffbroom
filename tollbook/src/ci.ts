/**
 * Tollbook on GitLab CI and Bitbucket Pipelines: the same cost engine (cost.ts) and the same
 * comment and summary (render.ts) as on GitHub; this interface is what changes per host. Each
 * adapter turns its pipelines and jobs (steps) into the RunInput shape cost.ts reads, with the
 * minutes the platform counts already worked out (`minutes_override`).
 */
import type { RunInput } from './cost.js';
import type { Platform } from './hosts.js';

/** A merge request (GitLab) or pull request (Bitbucket). */
export interface Change {
  number: number;
  sourceBranch: string;
  createdAt?: string;
}

export interface HostComment {
  id: number;
  body: string;
  /** GitLab username, Bitbucket account uuid (`{...}`). */
  author: string;
}

export interface CiHost {
  readonly platform: Platform;
  readonly path: string;
  getChange(n: number): Promise<Change>;
  /** The open change whose source branch is `branch` (newest first); undefined when there is none. */
  findOpenChange(branch: string): Promise<number | undefined>;
  /** Every pipeline of the change and its jobs (retried jobs and rerun steps included). */
  changeRuns(change: Change, max: number): Promise<{ inputs: RunInput[]; warnings: string[] }>;
  /** Pipelines created on or after `sinceDate` (YYYY-MM-DD), with the change each one belongs to when known. */
  weeklyRuns(sinceDate: string, max: number): Promise<{ inputs: RunInput[]; prByRun: Map<number, number>; warnings: string[] }>;
  /** Who the token posts as: GitLab username, Bitbucket account uuid; undefined when the host will not say. */
  whoAmI(): Promise<string | undefined>;
  listComments(n: number): Promise<HostComment[]>;
  createComment(n: number, body: string): Promise<{ id: number }>;
  updateComment(n: number, id: number, body: string): Promise<void>;
  /** Opens an issue, or says why it did not (a Bitbucket repository with its issue tracker off). */
  createIssue(title: string, body: string, label: string): Promise<{ url: string } | { skipped: string }>;
}

/** Jobs that share a name in one pipeline, oldest first, get attempts 1, 2, ...: the older ones were retried. */
export function numberAttempts<T extends { name: string; id: number; run_attempt: number }>(jobs: T[], order: (a: T, b: T) => number = (a, b) => a.id - b.id): T[] {
  const seen = new Map<string, number>();
  for (const j of [...jobs].sort(order)) {
    const n = (seen.get(j.name) ?? 0) + 1;
    seen.set(j.name, n);
    j.run_attempt = n;
  }
  return jobs;
}
