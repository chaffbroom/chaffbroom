import { requireEnv, requireOption, type ProviderSettings } from '../config.js';
import { ENDPOINTS } from '../endpoints.js';
import { qs, requestJson, type FetchLike } from '../http.js';
import type { PreviewResource, Provider } from '../types.js';

interface NeonBranch {
  id: string;
  name: string;
  parent_id?: string;
  created_at: string;
  updated_at?: string;
  default?: boolean;
  primary?: boolean;
  protected?: boolean;
}
interface NeonListResponse {
  branches: NeonBranch[];
  pagination?: { next?: string };
}

/**
 * Neon branches. Verified: GET /projects/{id}/branches (cursor via pagination.next),
 * DELETE /projects/{id}/branches/{branch_id}, Authorization: Bearer.
 * Default/primary/protected branches are never touched.
 */
export function createNeon(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike): Provider {
  const projectId = requireOption(settings, 'neon', 'project_id');
  const token = requireEnv(env, String(settings.options.token_env ?? 'NEON_API_KEY'), 'neon');
  const base = ENDPOINTS.neon.base;
  const headers = { authorization: `Bearer ${token}` };
  return {
    id: 'neon',
    supportsDelete: true,
    async list() {
      const out: PreviewResource[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 100; page++) {
        const res = await requestJson<NeonListResponse>(
          fetchFn,
          `${base}/projects/${encodeURIComponent(projectId)}/branches${qs({ limit: 100, cursor })}`,
          { headers },
        );
        for (const b of res.branches ?? []) {
          out.push({
            provider: 'neon',
            id: b.id,
            name: b.name,
            createdAt: b.created_at ? new Date(b.created_at) : null,
            protected: Boolean(b.default || b.primary || b.protected),
            meta: { parent_id: b.parent_id },
          });
        }
        const next = res.pagination?.next;
        if (!next || next === cursor || (res.branches ?? []).length === 0) break;
        cursor = next;
      }
      return out;
    },
    async delete(r) {
      await requestJson(fetchFn, `${base}/projects/${encodeURIComponent(projectId)}/branches/${encodeURIComponent(r.id)}`, {
        method: 'DELETE',
        headers,
      });
    },
  };
}
