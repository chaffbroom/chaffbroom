// COPIED from mainfast/packages/shared/src/github.ts (findSticky, resolveCommentAuthor,
// DEFAULT_COMMENT_AUTHOR; 28 Oct 2026), adapted to this package's GitHub client. Suites never
// import each other.
import type { GitHub } from './github.js';

/** Who posts when the token cannot say (`GITHUB_TOKEN` in Actions cannot read `GET /user`). */
export const DEFAULT_COMMENT_AUTHOR = 'github-actions[bot]';

export interface StickyComment {
  id: number;
  body?: string | null;
  user?: { login?: string | null } | null;
}

/**
 * The sticky comment is ours only if it starts with the marker AND was written by the identity we
 * post as. Anyone can paste a marker into their own comment; matching on the marker alone would
 * make us overwrite (or try to overwrite) their comment, or follow it instead of our own.
 */
export function findSticky<C extends StickyComment>(comments: C[], marker: string, author: string): C | undefined {
  const me = author.toLowerCase();
  return comments.find((c) => c.user?.login?.toLowerCase() === me && typeof c.body === 'string' && c.body.startsWith(marker));
}

/** The login comments are posted as: `override` (the `comment-author` input), else `GET /user`, else github-actions[bot]. */
export async function resolveCommentAuthor(gh: Pick<GitHub, 'getAuthenticatedUser'>, override?: string): Promise<string> {
  if (override?.trim()) return override.trim();
  try {
    const login = (await gh.getAuthenticatedUser())?.login;
    if (typeof login === 'string' && login) return login;
  } catch {
    /* 403 "Resource not accessible by integration" for GITHUB_TOKEN and installation tokens */
  }
  return DEFAULT_COMMENT_AUTHOR;
}
