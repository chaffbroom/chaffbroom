import { HttpError, qs, requestJson, type FetchLike } from './http.js';
import { authHeaders } from './hosts.js';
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

  private id(): Promise<number | undefined> {
    this.projectId ??= this.get<{ id?: number }>(this.project).then(
      (p) => (typeof p?.id === 'number' ? p.id : undefined),
      () => undefined,
    );
    return this.projectId;
  }

  repoAccess(): Promise<boolean> {
    this.access ??= this.id().then((id) => id !== undefined);
    return this.access;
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
   * Merge requests whose source branch is `branch` IN THIS PROJECT, open preferred. A fork can
   * have a branch of the same name, and its merged or closed MR must never decide this project's
   * preview, so an MR counts only when its `source_project_id` is this project's id (and a
   * record without a source branch or project never counts). GitLab names no fork owner the way
   * GitHub's `owner:branch` does, so fork MRs are found only through an explicit MR number.
   */
  findByBranch(branch: string): Promise<PrInfo | null> {
    let p = this.byBranch.get(branch);
    if (!p) {
      const url = `${this.project}/merge_requests${qs({ source_branch: branch, state: 'all', order_by: 'updated_at', sort: 'desc', per_page: 100 })}`;
      p = Promise.all([this.id(), this.get<GlMr[]>(url)]).then(([id, list]) => {
        if (id === undefined) throw new Error('GitLab project id unknown (GET /projects/:id failed)');
        const exact = (list ?? []).filter((m) => m.source_branch === branch && m.source_project_id === id);
        const pick = exact.find((m) => m.state === 'opened' || m.state === 'locked') ?? exact[0];
        return pick ? mrInfo(pick) : null;
      });
      this.byBranch.set(branch, p);
    }
    return p;
  }
}
