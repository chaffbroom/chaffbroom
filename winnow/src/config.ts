import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { parseDuration } from './duration.js';
import { apiFor, checkPath, gitlabApi, repoFromEnv, type RepoRef } from './hosts.js';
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

/**
 * Long-lived branches that are never reaped when no `protected_branches:` is given: a preview of
 * one of these (by git branch or by name) is always kept. The repository's default branch is
 * always protected too, whatever this list says. `*` matches any run of characters.
 */
export const DEFAULT_PROTECTED_BRANCHES = ['main', 'master', 'trunk', 'develop', 'development', 'dev', 'next', 'staging', 'stage', 'production', 'prod', 'release/*', 'releases/*'];

/** A `protected_branches` entry (a name, `*` for any characters) as an anchored RegExp. */
export function branchGlob(pattern: string): RegExp {
  return new RegExp(`^${pattern.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
}

/**
 * The environment variables a provider's `token_env` may name: an upper-case name that names
 * the provider and ends in TOKEN or KEY. So a config file cannot send an unrelated secret of
 * the job (a cloud key, a deploy key) to a provider's API.
 */
const TOKEN_ENV_RULES: Record<ProviderId, RegExp> = {
  neon: /NEON/,
  supabase: /SUPABASE/,
  vercel: /VERCEL/,
  fly: /FLY/,
  railway: /RAILWAY/,
  cloudflare_pages: /CLOUDFLARE|(?:^|_)CF(?:_|$)/,
  cloudflare_workers: /CLOUDFLARE|(?:^|_)CF(?:_|$)/,
  gitlab_environments: /GITLAB/,
};

/** Provider options that are booleans; like `enabled` and `reap_*`, only true or false is accepted. */
const BOOLEAN_OPTIONS = new Set(['ephemeral_only']);

export interface WinnowConfig {
  /** The GitHub repository (owner/name), when the repository is on GitHub. Kept for library callers; `host` says the same. */
  repo?: { owner: string; name: string };
  /** The repository whose pull (merge) requests decide what is an orphan, on GitHub, GitLab or Bitbucket. */
  host?: RepoRef;
  protect: string[];
  /** Long-lived branches (globs) never reaped; the repository's default branch is protected as well. */
  protectedBranches?: RegExp[];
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

/**
 * A YAML boolean, strictly: `true` or `false`. Strings ("false", "no", "off") and numbers are a
 * config error, never truthy: YAML 1.2 reads `no` and `off` as strings, and `Boolean("false")`
 * is true, which would turn deletion on.
 */
export function bool(v: unknown, key: string): boolean {
  if (typeof v === 'boolean') return v;
  throw new ConfigError(`${key} must be true or false (a YAML boolean, unquoted), got ${JSON.stringify(v)}`);
}

/** The origin of a GitLab server URL, or undefined when it is not a URL. */
function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/**
 * A GitLab server named in the config file is accepted only when it is gitlab.com or the server
 * the environment names (`CI_SERVER_URL` in GitLab CI, else `GITLAB_URL`): the config file is in
 * the repository, and the GitLab token must never be sent to a host it names on its own.
 */
export function checkGitLabUrl(url: string, env: NodeJS.ProcessEnv, key: string): string {
  const origin = originOf(url);
  const allowed = new Set(['https://gitlab.com', originOf(env.GITLAB_CI === 'true' ? env.CI_SERVER_URL : undefined), originOf(env.GITLAB_URL)].filter(Boolean));
  if (!origin || !allowed.has(origin)) {
    throw new ConfigError(
      `${key} "${url}" is not gitlab.com or the GitLab server of this environment (CI_SERVER_URL in GitLab CI, or GITLAB_URL): set GITLAB_URL to use a self-managed server outside GitLab CI`,
    );
  }
  return url;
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

  // The repository: github.repo, gitlab.project or bitbucket.repo in the file (one of them), else
  // the CI's own variables (GitHub Actions, GitLab CI, Bitbucket Pipelines).
  const named: RepoRef[] = [];
  if (raw.github?.repo !== undefined) {
    const s = String(raw.github.repo);
    const [owner, name, extra] = s.split('/');
    if (!owner || !name || extra !== undefined) throw new ConfigError(`github.repo must be "owner/name", got "${s}"`);
    named.push({ platform: 'github', path: checkPath('github', s), api: apiFor('github') });
  }
  if (raw.gitlab?.project !== undefined) {
    // A self-managed server comes from the environment; the file may only repeat it.
    const fileUrl = raw.gitlab.url ? checkGitLabUrl(String(raw.gitlab.url), env, 'gitlab.url') : undefined;
    const envUrl = env.GITLAB_CI === 'true' ? env.CI_SERVER_URL : env.GITLAB_URL;
    named.push({ platform: 'gitlab', path: checkPath('gitlab', String(raw.gitlab.project)), api: gitlabApi(fileUrl ?? envUrl) });
  } else if (raw.gitlab?.url !== undefined) throw new ConfigError('gitlab.url needs gitlab.project');
  if (raw.bitbucket?.repo !== undefined) named.push({ platform: 'bitbucket', path: checkPath('bitbucket', String(raw.bitbucket.repo)), api: apiFor('bitbucket') });
  if (named.length > 1) throw new ConfigError('name one repository: github.repo, gitlab.project or bitbucket.repo, not more than one');
  const host = named[0] ?? repoFromEnv(env);
  let repo: WinnowConfig['repo'];
  if (host?.platform === 'github') {
    const [owner, name] = host.path.split('/') as [string, string];
    repo = { owner, name };
  }

  const defaults: RawDefaults = raw.defaults ?? {};
  if (typeof defaults !== 'object' || Array.isArray(defaults)) throw new ConfigError('defaults must be a mapping');
  try {
    for (const k of ['reap_unmapped', 'reap_open'] as const) if (defaults[k] !== undefined) bool(defaults[k], k);
  } catch (e) {
    throw new ConfigError(`defaults.${(e as Error).message}`);
  }
  const providers: WinnowConfig['providers'] = {};
  const rawProviders = raw.providers ?? {};
  if (typeof rawProviders !== 'object') throw new ConfigError('providers must be a mapping');

  for (const [key, value] of Object.entries<any>(rawProviders)) {
    if (!(PROVIDER_IDS as readonly string[]).includes(key)) {
      throw new ConfigError(`unknown provider "${key}" (known: ${PROVIDER_IDS.join(', ')})`);
    }
    const v = value ?? {};
    if (typeof v !== 'object' || Array.isArray(v)) throw new ConfigError(`providers.${key} must be a mapping`);
    const options: Record<string, unknown> = {};
    for (const [k, o] of Object.entries(v)) if (!RESERVED_KEYS.has(k)) options[k] = o;
    try {
      for (const k of BOOLEAN_OPTIONS) if (options[k] !== undefined) bool(options[k], k);
      if (options.token_env !== undefined) {
        const name = String(options.token_env);
        if (!/^[A-Z][A-Z0-9_]*(?:TOKEN|KEY)$/.test(name) || !TOKEN_ENV_RULES[key as ProviderId].test(name)) {
          throw new ConfigError(`token_env "${name}" is not allowed: it must be an upper-case variable that names the provider and ends in TOKEN or KEY (e.g. ${key === 'gitlab_environments' ? 'WINNOW_GITLAB_TOKEN' : `${key.split('_')[0]!.toUpperCase()}_TOKEN`})`);
        }
      }
      if (options.url !== undefined) checkGitLabUrl(String(options.url), env, 'url');
      providers[key as ProviderId] = {
        enabled: bool(v.enabled ?? true, 'enabled'),
        ttlMs: parseDuration(v.ttl ?? defaults.ttl ?? '7d'),
        graceAfterCloseMs: parseDuration(v.grace_after_close ?? defaults.grace_after_close ?? '0m') ?? 0,
        reapUnmapped: bool(v.reap_unmapped ?? defaults.reap_unmapped ?? false, 'reap_unmapped'),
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
  let branches = DEFAULT_PROTECTED_BRANCHES;
  if (raw.protected_branches !== undefined) {
    if (!Array.isArray(raw.protected_branches) || !raw.protected_branches.every((b: unknown) => typeof b === 'string' && b !== '')) {
      throw new ConfigError('protected_branches must be a list of branch names (`*` matches any characters), e.g. [main, develop, "release/*"]');
    }
    branches = raw.protected_branches;
  }
  return { repo, host, protect, protectedBranches: branches.map(branchGlob), providers };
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
