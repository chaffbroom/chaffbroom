import { HttpError, qs, requestJson, type FetchLike } from './http.js';
import { authHeaders } from './hosts.js';
import { lastClosed } from './github.js';
import type { PrInfo, PrSource } from './types.js';

interface BbPull {
  id: number;
  state: 'OPEN' | 'MERGED' | 'DECLINED' | 'SUPERSEDED';
  title?: string;
  updated_on?: string;
  source?: { branch?: { name?: string }; repository?: { full_name?: string } | null };
}

/**
 * Bitbucket pull request state as PrInfo. MERGED is merged; DECLINED and SUPERSEDED are closed.
 * Bitbucket records no close time, so `closedAt` is the PR's `updated_on`: for a closed PR it is
 * the close or a later change (a comment), never earlier, so `grace_after_close` is kept or longer.
 */
export function bbInfo(p: BbPull): PrInfo {
  const open = p.state === 'OPEN';
  return {
    number: p.id,
    state: open ? 'open' : 'closed',
    merged: p.state === 'MERGED',
    closedAt: !open && p.updated_on ? new Date(p.updated_on) : null,
    headRef: p.source?.branch?.name,
    title: p.title,
  };
}

const ALL_STATES = ['OPEN', 'MERGED', 'DECLINED', 'SUPERSEDED'];

/** Pull request lookups on Bitbucket Cloud (`BITBUCKET_TOKEN`, with `BITBUCKET_EMAIL` for an Atlassian API token). */
export class BitbucketPrs implements PrSource {
  readonly platform = 'bitbucket' as const;
  private byNumber = new Map<number, Promise<PrInfo | null>>();
  private byBranch = new Map<string, Promise<PrInfo | null>>();
  private repoInfo: Promise<{ mainbranch?: { name?: string } } | null> | null = null;
  private listAccess: Promise<boolean> | null = null;
  private readonly headers: Record<string, string>;
  private readonly repo: string;

  constructor(
    readonly path: string,
    env: NodeJS.ProcessEnv,
    private readonly fetchFn: FetchLike,
    api: string,
  ) {
    this.headers = authHeaders('bitbucket', env);
    const [ws, name] = path.split('/');
    this.repo = `${api}/repositories/${encodeURIComponent(ws ?? '')}/${encodeURIComponent(name ?? '')}`;
  }

  private get<T>(url: string) {
    return requestJson<T>(this.fetchFn, url, { headers: this.headers, redirect: 'error' });
  }

  private info(): Promise<{ mainbranch?: { name?: string } } | null> {
    this.repoInfo ??= this.get<{ mainbranch?: { name?: string } }>(this.repo).then(
      (r) => r ?? {},
      () => null,
    );
    return this.repoInfo;
  }

  async repoAccess(): Promise<boolean> {
    return (await this.info()) !== null;
  }

  async defaultBranch(): Promise<string | undefined> {
    const b = (await this.info())?.mainbranch?.name;
    return typeof b === 'string' && b ? b : undefined;
  }

  /** `GET .../pullrequests` (every state, one per page) answered 200 with a PR: the token can read pull requests. */
  prAccess(): Promise<boolean> {
    const states = ALL_STATES.map((s) => `&state=${s}`).join('');
    this.listAccess ??= this.get<{ values?: BbPull[] }>(`${this.repo}/pullrequests${qs({ pagelen: 1 })}${states}`).then(
      (res) => Array.isArray(res?.values) && res.values.length > 0,
      () => false,
    );
    return this.listAccess;
  }

  getPull(id: number): Promise<PrInfo | null> {
    let p = this.byNumber.get(id);
    if (!p) {
      p = this.get<BbPull>(`${this.repo}/pullrequests/${id}`).then(bbInfo, (e) => {
        if (e instanceof HttpError && e.status === 404) return null;
        throw e;
      });
      this.byNumber.set(id, p);
    }
    return p;
  }

  /**
   * PRs whose source branch is `branch` IN THIS REPOSITORY: an open one (asked for on its own),
   * else the merged or declined one that closed last. A fork's PR from a
   * branch of the same name (merged or declined) must never decide this repository's preview: the
   * query asks for this repository as the source, and the answer is checked again; a record
   * without a source branch or repository never counts.
   */
  findByBranch(branch: string): Promise<PrInfo | null> {
    let p = this.byBranch.get(branch);
    if (!p) {
      // BBQL: the branch and the repository go in as JSON strings, so quotes and backslashes stay data.
      const q = `source.branch.name = ${JSON.stringify(branch)} AND source.repository.full_name = ${JSON.stringify(this.path)}`;
      const url = (states: string[]) => `${this.repo}/pullrequests${qs({ q, sort: '-updated_on', pagelen: 50 })}${states.map((s) => `&state=${s}`).join('')}`;
      const mine = (res: { values?: BbPull[] } | undefined) =>
        (Array.isArray(res?.values) ? res.values : []).filter((x) => x.source?.branch?.name === branch && x.source.repository?.full_name?.toLowerCase() === this.path.toLowerCase());
      p = (async () => {
        const open = mine(await this.get<{ values?: BbPull[] }>(url(['OPEN']))).find((x) => x.state === 'OPEN');
        if (open) return bbInfo(open);
        const all = mine(await this.get<{ values?: BbPull[] }>(url(ALL_STATES)));
        const stillOpen = all.find((x) => x.state === 'OPEN');
        if (stillOpen) return bbInfo(stillOpen);
        return lastClosed(all.map(bbInfo));
      })();
      this.byBranch.set(branch, p);
    }
    return p;
  }
}
