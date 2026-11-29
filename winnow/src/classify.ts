import type { ProviderSettings } from './config.js';
import { TERMS } from './hosts.js';
import type { OrphanReason, PreviewResource, PrInfo, PrSource, Provider, Verdict } from './types.js';

export interface ClassifyContext {
  settings: ProviderSettings;
  provider: Provider;
  /** The pull (merge) request lookups of the repository's host; null without a repository. */
  github: PrSource | null;
  protect: string[];
  now: Date;
}

function matchNumber(re: RegExp, ...texts: (string | undefined)[]): number | undefined {
  for (const t of texts) {
    if (!t) continue;
    const m = re.exec(t);
    if (m?.[1] && /^\d+$/.test(m[1])) return Number(m[1]);
  }
  return undefined;
}

function isProtectedName(name: string, branch: string | undefined, protect: string[]): boolean {
  return protect.some((p) => p === name || (branch !== undefined && p === branch));
}

type Found =
  | { kind: 'found'; pr: PrInfo }
  /** An explicit PR number was looked up and GitHub answered 404. The only evidence of a missing PR. */
  | { kind: 'number-404'; prNumber: number }
  /** The branch has no PR we could find. Not proof that none exists (forks, search limits). */
  | { kind: 'branch-miss' }
  | { kind: 'failed'; error: string };

/**
 * Finds the PR a resource belongs to. Order:
 *  1. a PR number the provider records (Supabase pr_number, Vercel meta.githubPrId, Fly metadata);
 *  2. the git branch (provider-recorded, or pulled from the name with `branch_pattern`), looked up
 *     on GitHub by head branch (`owner:branch`, and also `<headOwner>:branch` when the provider
 *     names a fork owner). The branch is authoritative: a branch called `revert-pr-102` that
 *     has its own open PR maps to that PR, not to #102;
 *  3. `pr_pattern` on the name / branch / label. When the resource has a branch, a PR found this
 *     way only counts if its head branch IS that branch (fork PRs), so text in a name can never
 *     point a preview at somebody else's PR.
 * Names only ever choose a PR; the resource deleted is always the one the provider listed, by the
 * id the provider returned (see types.ts `PreviewResource.id`).
 *
 * Fail closed: only a 404 on an explicit PR number is "missing". A branch with no PR found is a
 * `branch-miss`, any other error is `failed`.
 */
async function findPr(
  resource: PreviewResource,
  settings: ProviderSettings,
  github: PrSource,
  branch: string | undefined,
  label: string | undefined,
): Promise<Found> {
  const byNumber = async (n: number): Promise<Found> => {
    const pr = await github.getPull(n);
    return pr ? { kind: 'found', pr } : { kind: 'number-404', prNumber: n };
  };
  try {
    if (resource.prNumber !== undefined) return await byNumber(resource.prNumber);
    const fromName = matchNumber(settings.prPattern, resource.name, branch, label);
    if (branch) {
      const byBranch =
        (await github.findByBranch(branch)) ??
        (resource.headOwner ? await github.findByBranch(branch, resource.headOwner) : null);
      if (byBranch) return { kind: 'found', pr: byBranch };
      if (fromName !== undefined) {
        const pr = await github.getPull(fromName);
        if (pr && pr.headRef === branch) return { kind: 'found', pr };
      }
      return { kind: 'branch-miss' };
    }
    if (fromName !== undefined) return await byNumber(fromName);
    return { kind: 'branch-miss' };
  } catch (e) {
    return { kind: 'failed', error: (e as Error).message };
  }
}

/**
 * Decides what to do with one preview resource.
 *
 * Orphan reasons: pr-merged / pr-closed (after `grace_after_close`), pr-missing (an explicit PR
 * number returned 404 AND repo access was verified), ttl-expired (older than TTL), no-pr-mapping
 * (also: a branch with no PR found). Without verified repo access no PR-based reason is ever
 * produced and the preview is kept (`unverified`). A failed PR lookup keeps the preview.
 * `no-pr-mapping` alone is reported but only deleted when `reap_unmapped: true`.
 * `ttl-expired` alone never deletes a preview whose PR is open, or whose PR state is unknown
 * (mapped, but no GitHub access), unless `reap_open: true`.
 */
