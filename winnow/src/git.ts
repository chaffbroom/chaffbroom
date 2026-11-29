import { execFileSync } from 'node:child_process';

/**
 * owner/name from the origin remote of the git checkout at `dir`, when it is on github.com.
 * Lets the CLI run in a clone without --repo. Undefined when there is no git, no origin, or
 * the origin is not on github.com.
 */
export function githubRepo(dir: string): string | undefined {
  try {
    const url = execFileSync('git', ['-C', dir, 'config', '--get', 'remote.origin.url'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(url)?.[1];
  } catch {
    return undefined;
  }
}
