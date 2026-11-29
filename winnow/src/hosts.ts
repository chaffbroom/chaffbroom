import { execFileSync } from 'node:child_process';
import { ConfigError } from './config.js';

// Copied byte for byte into winnow/src and tollbook/src (test/shared-copies.test.ts): each product
// stays standalone.

/** API base URLs of the three hosts (GitLab: gitlab.com; a self-managed server comes from config or CI). */
export const HOST_API = {
  github: 'https://api.github.com',
  gitlab: 'https://gitlab.com/api/v4',
  bitbucket: 'https://api.bitbucket.org/2.0',
} as const;

/** Where the repository lives: the host whose pull (merge) request state decides what is an orphan. */
export type Platform = 'github' | 'gitlab' | 'bitbucket';
export const PLATFORMS: readonly Platform[] = ['github', 'gitlab', 'bitbucket'];

export interface RepoRef {
  platform: Platform;
  /** owner/name (GitHub), group/subgroup/project (GitLab), workspace/repo (Bitbucket). */
  path: string;
  /** API base URL: https://api.github.com, https://gitlab.com/api/v4 (or a self-managed server's), https://api.bitbucket.org/2.0. */
  api: string;
}

/** What each host calls a pull request, and how it writes its number. */
export const TERMS: Record<Platform, { label: string; pr: string; ref: string }> = {
  github: { label: 'GitHub', pr: 'PR', ref: '#' },
  gitlab: { label: 'GitLab', pr: 'MR', ref: '!' },
  bitbucket: { label: 'Bitbucket', pr: 'PR', ref: '#' },
};

const SEGMENT = /^[A-Za-z0-9_.-]+$/;

/** Checks a repository path for its host: two segments, or for GitLab 2 to 20 (subgroups). */
export function checkPath(platform: Platform, path: string): string {
  const parts = path.split('/');
  const ok = parts.every((p) => SEGMENT.test(p) && p !== '.' && p !== '..') && (platform === 'gitlab' ? parts.length >= 2 && parts.length <= 20 : parts.length === 2);
  if (!ok) {
    const shape = platform === 'gitlab' ? '"group/project" (subgroups allowed)' : platform === 'bitbucket' ? '"workspace/repo"' : '"owner/name"';
    throw new ConfigError(`${TERMS[platform].label} repository must be ${shape}, got "${path}"`);
  }
  return path;
}

/** A GitLab server URL (https only, no path beyond an optional relative root) to its API base. */
export function gitlabApi(url: string | undefined): string {
  if (!url) return HOST_API.gitlab;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new ConfigError(`gitlab.url is not a URL: "${url}"`);
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) throw new ConfigError(`gitlab.url must be a plain https URL, got "${url}"`);
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}/api/v4`;
}

/** host and path of a git remote URL on github.com, gitlab.com or bitbucket.org. */
export function parseRemote(url: string): { platform: Platform; path: string } | undefined {
  const m = /^(?:https:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)(github\.com|gitlab\.com|bitbucket\.org)[:/](.+?)(?:\.git)?\/?$/.exec(url.trim());
  if (!m) return undefined;
  const platform: Platform = m[1] === 'github.com' ? 'github' : m[1] === 'gitlab.com' ? 'gitlab' : 'bitbucket';
  const path = m[2] as string;
  try {
    return { platform, path: checkPath(platform, path) };
  } catch {
    return undefined;
  }
}

/** The origin remote of the checkout at `dir`, when it is on github.com, gitlab.com or bitbucket.org. */
export function originRepo(dir: string): { platform: Platform; path: string } | undefined {
  try {
    const url = execFileSync('git', ['-C', dir, 'config', '--get', 'remote.origin.url'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return parseRemote(url);
  } catch {
    return undefined;
  }
}

/**
 * The repository from the CI environment: GitHub Actions (`GITHUB_REPOSITORY`), GitLab CI
 * (`CI_PROJECT_PATH` on `CI_SERVER_URL`) or Bitbucket Pipelines (`BITBUCKET_REPO_FULL_NAME`).
 */
export function repoFromEnv(env: NodeJS.ProcessEnv): RepoRef | undefined {
  if (env.GITLAB_CI === 'true' && env.CI_PROJECT_PATH) {
    return { platform: 'gitlab', path: checkPath('gitlab', env.CI_PROJECT_PATH), api: gitlabApi(env.CI_SERVER_URL) };
  }
  if (env.BITBUCKET_REPO_FULL_NAME) {
    return { platform: 'bitbucket', path: checkPath('bitbucket', env.BITBUCKET_REPO_FULL_NAME), api: HOST_API.bitbucket };
  }
  if (env.GITHUB_REPOSITORY) return { platform: 'github', path: checkPath('github', env.GITHUB_REPOSITORY), api: HOST_API.github };
  return undefined;
}

export function apiFor(platform: Platform): string {
  return HOST_API[platform];
}

/** Authorization header for a host, from the environment. Empty when there is no token. */
export function authHeaders(platform: Platform, env: NodeJS.ProcessEnv): Record<string, string> {
  if (platform === 'github') return env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {};
  if (platform === 'gitlab') return env.GITLAB_TOKEN ? { 'private-token': env.GITLAB_TOKEN } : {};
  const token = env.BITBUCKET_TOKEN;
  if (!token) return {};
  // An Atlassian API token goes with the account's email (Basic); a repository, project or
  // workspace access token on its own (Bearer).
  if (env.BITBUCKET_EMAIL) return { authorization: `Basic ${Buffer.from(`${env.BITBUCKET_EMAIL}:${token}`).toString('base64')}` };
  return { authorization: `Bearer ${token}` };
}

export const TOKEN_ENV: Record<Platform, string> = { github: 'GITHUB_TOKEN', gitlab: 'GITLAB_TOKEN', bitbucket: 'BITBUCKET_TOKEN' };

