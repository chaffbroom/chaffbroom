import { ConfigError, requireEnv, type ProviderSettings } from '../config.js';
import { ENDPOINTS } from '../endpoints.js';
import { qs, requestJson, type FetchLike } from '../http.js';
import type { PreviewResource, Provider } from '../types.js';

interface FlyApp {
  id: string;
  name: string;
  machine_count?: number;
  network?: string;
}
interface FlyMachine {
  id: string;
  name: string;
  state: string;
  created_at: string;
  updated_at?: string;
  config?: { metadata?: Record<string, string> };
}

/**
 * Fly.io Machines API (https://api.machines.dev). Two modes:
 *
 * - `mode: apps` (default): one Fly app per PR. Lists GET /v1/apps?org_slug=, keeps only apps whose
 *   name matches `app_pattern` (required, so production apps are never in scope), and deletes with
 *   DELETE /v1/apps/{name}?force=true. Apps carry no created_at, so age = oldest machine's created_at
 *   (GET /v1/apps/{name}/machines); an app with no machines has unknown age.
 * - `mode: machines`: one shared app, one machine per PR. Lists GET /v1/apps/{app}/machines; the PR number
 *   comes from machine metadata key `pr_metadata_key` (default "pr") or from the machine name.
 *   Deletes with DELETE /v1/apps/{app}/machines/{id}?force=true.
 */
export function createFly(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike): Provider {
  const token = requireEnv(env, String(settings.options.token_env ?? 'FLY_API_TOKEN'), 'fly');
  const base = ENDPOINTS.fly.base;
  const headers = { authorization: `Bearer ${token}` };
  const mode = String(settings.options.mode ?? 'apps');

  const listMachines = (app: string) =>
    requestJson<FlyMachine[]>(fetchFn, `${base}/v1/apps/${encodeURIComponent(app)}/machines`, { headers });

  if (mode === 'machines') {
    const app = settings.options.app;
    if (!app) throw new ConfigError('providers.fly.app is required when mode is "machines"');
    const metaKey = String(settings.options.pr_metadata_key ?? 'pr');
    return {
      id: 'fly',
      supportsDelete: true,
      async list() {
        const machines = (await listMachines(String(app))) ?? [];
        return machines.map((m): PreviewResource => {
          const fromMeta = m.config?.metadata?.[metaKey];
          return {
            provider: 'fly',
            id: m.id,
            name: `${app}/${m.name}`,
            createdAt: m.created_at ? new Date(m.created_at) : null,
            prNumber: fromMeta && /^\d+$/.test(fromMeta) ? Number(fromMeta) : undefined,
            meta: { app, state: m.state, kind: 'machine' },
          };
        });
      },
      async delete(r) {
        await requestJson(
          fetchFn,
          `${base}/v1/apps/${encodeURIComponent(String(app))}/machines/${encodeURIComponent(r.id)}?force=true`,
          { method: 'DELETE', headers },
        );
      },
    };
  }

  if (mode !== 'apps') throw new ConfigError(`providers.fly.mode must be "apps" or "machines", got "${mode}"`);
  const orgSlug = String(settings.options.org_slug ?? 'personal');
  if (!settings.options.app_pattern) {
    throw new ConfigError('providers.fly.app_pattern is required (a regex that only matches preview app names)');
  }
  const appPattern = new RegExp(String(settings.options.app_pattern));
  return {
    id: 'fly',
    supportsDelete: true,
    async list() {
      const res = await requestJson<{ total_apps: number; apps: FlyApp[] }>(
        fetchFn,
        `${base}/v1/apps${qs({ org_slug: orgSlug })}`,
        { headers },
      );
      const out: PreviewResource[] = [];
      for (const a of res.apps ?? []) {
        if (!appPattern.test(a.name)) continue;
        const machines = (await listMachines(a.name)) ?? [];
        const times = machines.map((m) => Date.parse(m.created_at)).filter((t) => Number.isFinite(t));
        out.push({
          provider: 'fly',
          id: a.name,
          name: a.name,
          createdAt: times.length ? new Date(Math.min(...times)) : null,
          meta: { kind: 'app', machine_count: a.machine_count ?? machines.length },
        });
      }
      return out;
    },
    async delete(r) {
      await requestJson(fetchFn, `${base}/v1/apps/${encodeURIComponent(r.id)}?force=true`, { method: 'DELETE', headers });
    },
  };
}
