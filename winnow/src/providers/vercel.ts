import { requireEnv, requireOption, type ProviderSettings } from '../config.js';
import { ENDPOINTS } from '../endpoints.js';
import { qs, requestJson, type FetchLike } from '../http.js';
import type { PreviewResource, Provider } from '../types.js';

interface VercelDeployment {
  uid: string;
  name: string;
  url: string | null;
  created: number;
  createdAt?: number;
  state?: string;
  readyState?: string;
  target?: 'production' | 'staging' | null;
  customEnvironment?: { id: string; slug?: string };
  meta?: Record<string, string | undefined>;
}
interface VercelListResponse {
  deployments: VercelDeployment[];
  pagination?: { count: number; next: number | null; prev: number | null };
}

/**
 * Vercel preview deployments. Verified: GET /v7/deployments?projectId&teamId&limit&until
 * (pagination.next is the `until` timestamp of the next page), DELETE /v13/deployments/{id}.
 * Only target=null (preview) deployments are considered; production and custom environments are skipped.
 * PR mapping: meta.githubPrId, branch: meta.githubCommitRef (both set by the Vercel GitHub integration).
 */
export function createVercel(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike): Provider {
  const projectId = requireOption(settings, 'vercel', 'project_id');
  const teamId = settings.options.team_id ? String(settings.options.team_id) : undefined;
  const token = requireEnv(env, String(settings.options.token_env ?? 'VERCEL_TOKEN'), 'vercel');
  const base = ENDPOINTS.vercel.base;
  const headers = { authorization: `Bearer ${token}` };
  return {
    id: 'vercel',
    supportsDelete: true,
    async list() {
      const out: PreviewResource[] = [];
      let until: number | undefined;
      for (let page = 0; page < 100; page++) {
        const res = await requestJson<VercelListResponse>(
          fetchFn,
          `${base}/v7/deployments${qs({ projectId, teamId, limit: 100, until })}`,
          { headers },
        );
        for (const d of res.deployments ?? []) {
          const state = d.readyState ?? d.state;
          if (state === 'DELETED') continue;
          if (d.target || d.customEnvironment) continue; // production / staging / custom env
          const prId = d.meta?.githubPrId ?? d.meta?.gitlabMergeRequestIid ?? d.meta?.bitbucketPrId;
          out.push({
            provider: 'vercel',
            id: d.uid,
            name: d.url ?? d.uid,
            url: d.url ? `https://${d.url}` : undefined,
            createdAt: new Date(d.created ?? d.createdAt ?? 0),
            prNumber: prId && /^\d+$/.test(prId) ? Number(prId) : undefined,
            gitBranch: d.meta?.githubCommitRef ?? d.meta?.gitlabCommitRef ?? d.meta?.bitbucketCommitRef,
            headOwner: d.meta?.githubCommitOrg,
            // The repository the Vercel GitHub integration built it from: PR numbers are only
            // looked up in that repository (a project re-linked from another repo keeps old previews).
            repo: d.meta?.githubOrg && d.meta?.githubRepo ? { platform: 'github', path: `${d.meta.githubOrg}/${d.meta.githubRepo}` } : undefined,
            meta: { state },
          });
        }
        const next = res.pagination?.next;
        if (!next || next === until) break;
        until = next;
      }
      return out;
    },
    async delete(r) {
      await requestJson(fetchFn, `${base}/v13/deployments/${encodeURIComponent(r.id)}${qs({ teamId })}`, {
        method: 'DELETE',
        headers,
      });
    },
  };
}
