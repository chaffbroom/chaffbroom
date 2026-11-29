import type { ProviderSettings } from './config.js';
import { TERMS } from './hosts.js';
import type { OrphanReason, PreviewResource, PrInfo, PrSource, Provider, Verdict } from './types.js';

export interface ClassifyContext {
  settings: ProviderSettings;
  provider: Provider;
  /** The pull (merge) request lookups of the repository's host; null without a repository. */
  github: PrSource | null;
  protect: string[];
  /** Long-lived branches (protected_branches); the repository's default branch is added at run time. */
  protectedBranches?: RegExp[];
  now: Date;
}

/**
 * Slack for clocks: a preview made up to this long after its branch's PR closed still counts as
 * that PR's preview (a deploy that finished just after the merge).
 */
export const CLOSE_SLACK_MS = 5 * 60_000;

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
  /** `via`: the PR came from the preview's branch (reused and long-lived branch rules apply), or from a number. */
  | { kind: 'found'; pr: PrInfo; via: 'branch' | 'number' }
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
    return pr ? { kind: 'found', pr, via: 'number' } : { kind: 'number-404', prNumber: n };
  };
  try {
    if (resource.prNumber !== undefined) return await byNumber(resource.prNumber);
    const fromName = matchNumber(settings.prPattern, resource.name, branch, label);
    if (branch) {
      const byBranch =
        (await github.findByBranch(branch)) ??
        (resource.headOwner ? await github.findByBranch(branch, resource.headOwner) : null);
      if (byBranch) return { kind: 'found', pr: byBranch, via: 'branch' };
      if (fromName !== undefined) {
        const pr = await github.getPull(fromName);
        if (pr && pr.headRef === branch) return { kind: 'found', pr, via: 'branch' };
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
 * A resource with no PR (`no-pr-mapping`, alone or with `ttl-expired`) is only ever deleted with
 * `reap_unmapped: true`: a TTL alone never deletes an unmapped resource (default deny).
 * `ttl-expired` alone never deletes a preview whose PR is open, or whose PR state is unknown
 * (mapped, but no GitHub access), unless `reap_open: true`.
 * A 404 on a PR number is `pr-missing` only when the token is proven to read PRs (`prAccess`);
 * otherwise the PR state is unknown and the preview is kept.
 * Reused and long-lived branches: a closed PR found by the preview's branch counts only when the
 * preview was made before that PR closed (and no open PR of the branch exists); the default branch
 * and `protected_branches` are never reaped.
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

  // Long-lived branches: protected_branches by branch or name, and the repository's default branch.
  const longLived = (ctx.protectedBranches ?? []).some((re) => re.test(resource.name) || (branch !== undefined && re.test(branch)));
  if (longLived) return { ...base, note: 'protected (long-lived branch: protected_branches)' };
  if (ctx.github && (await ctx.github.repoAccess())) {
    const def = await ctx.github.defaultBranch();
    if (def !== undefined && (branch === def || resource.name === def)) return { ...base, note: 'protected (the default branch)' };
  }

  // A preview the provider says was built from another repository is not this repository's to judge.
  const host = ctx.github;
  if (host && resource.repo && (resource.repo.platform !== host.platform || resource.repo.path.toLowerCase() !== host.path.toLowerCase())) {
    return { ...base, note: `built from ${resource.repo.platform} ${resource.repo.path}, not ${host.path}; kept` };
  }

  const reasons: OrphanReason[] = [];
  let pr: PrInfo | undefined;
  let prNumber: number | undefined;
  /** Mapped to a PR whose state we know is closed/merged/missing. */
  let prSettled = false;
  const hasMapping = resource.prNumber !== undefined || branch !== undefined || matchNumber(settings.prPattern, resource.name, label) !== undefined;

  let unverified = false;
  let branchMiss = false;
  let reusedNote: string | undefined;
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
      const t = TERMS[ctx.github.platform];
      if (found.kind === 'number-404' && !(await ctx.github.prAccess())) {
        // A 404 proves the PR is missing only when this token can read PRs at all.
        return {
          ...base,
          prNumber: found.prNumber,
          note: `${t.pr} ${t.ref}${found.prNumber} not found, but this token is not proven to read ${t.pr}s (the ${t.pr} list was empty or unreadable): state unknown; kept`,
        };
      }
      const reused =
        found.kind === 'found' &&
        found.via === 'branch' &&
        found.pr.state === 'closed' &&
        !(resource.createdAt && found.pr.closedAt && resource.createdAt.getTime() <= found.pr.closedAt.getTime() + CLOSE_SLACK_MS);
      if (found.kind === 'number-404') {
        prNumber = found.prNumber;
        reasons.push('pr-missing');
        prSettled = true;
      } else if (found.kind === 'branch-miss' || reused) {
        // Not proof the PR does not exist: treat as unmapped (reap_unmapped / TTL rules). A closed
        // PR of a reused branch that closed before this preview was made is not its PR either.
        branchMiss = true;
        reasons.push('no-pr-mapping');
        if (reused && found.kind === 'found') reusedNote = `the branch's last ${t.pr} ${t.ref}${found.pr.number} closed before this preview was made (a reused or long-lived branch)`;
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

  const t = TERMS[ctx.github?.platform ?? 'github'];
  // Default deny for unmapped resources: no PR (none found, or a branch with no PR of its own)
  // is deleted only with reap_unmapped: true, whatever its age.
  if (reasons.includes('no-pr-mapping') && !settings.reapUnmapped) {
    const why = reusedNote ?? (branchMiss ? `no ${t.pr} found for the branch` : 'unmapped');
    return { ...verdict, action: 'keep', note: `${why}; a resource with no ${t.pr} is never deleted unless reap_unmapped: true` };
  }
  const prRule = reasons.some((r) => r === 'pr-merged' || r === 'pr-closed' || r === 'pr-missing');
  if (!prRule && reasons.includes('ttl-expired') && hasMapping && !branchMiss && !prSettled && !settings.reapOpen) {
    const note = pr?.state === 'open' ? `${t.pr} ${t.ref}${pr.number} is open` : `${t.pr} state unknown (no ${t.label} access)`;
    return { ...verdict, action: 'keep', note: `${note}; TTL does not delete open-${t.pr} previews (set reap_open: true)` };
  }
  if (!ctx.provider.supportsDelete) return { ...verdict, action: 'report-only', note: 'provider has no delete API' };
  return { ...verdict, action: 'delete' };
}
