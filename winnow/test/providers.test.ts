import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config.js';
import { createProviders } from '../src/providers/index.js';
import { RAILWAY_LIST_QUERY } from '../src/providers/railway.js';
import type { ProviderId } from '../src/types.js';
import { mockFetch } from './helpers/mockFetch.js';
import { CONFIG_YAML, ENV, world } from './helpers/world.js';

function provider(id: ProviderId, m = world(), env: NodeJS.ProcessEnv = ENV, yaml = CONFIG_YAML) {
  const {
    providers: [p],
    errors,
  } = createProviders(parseConfig(yaml, env), env, m.fetch, [id]);
  if (errors.length) throw new Error(errors.map((e) => e.error).join("; "));
  return { p: p!, m };
}

describe('neon', () => {
  it('follows the cursor, flags default/primary as protected, sends bearer auth', async () => {
    const { p, m } = provider('neon');
    const list = await p.list();
    expect(list.map((r) => r.name)).toEqual(['main', 'preview/feature-a', 'preview/pr-102-fix-login', 'dev-scratch']);
    expect(list[0]!.protected).toBe(true);
    expect(list[1]!.protected).toBe(false);
    expect(m.calls.map((c) => c.url)).toEqual([
      'https://console.neon.tech/api/v2/projects/proj-1/branches?limit=100',
      'https://console.neon.tech/api/v2/projects/proj-1/branches?limit=100&cursor=cursor-2',
    ]);
    expect(m.calls[0]!.headers.authorization).toBe('Bearer neon-test');
    await p.delete(list[2]!);
    expect(m.calls.at(-1)).toMatchObject({ method: 'DELETE', url: 'https://console.neon.tech/api/v2/projects/proj-1/branches/br-prev-0102' });
  });
});

describe('supabase', () => {
  it('reads pr_number and git_branch, protects default/persistent, deletes by branch ref', async () => {
    const { p, m } = provider('supabase');
    const list = await p.list();
    expect(list.map((r) => [r.id, r.prNumber, r.gitBranch, r.protected])).toEqual([
      ['mainref', undefined, 'main', true],
      ['branchref103', 103, 'fix-typo', false],
      ['branchref101', 101, 'feature-a', false],
    ]);
    await p.delete(list[1]!);
    expect(m.calls.at(-1)).toMatchObject({ method: 'DELETE', url: 'https://api.supabase.com/v1/branches/branchref103' });
  });
});

describe('vercel', () => {
  it('pages with until=pagination.next, keeps only preview deployments', async () => {
    const { p, m } = provider('vercel');
    const list = await p.list();
    expect(list.map((r) => [r.id, r.prNumber, r.gitBranch])).toEqual([
      ['dpl_pr101', 101, 'feature-a'],
      ['dpl_pr104', 104, 'gone-branch'],
    ]);
    expect(m.calls[0]!.url).toBe('https://api.vercel.com/v7/deployments?projectId=prj_1&teamId=team_1&limit=100');
    expect(m.calls[1]!.url).toContain('until=1793000000000');
    await p.delete(list[1]!);
    expect(m.calls.at(-1)).toMatchObject({ method: 'DELETE', url: 'https://api.vercel.com/v13/deployments/dpl_pr104?teamId=team_1' });
  });
});

describe('fly', () => {
  it('apps mode: only pattern-matching apps, age from oldest machine, force delete', async () => {
    const { p, m } = provider('fly');
    const list = await p.list();
    expect(list.map((r) => [r.name, r.createdAt?.toISOString()])).toEqual([
      ['shop-pr-102', '2026-10-10T00:00:00.000Z'],
      ['shop-pr-101', '2026-10-26T00:00:00.000Z'],
    ]);
    expect(m.calls.some((c) => c.url.includes('shop-prod'))).toBe(false);
    await p.delete(list[0]!);
    expect(m.calls.at(-1)).toMatchObject({ method: 'DELETE', url: 'https://api.machines.dev/v1/apps/shop-pr-102?force=true' });
  });

  it('apps mode requires app_pattern', () => {
    expect(() => provider('fly', world(), ENV, 'providers: { fly: { org_slug: x } }')).toThrow(/app_pattern is required/);
  });

  it('machines mode: PR from metadata, deletes the machine', async () => {
    const m = mockFetch()
      .on('GET', 'https://api.machines.dev/v1/apps/shared-previews/machines', [
        { id: 'mA', name: 'pr-7', state: 'started', created_at: '2026-10-20T00:00:00Z', config: { metadata: { pr: '7' } } },
        { id: 'mB', name: 'misc', state: 'stopped', created_at: '2026-10-21T00:00:00Z', config: {} },
      ])
      .on('DELETE', 'https://api.machines.dev/v1/apps/shared-previews/machines/', {});
    const { p } = provider('fly', m as any, ENV, 'providers: { fly: { mode: machines, app: shared-previews } }');
    const list = await p.list();
    expect(list.map((r) => [r.id, r.prNumber])).toEqual([
      ['mA', 7],
      ['mB', undefined],
    ]);
    await p.delete(list[0]!);
    expect(m.calls.at(-1)!.url).toBe('https://api.machines.dev/v1/apps/shared-previews/machines/mA?force=true');
  });
});

