import { requireEnv, requireOption, type ProviderSettings } from '../config.js';
import { ENDPOINTS } from '../endpoints.js';
import { requestJson, type FetchLike } from '../http.js';
import type { Provider } from '../types.js';

interface SupabaseBranch {
  id: string;
  name: string;
  project_ref: string;
  parent_project_ref: string;
  is_default: boolean;
  git_branch?: string | null;
  pr_number?: number | null;
  created_at: string;
  updated_at?: string;
  status?: string;
  persistent?: boolean;
}

/**
 * Supabase branches (Management API). Verified: GET /v1/projects/{ref}/branches,
 * DELETE /v1/branches/{branch_id_or_ref} (branch ref preferred; id deprecated). Bearer token.
 * Default and persistent branches are never touched.
 */
export function createSupabase(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike): Provider {
  const projectRef = requireOption(settings, 'supabase', 'project_ref');
  const token = requireEnv(env, String(settings.options.token_env ?? 'SUPABASE_ACCESS_TOKEN'), 'supabase');
  const base = ENDPOINTS.supabase.base;
  const headers = { authorization: `Bearer ${token}` };
  return {
    id: 'supabase',
    supportsDelete: true,
    async list() {
      const branches = await requestJson<SupabaseBranch[]>(
        fetchFn,
        `${base}/v1/projects/${encodeURIComponent(projectRef)}/branches`,
        { headers },
      );
      return (branches ?? []).map((b) => ({
        provider: 'supabase' as const,
        // Delete takes the branch's own project ref; fall back to the deprecated id.
        id: b.project_ref || b.id,
        name: b.name,
        createdAt: b.created_at ? new Date(b.created_at) : null,
        prNumber: b.pr_number ?? undefined,
        gitBranch: b.git_branch ?? undefined,
        protected: Boolean(b.is_default || b.persistent),
        meta: { status: b.status, branch_id: b.id },
      }));
    },
    async delete(r) {
      await requestJson(fetchFn, `${base}/v1/branches/${encodeURIComponent(r.id)}`, { method: 'DELETE', headers });
    },
  };
}
