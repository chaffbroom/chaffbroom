import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mockFetch } from './mockFetch.js';

export const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8'));

export const REPO = 'example-org/shop';
const GH = 'https://api.github.com/repos/example-org/shop';

const pull = (number: number, state: 'open' | 'closed', merged_at: string | null, closed_at: string | null, ref: string) => ({
  number,
  state,
  merged_at,
  closed_at,
  title: `PR ${number}`,
  head: { ref },
});

export const PULLS = {
  101: pull(101, 'open', null, null, 'feature-a'),
  102: pull(102, 'closed', '2026-10-25T10:00:00Z', '2026-10-25T10:00:00Z', 'pr-102-fix-login'),
  103: pull(103, 'closed', null, '2026-10-26T00:00:00Z', 'fix-typo'),
} as Record<number, ReturnType<typeof pull>>;

export const ENV = {
  GITHUB_TOKEN: 'gh-test',
  NEON_API_KEY: 'neon-test',
  SUPABASE_ACCESS_TOKEN: 'sb-test',
  VERCEL_TOKEN: 'vc-test',
  FLY_API_TOKEN: 'fly-test',
  RAILWAY_TOKEN: 'rw-test',
  CLOUDFLARE_API_TOKEN: 'cf-test',
};

export const CONFIG_YAML = `
version: 1
github:
  repo: ${REPO}
defaults:
  ttl: 7d
protect: [staging]
providers:
  neon:
    project_id: proj-1
    ttl: 3d
    branch_pattern: '^preview/(.+)$'
  supabase:
    project_ref: mainref
  vercel:
    project_id: prj_1
    team_id: team_1
  fly:
    org_slug: example-org
    app_pattern: '^shop-pr-\\d+$'
  railway:
    project_id: rw-proj
  cloudflare_pages:
    account_id: acc1
    project_name: site
  cloudflare_workers:
    account_id: acc1
    script_name: api
    ttl: 30d
`;

/** Every provider + GitHub mocked with the fixtures. */
export function world() {
  const m = mockFetch();
  // GitHub
  m.on('GET', /\/repos\/example-org\/shop$/, { full_name: 'example-org/shop' });
  m.on('GET', /\/pulls\/(\d+)$/, (c) => {
    const n = Number(/\/pulls\/(\d+)$/.exec(c.url)![1]);
    return PULLS[n] ? PULLS[n] : { status: 404, body: { message: 'Not Found' } };
  });
  m.on('GET', `${GH}/pulls?`, (c) => {
    const sp = new URL(c.url).searchParams;
    const head = sp.get('head');
    const state = sp.get('state');
    const pulls = Object.values(PULLS).filter((p) => !state || state === 'all' || p.state === state);
    // No head: the PR-list probe (prAccess).
    if (!head) return pulls.slice(0, Number(sp.get('per_page') ?? 30));
    const branch = head.split(':')[1];
    return pulls.filter((p) => p.head.ref === branch);
  });
  // Neon
  m.on('GET', /console\.neon\.tech\/api\/v2\/projects\/proj-1\/branches\?limit=100&cursor=cursor-2/, fixture('neon-branches-page2.json'));
  m.on('GET', /console\.neon\.tech\/api\/v2\/projects\/proj-1\/branches\?limit=100$/, fixture('neon-branches-page1.json'));
  m.on('DELETE', /console\.neon\.tech\/api\/v2\/projects\/proj-1\/branches\//, { branch: {}, operations: [] });
  // Supabase
  m.on('GET', 'https://api.supabase.com/v1/projects/mainref/branches', fixture('supabase-branches.json'));
  m.on('DELETE', 'https://api.supabase.com/v1/branches/', { message: 'ok' });
  // Vercel
  m.on('GET', /api\.vercel\.com\/v7\/deployments\?.*until=1793000000000/, fixture('vercel-deployments-page2.json'));
  m.on('GET', /api\.vercel\.com\/v7\/deployments\?/, fixture('vercel-deployments-page1.json'));
  m.on('DELETE', 'https://api.vercel.com/v13/deployments/', (c) => ({ state: 'DELETED', uid: c.url.split('/').pop() }));
  // Fly
  m.on('GET', 'https://api.machines.dev/v1/apps?org_slug=example-org', fixture('fly-apps.json'));
  m.on('GET', 'https://api.machines.dev/v1/apps/shop-pr-102/machines', [
    { id: 'm1', name: 'web-1', state: 'started', created_at: '2026-10-10T00:00:00Z', config: { metadata: {} } },
  ]);
  m.on('GET', 'https://api.machines.dev/v1/apps/shop-pr-101/machines', [
    { id: 'm2', name: 'web-1', state: 'started', created_at: '2026-10-26T00:00:00Z' },
    { id: 'm3', name: 'web-2', state: 'stopped', created_at: '2026-10-26T06:00:00Z' },
  ]);
  m.on('DELETE', 'https://api.machines.dev/v1/apps/', { status: 202 });
  // Railway (GraphQL)
  m.on('POST', 'https://backboard.railway.com/graphql/v2', (c) =>
    String(c.body.query).includes('environmentDelete') ? { data: { environmentDelete: true } } : fixture('railway-environments.json'),
  );
  // Cloudflare
  m.on('GET', 'https://api.cloudflare.com/client/v4/accounts/acc1/pages/projects/site/deployments?', fixture('pages-deployments.json'));
  m.on('DELETE', 'https://api.cloudflare.com/client/v4/accounts/acc1/pages/projects/site/deployments/', { success: true, result: null });
  m.on('GET', 'https://api.cloudflare.com/client/v4/accounts/acc1/workers/scripts/api/versions?', fixture('workers-versions.json'));
  return m;
}
