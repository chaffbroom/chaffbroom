import { HttpError, qs, requestJson, type FetchLike } from './http.js';
import { authHeaders } from './hosts.js';
import { lastClosed } from './github.js';
import type { PrInfo, PrSource } from './types.js';

interface GlMr {
  iid: number;
  state: 'opened' | 'closed' | 'merged' | 'locked';
  merged_at?: string | null;
  closed_at?: string | null;
  title?: string;
  source_branch?: string;
  source_project_id?: number;
  target_project_id?: number;
  updated_at?: string;
}

/** GitLab merge request state as Winnow's PrInfo: opened and locked are open; merged is closed and merged. */
export function mrInfo(m: GlMr): PrInfo {
  const open = m.state === 'opened' || m.state === 'locked';
  const closedAt = m.merged_at ?? m.closed_at ?? null;
  return {
    number: m.iid,
    state: open ? 'open' : 'closed',
    merged: m.state === 'merged',
    closedAt: !open && closedAt ? new Date(closedAt) : null,
    headRef: m.source_branch,
    title: m.title,
  };
}

/**
 * Merge request lookups on GitLab (gitlab.com or a self-managed server), with a token that can
 * read the project (`GITLAB_TOKEN`: read_api). Cached per run, one lookup per iid or branch.
 * The token is sent only to the API base it was built with, and no redirect is followed.
 */
export class GitLabMrs implements PrSource {
  readonly platform = 'gitlab' as const;
  private byNumber = new Map<number, Promise<PrInfo | null>>();
  private byBranch = new Map<string, Promise<PrInfo | null>>();
  private access: Promise<boolean> | null = null;
  /** The project's numeric id, from GET /projects/:id: a branch lookup only accepts MRs from it. */
  private projectId: Promise<number | undefined> | null = null;
  private project_: Promise<{ id?: number; default_branch?: string } | null> | null = null;
  private listAccess: Promise<boolean> | null = null;
  private readonly headers: Record<string, string>;
  private readonly project: string;

  constructor(
    readonly path: string,
    env: NodeJS.ProcessEnv,
    private readonly fetchFn: FetchLike,
    private readonly api: string,
  ) {
    this.headers = authHeaders('gitlab', env);
    this.project = `${api}/projects/${encodeURIComponent(path)}`;
  }

  private get<T>(url: string) {
    return requestJson<T>(this.fetchFn, url, { headers: this.headers, redirect: 'error' });
  }

  private info(): Promise<{ id?: number; default_branch?: string } | null> {
    this.project_ ??= this.get<{ id?: number; default_branch?: string }>(this.project).then(
      (p) => p ?? null,
      () => null,
    );
    return this.project_;
  }

  private id(): Promise<number | undefined> {
    this.projectId ??= this.info().then((p) => (typeof p?.id === 'number' ? p.id : undefined));
    return this.projectId;
  }

  repoAccess(): Promise<boolean> {
    this.access ??= this.id().then((id) => id !== undefined);
    return this.access;
  }

  async defaultBranch(): Promise<string | undefined> {
    const b = (await this.info())?.default_branch;
    return typeof b === 'string' && b ? b : undefined;
  }

  /**
   * `GET /projects/:id/merge_requests?state=all&per_page=1` answered 200 with an MR: the token
   * can read merge requests. A public project whose MRs are members-only answers 200 to
   * `GET /projects/:id` with no token, and 404 for each MR; that 404 proves nothing.
   */
  prAccess(): Promise<boolean> {
    this.listAccess ??= this.get<GlMr[]>(`${this.project}/merge_requests${qs({ state: 'all', per_page: 1 })}`).then(
      (list) => Array.isArray(list) && list.length > 0,
      () => false,
    );
    return this.listAccess;
  }

  getPull(iid: number): Promise<PrInfo | null> {
    let p = this.byNumber.get(iid);
    if (!p) {
      p = this.get<GlMr>(`${this.project}/merge_requests/${iid}`).then(mrInfo, (e) => {
        if (e instanceof HttpError && e.status === 404) return null;
        throw e;
      });
      this.byNumber.set(iid, p);
    }
    return p;
  }

  /**
   * Merge requests whose source branch is `branch` IN THIS PROJECT: an open one (asked for on
   * its own, `state=opened`), else the closed or merged one that closed last. A fork can
   * have a branch of the same name, and its merged or closed MR must never decide this project's
   * preview, so an MR counts only when its `source_project_id` is this project's id (and a
   * record without a source branch or project never counts). GitLab names no fork owner the way
   * GitHub's `owner:branch` does, so fork MRs are found only through an explicit MR number.
   */
  findByBranch(branch: string): Promise<PrInfo | null> {
    let p = this.byBranch.get(branch);
    if (!p) {
      const url = (state: string) => `${this.project}/merge_requests${qs({ source_branch: branch, state, order_by: 'updated_at', sort: 'desc', per_page: 100 })}`;
      p = (async () => {
        const id = await this.id();
        if (id === undefined) throw new Error('GitLab project id unknown (GET /projects/:id failed)');
        const exact = (list: GlMr[] | undefined) => (Array.isArray(list) ? list : []).filter((m) => m.source_branch === branch && m.source_project_id === id);
        const isOpen = (m: GlMr) => m.state === 'opened' || m.state === 'locked';
        const open = exact(await this.get<GlMr[]>(url('opened'))).find(isOpen);
        if (open) return mrInfo(open);
        const all = exact(await this.get<GlMr[]>(url('all')));
        const stillOpen = all.find(isOpen);
        if (stillOpen) return mrInfo(stillOpen);
        return lastClosed(all.map(mrInfo));
      })();
      this.byBranch.set(branch, p);
    }
    return p;
  }
}
