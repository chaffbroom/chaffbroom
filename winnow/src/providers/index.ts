import { ConfigError, MissingTokenError, type WinnowConfig } from '../config.js';
import type { FetchLike } from '../http.js';
import type { Provider, ProviderId } from '../types.js';
import { createCloudflarePages, createCloudflareWorkers } from './cloudflare.js';
import { createFly } from './fly.js';
import { createGitLabEnvironments } from './gitlab.js';
import { createNeon } from './neon.js';
import { createRailway } from './railway.js';
import { createSupabase } from './supabase.js';
import { createVercel } from './vercel.js';

const FACTORIES = {
  neon: createNeon,
  supabase: createSupabase,
  vercel: createVercel,
  fly: createFly,
  railway: createRailway,
  cloudflare_pages: createCloudflarePages,
  cloudflare_workers: createCloudflareWorkers,
  gitlab_environments: createGitLabEnvironments,
} satisfies Record<ProviderId, unknown>;

export interface ProviderSetupError {
  provider: ProviderId;
  error: string;
}

/**
 * Builds the enabled providers. A provider whose token is missing is left out and returned in
 * `errors` (the run goes on with the rest and exits 1); any other setup problem is a ConfigError.
 */
export function createProviders(
  config: WinnowConfig,
  env: NodeJS.ProcessEnv,
  fetchFn: FetchLike,
  only?: ProviderId[],
): { providers: Provider[]; errors: ProviderSetupError[] } {
  const out: Provider[] = [];
  const errors: ProviderSetupError[] = [];
  for (const [id, settings] of Object.entries(config.providers) as [ProviderId, NonNullable<WinnowConfig['providers'][ProviderId]>][]) {
    if (!settings.enabled) continue;
    if (only?.length && !only.includes(id)) continue;
    const factory = FACTORIES[id];
    if (!factory) throw new ConfigError(`no provider "${id}"`);
    try {
      out.push(factory(settings, env, fetchFn, config));
    } catch (e) {
      if (!(e instanceof MissingTokenError)) throw e;
      errors.push({ provider: id, error: e.message });
    }
  }
  return { providers: out, errors };
}

export { createCloudflarePages, createCloudflareWorkers, createFly, createGitLabEnvironments, createNeon, createRailway, createSupabase, createVercel };