describe('railway', () => {
  it('queries ephemeral environments over GraphQL and deletes with environmentDelete', async () => {
    const { p, m } = provider('railway');
    const list = await p.list();
    expect(m.calls[0]!.body).toEqual({ query: RAILWAY_LIST_QUERY, variables: { projectId: 'rw-proj', isEphemeral: true } });
    expect(m.calls[0]!.headers.authorization).toBe('Bearer rw-test');
    expect(list.map((r) => [r.id, r.protected])).toEqual([
      ['env-prod', true],
      ['env-103', false],
      ['env-101', false],
    ]);
    await p.delete(list[1]!);
    expect(m.calls.at(-1)!.body.variables).toEqual({ id: 'env-103' });
  });

  it('uses Project-Access-Token for project tokens and surfaces GraphQL errors', async () => {
    const m = mockFetch().on('POST', 'https://backboard.railway.com/graphql/v2', { errors: [{ message: 'Not Authorized' }] });
    const { p } = provider('railway', m as any, ENV, 'providers: { railway: { project_id: x, token_kind: project } }');
    await expect(p.list()).rejects.toThrow(/Not Authorized/);
    expect(m.calls[0]!.headers['project-access-token']).toBe('rw-test');
    expect(m.calls[0]!.headers.authorization).toBeUndefined();
  });
});

describe('cloudflare', () => {
  it('pages: preview deployments with branch, force delete', async () => {
    const { p, m } = provider('cloudflare_pages');
    const list = await p.list();
    expect(list.map((r) => r.gitBranch)).toEqual(['feature-a', 'orphan-branch']);
    expect(m.calls[0]!.url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acc1/pages/projects/site/deployments?env=preview&page=1&per_page=25',
    );
    await p.delete(list[1]!);
    expect(m.calls.at(-1)).toMatchObject({
      method: 'DELETE',
      url: 'https://api.cloudflare.com/client/v4/accounts/acc1/pages/projects/site/deployments/bbbbbbbb-2222-4222-8222-000000000002?force=true',
    });
  });

  it('workers: lists versions, latest protected, delete is not supported', async () => {
    const { p } = provider('cloudflare_workers');
    expect(p.supportsDelete).toBe(false);
    const list = await p.list();
    expect(list.map((r) => [r.name, r.protected])).toEqual([
      ['api#3 (pr-101)', true],
      ['api#2 (pr-102)', false],
      ['api#1', false],
    ]);
    await expect(p.delete(list[1]!)).rejects.toThrow(/no documented API/);
  });
});

describe('tokens', () => {
  it('a missing token names the variable (a per-provider error in plan, see safety.test.ts)', () => {
    expect(() => provider('neon', world(), {})).toThrow(/NEON_API_KEY is not set/);
  });
  it('token_env overrides the variable name', () => {
    const yaml = 'providers: { neon: { project_id: p, token_env: MY_NEON_TOKEN } }';
    expect(() => provider('neon', world(), { MY_NEON_TOKEN: 'x' }, yaml)).not.toThrow();
  });

  it('token_env cannot name an unrelated secret (finding 9: it would be sent to the provider)', () => {
    for (const [prov, name] of [['neon', 'AWS_SECRET_ACCESS_KEY'], ['neon', 'MY_NEON'], ['gitlab_environments', 'NEON_API_KEY'], ['vercel', 'vercel_token']]) {
      expect(() => parseConfig(`providers: { ${prov}: { project_id: p, project: g/p, token_env: ${name} } }`, {}), `${prov} ${name}`).toThrow(/token_env .* is not allowed/);
    }
  });
});