export async function classify(resource: PreviewResource, ctx: ClassifyContext): Promise<Verdict> {
  const { settings, now } = ctx;
  const ageMs = resource.createdAt ? now.getTime() - resource.createdAt.getTime() : null;
  const base: Verdict = { resource, orphan: false, reasons: [], action: 'keep', ageMs, ttlMs: settings.ttlMs };

  if (resource.protected || isProtectedName(resource.name, resource.gitBranch, ctx.protect)) {
    return { ...base, note: 'protected' };
  }

  const label = typeof resource.meta?.label === 'string' ? resource.meta.label : undefined;
  let branch = resource.gitBranch;
  if (!branch && settings.branchPattern) {
    const m = settings.branchPattern.exec(resource.name);
    if (m?.[1]) branch = m[1];
  }

  const reasons: OrphanReason[] = [];
  let pr: PrInfo | undefined;
  let prNumber: number | undefined;
  /** Mapped to a PR whose state we know is closed/merged/missing. */
  let prSettled = false;
  const hasMapping = resource.prNumber !== undefined || branch !== undefined || matchNumber(settings.prPattern, resource.name, label) !== undefined;

  let unverified = false;
  let branchMiss = false;
  if (ctx.github && hasMapping) {
    if (!(await ctx.github.repoAccess())) {
      // A 404 from GitHub means nothing without repo access: do not look up, do not classify.
      unverified = true;
      prNumber = resource.prNumber ?? matchNumber(settings.prPattern, resource.name, branch, label);
    } else {
      const found = await findPr(resource, settings, ctx.github, branch, label);
      if (found.kind === 'failed') {
        return { ...base, unverified: false, note: `${TERMS[ctx.github.platform].pr} lookup failed (${found.error}); kept` };
      }
      if (found.kind === 'number-404') {
        prNumber = found.prNumber;
        reasons.push('pr-missing');
        prSettled = true;
      } else if (found.kind === 'branch-miss') {
        // Not proof the PR does not exist: treat as unmapped (reap_unmapped / TTL rules).
        branchMiss = true;
        reasons.push('no-pr-mapping');
      } else {
        pr = found.pr;
        prNumber = pr.number;
        if (pr.state === 'closed') {
          prSettled = true;
          const closedFor = pr.closedAt ? now.getTime() - pr.closedAt.getTime() : Infinity;
          if (closedFor >= settings.graceAfterCloseMs) reasons.push(pr.merged ? 'pr-merged' : 'pr-closed');
        }
      }
    }
  } else if (hasMapping) {
    // Mapping exists but no GitHub access: the PR state is unknown, so it may be open.
    prNumber = resource.prNumber ?? matchNumber(settings.prPattern, resource.name, branch, label);
  }
  if (!hasMapping) reasons.push('no-pr-mapping');

  if (settings.ttlMs !== null && ageMs !== null && ageMs > settings.ttlMs) reasons.push('ttl-expired');

  const verdict: Verdict = { ...base, reasons, orphan: reasons.length > 0, pr, prNumber: pr?.number ?? prNumber, ...(unverified ? { unverified } : {}) };
  if (!verdict.orphan) return unverified ? { ...verdict, note: `${TERMS[ctx.github?.platform ?? 'github'].pr} state unverified (no repo access with this token); kept` } : verdict;

  const prRule = reasons.some((r) => r === 'pr-merged' || r === 'pr-closed' || r === 'pr-missing');
  if (!prRule && reasons.includes('ttl-expired') && hasMapping && !prSettled && !settings.reapOpen && !(branchMiss && settings.reapUnmapped)) {
    const t = TERMS[ctx.github?.platform ?? 'github'];
    const note = pr?.state === 'open' ? `${t.pr} ${t.ref}${pr.number} is open` : branchMiss ? `no ${t.pr} found for the branch` : `${t.pr} state unknown (no ${t.label} access)`;
    return { ...verdict, action: 'keep', note: `${note}; TTL does not delete open-${t.pr} previews (set reap_open: true)` };
  }
  const deletable = reasons.some((r) => r !== 'no-pr-mapping') || settings.reapUnmapped;
  if (!deletable) return { ...verdict, action: 'keep', note: 'unmapped; set reap_unmapped: true to delete' };
  if (!ctx.provider.supportsDelete) return { ...verdict, action: 'report-only', note: 'provider has no delete API' };
  return { ...verdict, action: 'delete' };
}
