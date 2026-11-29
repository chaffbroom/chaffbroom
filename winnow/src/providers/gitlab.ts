import { ConfigError, requireEnv, type ProviderSettings, type WinnowConfig } from '../config.js';
import { checkPath, gitlabApi } from '../hosts.js';
import { qs, requestJson, type FetchLike } from '../http.js';
import type { PreviewResource, Provider } from '../types.js';

interface GlEnvironment {
  id: number;
  name: string;
  slug?: string;
  external_url?: string | null;
  state?: string;
  tier?: string | null;
  created_at?: string;
  updated_at?: string;
  auto_stop_at?: string | null;
  last_deployment?: { ref?: string | null; created_at?: string | null; deployable?: { pipeline?: { ref?: string | null } | null } | null } | null;
}

/**
 * GitLab environments: review apps and any other dynamic environment (`environment: name:
 * review/$CI_COMMIT_REF_SLUG`). Checked 2026-11-29 against docs.gitlab.com/api/environments:
 * GET /projects/:id/environments?states=available (paged), GET /projects/:id/environments/:id
 * (last_deployment.ref: the branch, or refs/merge-requests/<iid>/head for an MR pipeline), POST /projects/:id/environments/:id/stop.
 *
 * "Delete" here is GitLab's stop: it runs the environment's `on_stop` job, which is what tears a
 * review app down, and the environment leaves the available list. The environment record and its
 * deployment history stay (delete them in GitLab if you want). Only environments whose name
 * matches `name_pattern` (default `^review/`) are listed; the production and staging tiers never are.
 * Token: GITLAB_TOKEN with the api scope (stopping needs Developer or higher).
 */
export function createGitLabEnvironments(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike, config?: WinnowConfig): Provider {
  const fromHost = config?.host?.platform === 'gitlab' ? config.host : undefined;
  const projectOpt = settings.options.project;
  const project = projectOpt !== undefined ? checkPath('gitlab', String(projectOpt)) : fromHost?.path;
  if (!project) throw new ConfigError('providers.gitlab_environments.project is required (or name the repository with gitlab.project)');
  const api = settings.options.url !== undefined ? gitlabApi(String(settings.options.url)) : (fromHost?.api ?? gitlabApi(undefined));
  const token = requireEnv(env, String(settings.options.token_env ?? 'GITLAB_TOKEN'), 'gitlab_environments');
  let pattern: RegExp;
  try {
    pattern = new RegExp(String(settings.options.name_pattern ?? '^review/'));
  } catch (e) {
    throw new ConfigError(`providers.gitlab_environments.name_pattern: ${(e as Error).message}`);
  }
  const base = `${api}/projects/${encodeURIComponent(project)}/environments`;
  const headers = { 'private-token': token };
  const get = <T>(url: string) => requestJson<T>(fetchFn, url, { headers, redirect: 'error' });
  return {
    id: 'gitlab_environments',
    supportsDelete: true,
    async list() {
      const out: PreviewResource[] = [];
      for (let page = 1; page <= 50; page++) {
        const items = (await get<GlEnvironment[]>(`${base}${qs({ states: 'available', per_page: 100, page })}`)) ?? [];
        for (const e of items) {
          if (!pattern.test(e.name)) continue;
          const tier = e.tier ?? '';
          const detail = await get<GlEnvironment>(`${base}/${encodeURIComponent(String(e.id))}`);
          const d = detail ?? e;
          const ref = d.last_deployment?.ref ?? d.last_deployment?.deployable?.pipeline?.ref ?? undefined;
          // A deployment from a merge request pipeline records refs/merge-requests/<iid>/head
          // (seen on gitlab.com): that is the MR itself; a branch pipeline records the branch.
          const mrRef = /^refs\/merge-requests\/(\d+)\/(?:head|merge|train)$/.exec(ref ?? '');
          out.push({
            provider: 'gitlab_environments',
            id: String(e.id),
            name: e.name,
            url: e.external_url ?? undefined,
            createdAt: e.created_at ? new Date(e.created_at) : null,
            prNumber: mrRef ? Number(mrRef[1]) : undefined,
            gitBranch: mrRef ? undefined : ref || undefined,
            protected: tier === 'production' || tier === 'staging',
            meta: { tier, state: e.state, auto_stop_at: e.auto_stop_at ?? null },
          });
        }
        if (items.length < 100) break;
      }
      return out;
    },
    async delete(r) {
      if (!/^\d+$/.test(r.id)) throw new Error(`not a GitLab environment id: ${r.id}`);
      await requestJson(fetchFn, `${base}/${r.id}/stop`, { method: 'POST', headers, redirect: 'error' });
    },
  };
}
