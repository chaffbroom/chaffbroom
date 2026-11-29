import { classify } from './classify.js';
import { branchGlob, DEFAULT_PROTECTED_BRANCHES, type WinnowConfig } from './config.js';
import { BitbucketPrs } from './bitbucket.js';
import { GitHubPrs } from './github.js';
import { GitLabMrs } from './gitlab.js';
import { apiFor, TERMS, type Platform, type RepoRef } from './hosts.js';
import type { FetchLike } from './http.js';
import { createProviders } from './providers/index.js';
import type { ApplyResult, PrSource, Provider, ProviderId, Verdict } from './types.js';

export interface PlanOptions {
  config: WinnowConfig;
  env?: NodeJS.ProcessEnv;
  fetch?: FetchLike;
  now?: Date;
  /** Only consider resources mapped to this PR (used by the on-PR-close workflow). */
  pr?: number;
  providers?: ProviderId[];
  /** Inject providers directly (tests, custom providers). */
  providerInstances?: Provider[];
  /** Overrides every provider's `reap_open` (the `--reap-open` flag / `reap-open` input). */
  reapOpen?: boolean;
}

export interface ProviderError {
  provider: ProviderId;
  error: string;
}

export interface Plan {
  generatedAt: Date;
  verdicts: Verdict[];
  errors: ProviderError[];
  /** Run-level notes, e.g. GitHub repo access not verified so PR-based rules were not applied. */
  notes: string[];
  providers: Provider[];
  /** The host whose pull (merge) requests were read; GitHub when none was named. */
  platform: Platform;
}

/** The pull (merge) request lookups for a repository on its host. */
export function prSource(host: RepoRef, env: NodeJS.ProcessEnv, fetchFn: FetchLike): PrSource {
  if (host.platform === 'gitlab') return new GitLabMrs(host.path, env, fetchFn, host.api);
  if (host.platform === 'bitbucket') return new BitbucketPrs(host.path, env, fetchFn, host.api);
  const [owner, name] = host.path.split('/') as [string, string];
  return new GitHubPrs(owner, name, env.GITHUB_TOKEN, fetchFn, host.api);
}

export async function plan(opts: PlanOptions): Promise<Plan> {
  const env = opts.env ?? process.env;
  const fetchFn = opts.fetch ?? globalThis.fetch;
  const now = opts.now ?? new Date();
  const created = opts.providerInstances
    ? { providers: opts.providerInstances, errors: [] }
    : createProviders(opts.config, env, fetchFn, opts.providers);
  const providers = created.providers;
  const repo = opts.config.repo;
  const host: RepoRef | undefined = opts.config.host ?? (repo ? { platform: 'github', path: `${repo.owner}/${repo.name}`, api: apiFor('github') } : undefined);
  const github = host ? prSource(host, env, fetchFn) : null;

  const protectedBranches = opts.config.protectedBranches ?? DEFAULT_PROTECTED_BRANCHES.map(branchGlob);
  const verdicts: Verdict[] = [];
  const errors: ProviderError[] = [...created.errors];
  for (const provider of providers) {
    const configured = opts.config.providers[provider.id];
    if (!configured) continue;
    // A PR-scoped run is triggered by the close event itself, so the close grace period does not apply.
    let settings = opts.pr !== undefined ? { ...configured, graceAfterCloseMs: 0 } : configured;
    if (opts.reapOpen !== undefined) settings = { ...settings, reapOpen: opts.reapOpen };
    try {
      const resources = await provider.list();
      for (const r of resources) {
        const v = await classify(r, { settings, provider, github, protect: opts.config.protect, protectedBranches, now });
        if (opts.pr !== undefined && v.prNumber !== opts.pr) continue;
        verdicts.push(v);
      }
    } catch (e) {
      errors.push({ provider: provider.id, error: (e as Error).message });
    }
  }
  const notes: string[] = [];
  if (github && host && verdicts.some((v) => v.unverified)) {
    const t = TERMS[host.platform];
    const probe = host.platform === 'github' ? 'GET /repos/{owner}/{repo}' : host.platform === 'gitlab' ? 'GET /projects/:id' : 'GET /repositories/{workspace}/{repo}';
    notes.push(
      `${t.label} repo access to ${host.path} could not be verified with this token (${probe} did not return 200): ${t.pr} state is unverified, so no preview was classified pr-merged, pr-closed or pr-missing and those previews are kept.`,
    );
  }
  return { generatedAt: now, verdicts, errors, notes, providers, platform: host?.platform ?? 'github' };
}

export interface ApplyOptions {
  /** Must be true; `apply` refuses otherwise. */
  yes: boolean;
  /** Stop after this many deletions (safety valve). */
  maxDeletes?: number;
}

export async function apply(p: Plan, opts: ApplyOptions): Promise<ApplyResult[]> {
  if (!opts.yes) throw new Error('apply needs explicit confirmation (--yes)');
  // NaN or a negative cap would mean "no cap" (deleted >= NaN is never true): refuse it.
  if (opts.maxDeletes !== undefined && !(Number.isSafeInteger(opts.maxDeletes) && opts.maxDeletes >= 0)) {
    throw new Error(`maxDeletes must be a whole number 0 or more, got ${String(opts.maxDeletes)}`);
  }
  const byId = new Map(p.providers.map((x) => [x.id, x]));
  const results: ApplyResult[] = [];
  let deleted = 0;
  for (const v of p.verdicts) {
    if (v.action !== 'delete') continue;
    if (opts.maxDeletes !== undefined && deleted >= opts.maxDeletes) {
      results.push({ verdict: v, deleted: false, error: `skipped: max-deletes ${opts.maxDeletes} reached` });
      continue;
    }
    const provider = byId.get(v.resource.provider);
    try {
      if (!provider) throw new Error(`provider ${v.resource.provider} not loaded`);
      await provider.delete(v.resource);
      deleted++;
      results.push({ verdict: v, deleted: true });
    } catch (e) {
      results.push({ verdict: v, deleted: false, error: (e as Error).message });
    }
  }
  return results;
}
