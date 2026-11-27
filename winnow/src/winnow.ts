import { classify } from './classify.js';
import type { WinnowConfig } from './config.js';
import { GitHubPrs } from './github.js';
import type { FetchLike } from './http.js';
import { createProviders } from './providers/index.js';
import type { ApplyResult, Provider, ProviderId, Verdict } from './types.js';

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
  const github = repo ? new GitHubPrs(repo.owner, repo.name, env.GITHUB_TOKEN, fetchFn) : null;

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
        const v = await classify(r, { settings, provider, github, protect: opts.config.protect, now });
        if (opts.pr !== undefined && v.prNumber !== opts.pr) continue;
        verdicts.push(v);
      }
    } catch (e) {
      errors.push({ provider: provider.id, error: (e as Error).message });
    }
  }
  const notes: string[] = [];
  if (github && verdicts.some((v) => v.unverified)) {
    notes.push(
      `GitHub repo access to ${repo!.owner}/${repo!.name} could not be verified with this token (GET /repos/{owner}/{repo} did not return 200): PR state is unverified, so no preview was classified pr-merged, pr-closed or pr-missing and those previews are kept.`,
    );
  }
  return { generatedAt: now, verdicts, errors, notes, providers };
}

export interface ApplyOptions {
  /** Must be true; `apply` refuses otherwise. */
  yes: boolean;
  /** Stop after this many deletions (safety valve). */
  maxDeletes?: number;
}

export async function apply(p: Plan, opts: ApplyOptions): Promise<ApplyResult[]> {
  if (!opts.yes) throw new Error('apply needs explicit confirmation (--yes)');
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
