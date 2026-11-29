export const PROVIDER_IDS = [
  'neon',
  'supabase',
  'vercel',
  'fly',
  'railway',
  'cloudflare_pages',
  'cloudflare_workers',
  'gitlab_environments',
] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** One preview environment (branch, deployment, app, machine, environment, version) at a provider. */
export interface PreviewResource {
  provider: ProviderId;
  /** The id the provider's delete call takes. */
  id: string;
  /** Human label shown in reports. */
  name: string;
  createdAt: Date | null;
  /** PR number when the provider records it directly (Supabase pr_number, Vercel meta.githubPrId). */
  prNumber?: number;
  /** Git branch when the provider records it (lets us look the PR up by head branch). */
  gitBranch?: string;
  /** Owner of the head repo when the provider names it (fork PRs: head is `owner:branch`). */
  headOwner?: string;
  /**
   * The repository the provider says the preview was built from (Vercel `githubOrg`/`githubRepo`),
   * when it names one. A preview of another repository is never judged by this repository's PRs.
   */
  repo?: { platform: 'github' | 'gitlab' | 'bitbucket'; path: string };
  url?: string;
  /** Provider says hands off: default/primary/protected branch, production, latest version. */
  protected?: boolean;
  /** Extra provider-specific context, kept for JSON output. */
  meta?: Record<string, unknown>;
}

export interface Provider {
  readonly id: ProviderId;
  /** False when the provider exposes no documented delete API; such items are reported, never deleted. */
  readonly supportsDelete: boolean;
  list(): Promise<PreviewResource[]>;
  delete(resource: PreviewResource): Promise<void>;
}

export type OrphanReason = 'pr-merged' | 'pr-closed' | 'pr-missing' | 'ttl-expired' | 'no-pr-mapping';

export interface PrInfo {
  number: number;
  state: 'open' | 'closed';
  merged: boolean;
  closedAt: Date | null;
  headRef?: string;
  title?: string;
}

export type Action = 'delete' | 'keep' | 'report-only';

export interface Verdict {
  resource: PreviewResource;
  /** True if any orphan reason applies. */
  orphan: boolean;
  reasons: OrphanReason[];
  action: Action;
  /** Why an orphan is not being deleted, or why a resource is kept. */
  note?: string;
  pr?: PrInfo;
  /** PR state could not be verified (no repo access with this token); PR-based rules were not applied. */
  unverified?: boolean;
  prNumber?: number;
  ageMs: number | null;
  ttlMs: number | null;
}

export interface ApplyResult {
  verdict: Verdict;
  deleted: boolean;
  error?: string;
}

/**
 * The pull (merge) request lookups Winnow needs, the same on every host (hosts.ts, github.ts,
 * gitlab.ts, bitbucket.ts). Fail closed: `repoAccess()` is true only when the repository itself
 * answered 200 with this token; `prAccess()` only when the PR (MR) list answered 200 with at
 * least one PR, which proves the token can read PRs; `getPull` returns null only on a 404 for
 * that number, and that 404 means "missing" only with `prAccess()`; every other failure throws.
 */
export interface PrSource {
  readonly platform: 'github' | 'gitlab' | 'bitbucket';
  readonly path: string;
  repoAccess(): Promise<boolean>;
  /** True only when listing the repository's PRs (MRs) answered 200 with at least one entry. */
  prAccess(): Promise<boolean>;
  /** The repository's default branch, from the same probe as `repoAccess()`; undefined when unknown. */
  defaultBranch(): Promise<string | undefined>;
  getPull(number: number): Promise<PrInfo | null>;
  /**
   * The PR of `branch`: an open one if any (looked up on its own, so no number of closed PRs can
   * hide it), else the closed one that closed last; null when none found (not proof).
   */
  findByBranch(branch: string, headOwner?: string): Promise<PrInfo | null>;
}
