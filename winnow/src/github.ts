import { ENDPOINTS } from './endpoints.js';
import { HttpError, qs, requestJson, type FetchLike } from './http.js';
import type { PrInfo, PrSource } from './types.js';

interface GhPull {
  number: number;
  state: 'open' | 'closed';
  merged_at: string | null;
  closed_at: string | null;
  title?: string;
  head?: { ref: string };
  updated_at?: string;
}

function toInfo(p: GhPull): PrInfo {
  return {
    number: p.number,
    state: p.state,
    merged: Boolean(p.merged_at),
    closedAt: p.closed_at ? new Date(p.closed_at) : null,
    headRef: p.head?.ref,
    title: p.title,
  };
}

/** Of closed PRs, the one that closed last (one without a close time only when none has one). */
export function lastClosed(list: PrInfo[]): PrInfo | null {
  let best: PrInfo | null = null;
  for (const x of list) {
    if (!best || (x.closedAt?.getTime() ?? -Infinity) > (best.closedAt?.getTime() ?? -Infinity)) best = x;
  }
  return best;
}

/** Looks up PR state on GitHub. Results are cached per run; one lookup per PR number or branch. */
export class GitHubPrs implements PrSource {
  readonly platform = 'github' as const;
  private byNumber = new Map<number, Promise<PrInfo | null>>();
  private byBranch = new Map<string, Promise<PrInfo | null>>();
  private repoInfo: Promise<{ default_branch?: string } | null> | null = null;
  private listAccess: Promise<boolean> | null = null;
  private headers: Record<string, string>;

  constructor(
    private readonly owner: string,
    private readonly repo: string,
    token: string | undefined,
    private readonly fetchFn: FetchLike,
    private readonly base: string = ENDPOINTS.github.base,
  ) {
    this.headers = {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
  }

  /**
   * True only when `GET /repos/{o}/{r}` answered 200 with this token. Checked once per run; any
   * other outcome (401/403/404, network error) is "not verified". Without it a 404 on a PR
   * lookup proves nothing (a token without repo access gets 404 for private repos).
   */
  get path(): string {
    return `${this.owner}/${this.repo}`;
  }

  private info(): Promise<{ default_branch?: string } | null> {
    this.repoInfo ??= requestJson<{ default_branch?: string }>(this.fetchFn, `${this.base}/repos/${this.owner}/${this.repo}`, { headers: this.headers }).then(
      (r) => r ?? {},
      () => null,
    );
    return this.repoInfo;
  }

  async repoAccess(): Promise<boolean> {
    return (await this.info()) !== null;
  }

  async defaultBranch(): Promise<string | undefined> {
    const b = (await this.info())?.default_branch;
    return typeof b === 'string' && b ? b : undefined;
  }

  /**
   * `GET /pulls?state=all&per_page=1` answered 200 with a PR: the token can read pull requests.
   * A fine-grained token without "Pull requests: read" gets an error or nothing, and then a 404
   * on one PR number proves nothing.
   */
  prAccess(): Promise<boolean> {
    this.listAccess ??= requestJson<GhPull[]>(this.fetchFn, `${this.base}/repos/${this.owner}/${this.repo}/pulls${qs({ state: 'all', per_page: 1 })}`, {
      headers: this.headers,
    }).then(
      (list) => Array.isArray(list) && list.length > 0,
      () => false,
    );
    return this.listAccess;
  }

  /** null = no such PR (404). Any other error throws. */
  getPull(number: number): Promise<PrInfo | null> {
    let p = this.byNumber.get(number);
    if (!p) {
      p = requestJson<GhPull>(this.fetchFn, `${this.base}/repos/${this.owner}/${this.repo}/pulls/${number}`, {
        headers: this.headers,
      }).then(toInfo, (e) => {
        if (e instanceof HttpError && e.status === 404) return null;
        throw e;
      });
      this.byNumber.set(number, p);
    }
    return p;
  }

  /**
   * The PR whose head is `owner:branch` (owner defaults to the repo's): an open one, asked for on
   * its own (`state=open`), else of the closed ones the one that closed last; null when none. A
   * miss is NOT proof that no PR exists (forks, search limits).
   */
  findByBranch(branch: string, headOwner?: string): Promise<PrInfo | null> {
    const owner = headOwner ?? this.owner;
    const cacheKey = `${owner}:${branch}`;
    let p = this.byBranch.get(cacheKey);
    if (!p) {
      const list = (state: 'open' | 'closed') =>
        requestJson<GhPull[]>(
          this.fetchFn,
          `${this.base}/repos/${this.owner}/${this.repo}/pulls${qs({ state, head: `${owner}:${branch}`, sort: 'updated', direction: 'desc', per_page: 100 })}`,
          { headers: this.headers },
        ).then((l) => (Array.isArray(l) ? l : []));
      p = (async () => {
        const open = (await list('open')).find((x) => x.state === 'open');
        if (open) return toInfo(open);
        return lastClosed((await list('closed')).filter((x) => x.state === 'closed').map(toInfo));
      })();
      this.byBranch.set(cacheKey, p);
    }
    return p;
  }
}
