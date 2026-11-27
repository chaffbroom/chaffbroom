import { requireEnv, requireOption, type ProviderSettings } from '../config.js';
import { ENDPOINTS } from '../endpoints.js';
import { HttpError, requestJson, type FetchLike } from '../http.js';
import type { PreviewResource, Provider } from '../types.js';

interface GqlResponse<T> {
  data?: T;
  errors?: { message: string }[];
}
interface EnvironmentsData {
  environments: { edges: { node: { id: string; name: string; createdAt: string } }[] };
}

export const RAILWAY_LIST_QUERY = `query environments($projectId: String!, $isEphemeral: Boolean) {
  environments(projectId: $projectId, isEphemeral: $isEphemeral) {
    edges { node { id name createdAt } }
  }
}`;
export const RAILWAY_DELETE_MUTATION = `mutation environmentDelete($id: String!) {
  environmentDelete(id: $id)
}`;

/**
 * Railway environments over the public GraphQL API (https://backboard.railway.com/graphql/v2).
 * Verified: `environments(projectId)` with `isEphemeral` filter, `environmentDelete(id)`.
 * Account/workspace tokens use Authorization: Bearer; project tokens use Project-Access-Token.
 * By default only ephemeral (PR) environments are listed. Railway names PR environments after the PR,
 * so the PR number comes from the name via `pr_pattern`. "production" is always protected.
 */
export function createRailway(settings: ProviderSettings, env: NodeJS.ProcessEnv, fetchFn: FetchLike): Provider {
  const projectId = requireOption(settings, 'railway', 'project_id');
  const tokenKind = String(settings.options.token_kind ?? 'account');
  const token = requireEnv(env, String(settings.options.token_env ?? 'RAILWAY_TOKEN'), 'railway');
  const headers: Record<string, string> =
    tokenKind === 'project' ? { 'project-access-token': token } : { authorization: `Bearer ${token}` };
  const ephemeralOnly = settings.options.ephemeral_only !== false;

  async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const res = await requestJson<GqlResponse<T>>(fetchFn, ENDPOINTS.railway.base, {
      method: 'POST',
      headers,
      body: { query, variables },
    });
    if (res.errors?.length) {
      throw new HttpError(200, ENDPOINTS.railway.base, 'POST', res.errors.map((e) => e.message).join('; '));
    }
    return res.data as T;
  }

  return {
    id: 'railway',
    supportsDelete: true,
    async list() {
      const data = await gql<EnvironmentsData>(RAILWAY_LIST_QUERY, {
        projectId,
        isEphemeral: ephemeralOnly ? true : undefined,
      });
      return (data.environments?.edges ?? []).map(
        ({ node }): PreviewResource => ({
          provider: 'railway',
          id: node.id,
          name: node.name,
          createdAt: node.createdAt ? new Date(node.createdAt) : null,
          protected: node.name.toLowerCase() === 'production',
        }),
      );
    },
    async delete(r) {
      await gql(RAILWAY_DELETE_MUTATION, { id: r.id });
    },
  };
}
