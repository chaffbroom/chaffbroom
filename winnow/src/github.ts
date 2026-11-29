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

/** Looks up PR state on GitHub. Results are cached per run; one lookup per PR number or branch. */
export class GitHubPrs implements PrSource {
  readonly platform = 'github' as const;
  private byNumber = new Map<number, Promise<PrInfo | null>>();
  private byBranch = new Map<string, Promise<PrInfo | null>>();
  private access: Promise<boolean> | null = null;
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

  repoAccess(): Promise<boolean> {
    this.access ??= requestJson<unknown>(this.fetchFn, `${this.base}/repos/${this.owner}/${this.repo}`, { headers: this.headers }).then(
      () => true,
      () => false,
    );
    return this.access;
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
   * Most recently updated PR (any state) whose head is `owner:branch` (owner defaults to the
   * repo's); null when none. A miss is NOT proof that no PR exists (forks, search limits).
   */
  findByBranch(branch: string, headOwner?: string): Promise<PrInfo | null> {
    const owner = headOwner ?? this.owner;
    const cacheKey = `${owner}:${branch}`;
    let p = this.byBranch.get(cacheKey);
    if (!p) {
      const url = `${this.base}/repos/${this.owner}/${this.repo}/pulls${qs({
        state: 'all',
        head: `${owner}:${branch}`,
        sort: 'updated',
        direction: 'desc',
        per_page: 10,
      })}`;
      p = requestJson<GhPull[]>(this.fetchFn, url, { headers: this.headers }).then((list) => {
        // Prefer an open PR over closed ones for the same branch.
        const open = list.find((x) => x.state === 'open');
        const pick = open ?? list[0];
        return pick ? toInfo(pick) : null;
      });
      this.byBranch.set(cacheKey, p);
    }
    return p;
  }
}
