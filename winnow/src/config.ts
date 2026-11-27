import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { parseDuration } from './duration.js';
import { PROVIDER_IDS, type ProviderId } from './types.js';

/** Default PR-number pattern applied to names/branches: matches "pr-123", "pr123", "pr_123", "pull/123". */
export const DEFAULT_PR_PATTERN = '(?:^|[^a-z0-9])(?:pr|pull)[-_/]?(\\d+)(?![0-9])';

export interface ProviderSettings {
  enabled: boolean;
  ttlMs: number | null;
  graceAfterCloseMs: number;
  reapUnmapped: boolean;
  /**
   * TTL may delete a preview whose PR is still open (or whose PR state is unknown) only when true.
   * Default false: a TTL never deletes an open PR's preview. Merged/closed/missing-PR rules ignore it.
   */
  reapOpen: boolean;
  /** Regex with one capture group for the PR number, run on name and git branch. */
  prPattern: RegExp;
  /** Regex with one capture group for the git branch, run on the resource name (e.g. Neon "preview/<branch>"). */
  branchPattern?: RegExp;
  /** Provider-specific options (project_id, team_id, ...), passed through as written. */
  options: Record<string, unknown>;
}

export interface WinnowConfig {
  repo?: { owner: string; name: string };
  protect: string[];
  providers: Partial<Record<ProviderId, ProviderSettings>>;
}

interface RawDefaults {
  ttl?: string | number;
  grace_after_close?: string | number;
  reap_unmapped?: boolean;
  reap_open?: boolean;
  pr_pattern?: string;
}

const RESERVED_KEYS = new Set(['enabled', 'ttl', 'grace_after_close', 'reap_unmapped', 'reap_open', 'pr_pattern', 'branch_pattern']);

export class ConfigError extends Error {
  override name = 'ConfigError';
}

/**
 * A provider's token is not in the environment. Not a ConfigError: it fails that one provider
 * (reported as a provider error, exit 1) and the run continues with the others.
 */
export class MissingTokenError extends Error {
  override name = 'MissingTokenError';
}

function bool(v: unknown, key: string): boolean {
  if (typeof v === 'boolean') return v;
  throw new Error(`${key} must be true or false, got ${JSON.stringify(v)}`);
}

export function parseConfig(text: string, env: NodeJS.ProcessEnv = process.env): WinnowConfig {
  let raw: any;
  try {
    raw = parse(text) ?? {};
  } catch (e) {
    throw new ConfigError(`could not parse YAML: ${(e as Error).message}`);
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new ConfigError('config must be a mapping');
  if (raw.version !== undefined && raw.version !== 1) throw new ConfigError(`unsupported config version ${raw.version}`);

  const repoStr: string | undefined = raw.github?.repo ?? env.GITHUB_REPOSITORY;
  let repo: WinnowConfig['repo'];
  if (repoStr) {
    const [owner, name] = repoStr.split('/');
    if (!owner || !name) throw new ConfigError(`github.repo must be "owner/name", got "${repoStr}"`);
    repo = { owner, name };
  }

  const defaults: RawDefaults = raw.defaults ?? {};
  const providers: WinnowConfig['providers'] = {};
  const rawProviders = raw.providers ?? {};
  if (typeof rawProviders !== 'object') throw new ConfigError('providers must be a mapping');

  for (const [key, value] of Object.entries<any>(rawProviders)) {
    if (!(PROVIDER_IDS as readonly string[]).includes(key)) {
      throw new ConfigError(`unknown provider "${key}" (known: ${PROVIDER_IDS.join(', ')})`);
    }
    const v = value ?? {};
    const options: Record<string, unknown> = {};
    for (const [k, o] of Object.entries(v)) if (!RESERVED_KEYS.has(k)) options[k] = o;
    try {
      providers[key as ProviderId] = {
        enabled: v.enabled !== false,
        ttlMs: parseDuration(v.ttl ?? defaults.ttl ?? '7d'),
        graceAfterCloseMs: parseDuration(v.grace_after_close ?? defaults.grace_after_close ?? '0m') ?? 0,
        reapUnmapped: Boolean(v.reap_unmapped ?? defaults.reap_unmapped ?? false),
        reapOpen: bool(v.reap_open ?? defaults.reap_open ?? false, 'reap_open'),
        prPattern: new RegExp(v.pr_pattern ?? defaults.pr_pattern ?? DEFAULT_PR_PATTERN, 'i'),
        branchPattern: v.branch_pattern ? new RegExp(v.branch_pattern) : undefined,
        options,
      };
    } catch (e) {
      throw new ConfigError(`providers.${key}: ${(e as Error).message}`);
    }
  }

  const protect = Array.isArray(raw.protect) ? raw.protect.map(String) : [];
  return { repo, protect, providers };
}

export async function loadConfig(path: string, env: NodeJS.ProcessEnv = process.env): Promise<WinnowConfig> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw new ConfigError(`config file not found: ${path}`);
  }
  return parseConfig(text, env);
}

export function requireOption(settings: ProviderSettings, provider: string, key: string): string {
  const v = settings.options[key];
  if (v === undefined || v === null || v === '') throw new ConfigError(`providers.${provider}.${key} is required`);
  return String(v);
}

export function requireEnv(env: NodeJS.ProcessEnv, name: string, provider: string): string {
  const v = env[name];
  if (!v) throw new MissingTokenError(`environment variable ${name} is not set (${provider} skipped; the other providers still ran)`);
  return v;
}
