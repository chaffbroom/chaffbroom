import { requireEnv, requireOption, type ProviderSettings } from '../config.js';
import { ENDPOINTS } from '../endpoints.js';
import { qs, requestJson, type FetchLike } from '../http.js';
import type { PreviewResource, Provider } from '../types.js';

interface CfEnvelope<T> {
  success: boolean;
  result: T;
  result_info?: { page: number; per_page: number; total_pages?: number; total_count?: number; count?: number };
  errors?: { message: string }[];
}
interface PagesDeployment {
  id: string;
  environment: 'preview' | 'production';
  created_on: string;
  url: string;
  aliases?: string[] | null;
  deployment_trigger?: { type?: string; metadata?: { branch?: string; commit_hash?: string; commit_message?: string } };
}
interface WorkerVersion {
  id: string;
  number: number;
  metadata?: { created_on?: string; modified_on?: string; source?: string; author_email?: string; hasPreview?: boolean };
  annotations?: Record<string, string>;
}

function cfHeaders(settings: ProviderSettings, env: NodeJS.ProcessEnv, provider: string) {
  const token = requireEnv(env, String(settings.options.token_env ?? 'CLOUDFLARE_API_TOKEN'), provider);
  return { authorization: `Bearer ${token}` };
}

/**
 * Cloudflare Pages preview deployments. Verified:
 * GET /accounts/{a}/pages/projects/{p}/deployments?env=preview (paged),
 * DELETE /accounts/{a}/pages/projects/{p}/deployments/{id}?force=true
 * (`force` allows deleting a preview deployment that still holds a branch alias).
 * Branch mapping: deployment_trigger.metadata.branch -> PR looked up by head branch.
 */
export function createCloudflarePages(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike): Provider {
  const account = requireOption(settings, 'cloudflare_pages', 'account_id');
  const project = requireOption(settings, 'cloudflare_pages', 'project_name');
  const headers = cfHeaders(settings, env, 'cloudflare_pages');
  const base = `${ENDPOINTS.cloudflare.base}/accounts/${encodeURIComponent(account)}/pages/projects/${encodeURIComponent(project)}/deployments`;
  return {
    id: 'cloudflare_pages',
    supportsDelete: true,
    async list() {
      const out: PreviewResource[] = [];
      for (let page = 1; page <= 100; page++) {
        const res = await requestJson<CfEnvelope<PagesDeployment[]>>(fetchFn, `${base}${qs({ env: 'preview', page, per_page: 25 })}`, {
          headers,
        });
        const items = res.result ?? [];
        for (const d of items) {
          if (d.environment !== 'preview') continue;
          out.push({
            provider: 'cloudflare_pages',
            id: d.id,
            name: `${project}@${d.deployment_trigger?.metadata?.branch ?? '?'}:${d.id.slice(0, 8)}`,
            url: d.url,
            createdAt: d.created_on ? new Date(d.created_on) : null,
            gitBranch: d.deployment_trigger?.metadata?.branch,
            meta: { commit: d.deployment_trigger?.metadata?.commit_hash, aliases: d.aliases ?? [] },
          });
        }
        const info = res.result_info;
        const lastPage = info?.total_pages ? page >= info.total_pages : items.length < 25;
        if (lastPage || items.length === 0) break;
      }
      return out;
    },
    async delete(r) {
      await requestJson(fetchFn, `${base}/${encodeURIComponent(r.id)}?force=true`, { method: 'DELETE', headers });
    },
  };
}

/**
 * Cloudflare Workers versions (preview/"Version URLs").
 * Verified: GET /accounts/{a}/workers/scripts/{s}/versions (paged; first item is the latest version).
 * STUB for deletion: Cloudflare documents no API to delete a Worker version or a preview alias
 * (aliases beyond the newest 1000 are dropped automatically), so these are listed as report-only and
 * `apply` never deletes them. The latest version is marked protected. PR mapping reads the
 * `workers/tag` / `workers/message` annotations that `wrangler versions upload --tag/--message` sets
 * (annotation fields are not on the list reference page; treated as best-effort).
 */
export function createCloudflareWorkers(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike): Provider {
  const account = requireOption(settings, 'cloudflare_workers', 'account_id');
  const script = requireOption(settings, 'cloudflare_workers', 'script_name');
  const headers = cfHeaders(settings, env, 'cloudflare_workers');
  const base = `${ENDPOINTS.cloudflare.base}/accounts/${encodeURIComponent(account)}/workers/scripts/${encodeURIComponent(script)}/versions`;
  return {
    id: 'cloudflare_workers',
    supportsDelete: false,
    async list() {
      const out: PreviewResource[] = [];
      for (let page = 1; page <= 100; page++) {
        const res = await requestJson<CfEnvelope<{ items: WorkerVersion[] }>>(fetchFn, `${base}${qs({ page, per_page: 50 })}`, {
          headers,
        });
        const items = res.result?.items ?? [];
        for (const v of items) {
          const tag = v.annotations?.['workers/tag'];
          const message = v.annotations?.['workers/message'];
          out.push({
            provider: 'cloudflare_workers',
            id: v.id,
            name: `${script}#${v.number}${tag ? ` (${tag})` : ''}`,
            createdAt: v.metadata?.created_on ? new Date(v.metadata.created_on) : null,
            gitBranch: undefined,
            protected: out.length === 0 && page === 1, // latest version
            meta: { number: v.number, source: v.metadata?.source, tag, message, label: [tag, message].filter(Boolean).join(' ') },
          });
        }
        const info = res.result_info;
        const lastPage = info?.total_pages ? page >= info.total_pages : items.length < 50;
        if (lastPage || items.length === 0) break;
      }
      return out;
    },
    async delete() {
      throw new Error('cloudflare_workers: no documented API to delete a Worker version; report-only');
    },
  };
}
