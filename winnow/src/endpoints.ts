/**
 * Provider API base URLs and the docs each integration was checked against.
 * All checked 2026-10-27 by reading the provider's public API reference.
 */
export const VERIFIED_ON = '2026-10-27';

export const ENDPOINTS = {
  github: {
    base: 'https://api.github.com',
    docs: 'https://docs.github.com/en/rest/pulls/pulls',
  },
  neon: {
    // GET /projects/{project_id}/branches (cursor pagination), DELETE /projects/{project_id}/branches/{branch_id}
    base: 'https://console.neon.tech/api/v2',
    docs: 'https://neon.com/docs/reference/api/branches/list-project-branches',
  },
  supabase: {
    // GET /v1/projects/{ref}/branches, DELETE /v1/branches/{branch_id_or_ref}
    base: 'https://api.supabase.com',
    docs: 'https://supabase.com/docs/reference/api/v1-list-all-branches',
  },
  vercel: {
    // GET /v7/deployments (pagination.next = timestamp for `until`), DELETE /v13/deployments/{id}
    base: 'https://api.vercel.com',
    docs: 'https://vercel.com/docs/rest-api/deployments/list-deployments',
  },
  fly: {
    // GET /v1/apps?org_slug=, DELETE /v1/apps/{app}?force=true,
    // GET /v1/apps/{app}/machines, DELETE /v1/apps/{app}/machines/{id}?force=true
    base: 'https://api.machines.dev',
    docs: 'https://docs.fly.io/machines/api/apps-resource',
  },
  railway: {
    // GraphQL: environments(projectId, isEphemeral) and environmentDelete(id)
    base: 'https://backboard.railway.com/graphql/v2',
    docs: 'https://docs.railway.com/guides/manage-environments',
  },
  cloudflare: {
    // Pages: GET/DELETE /accounts/{a}/pages/projects/{p}/deployments[/{id}?force=true]
    // Workers: GET /accounts/{a}/workers/scripts/{s}/versions (no documented delete)
    base: 'https://api.cloudflare.com/client/v4',
    docs: 'https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/list/',
  },
} as const;
