// Free really is free: nothing in either product calls a server of ours, needs a key from us or
// checks a plan. Every URL in the source, the committed bundles and the action metadata points
// at GitHub or at a preview provider the user brings their own token for.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const ROOT = join(import.meta.dirname, '..');

const ALLOWED_HOSTS = new Set([
  // GitHub: the API with the user's token, and links to its docs; the GitLab templates are fetched
  // from this public repository at a release tag (raw.githubusercontent.com), checked by SHA-256
  'api.github.com', 'github.com', 'docs.github.com', 'github.blog', 'raw.githubusercontent.com',
  // GitLab and Bitbucket: their APIs with the user's token, and their docs and price pages
  'gitlab.com', 'docs.gitlab.com', 'about.gitlab.com',
  'api.bitbucket.org', 'bitbucket.org', 'developer.atlassian.com', 'support.atlassian.com', 'www.atlassian.com',
  // the providers Winnow sweeps with the user's own tokens, and their API docs
  'console.neon.tech', 'neon.com', 'api.supabase.com', 'supabase.com', 'api.vercel.com', 'vercel.com',
  'api.machines.dev', 'docs.fly.io', 'backboard.railway.com', 'docs.railway.com', 'api.cloudflare.com', 'developers.cloudflare.com',
]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

/** The Enterprise contact, as the README gives it (the address is not repeated in public tests). */
const CONTACT = /^  Contact: (chaffbroom@[a-z]+\.ai)$/m.exec(readFileSync(join(ROOT, 'README.md'), 'utf8'))?.[1] ?? 'missing';
const OUR_DOMAIN = CONTACT.split('@')[1] ?? 'missing';

const CODE = [
  ...['winnow', 'tollbook'].flatMap((p) => [...files(join(ROOT, p, 'src')), ...files(join(ROOT, p, 'dist')), join(ROOT, p, 'action.yml')]),
  // the npm package: init, its templates and the bundle of both CLIs
  ...files(join(ROOT, 'cli', 'src')), ...files(join(ROOT, 'cli', 'templates')), join(ROOT, 'cli', 'dist', 'chaffbroom.js'),
  // the GitLab CI templates and the Bitbucket Pipelines steps
  ...files(join(ROOT, 'gitlab', 'templates')), ...files(join(ROOT, 'bitbucket')),
];

describe('free really is free', () => {
  it('every URL in the source, the bundles and action.yml is GitHub or a provider', () => {
    const hosts = new Set<string>();
    for (const f of CODE) for (const m of readFileSync(f, 'utf8').matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)) hosts.add(m[1] as string);
    expect([...hosts].filter((h) => !ALLOWED_HOSTS.has(h))).toEqual([]);
    expect(hosts.has('api.github.com')).toBe(true);
  });

  it('no licence key, plan check or call home in the code that runs on the user side', () => {
    for (const f of CODE) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/chaffbroom\.dev|polar\.sh|\/v1\/license|license[_-]?key|LICENSE_KEY|ENTERPRISE_KEY|plan[_ ]notice/i);
      expect(text.includes(OUR_DOMAIN), f).toBe(false);
    }
  });

  it('the action inputs ask only for GitHub and provider tokens', () => {
    for (const p of ['winnow', 'tollbook']) {
      const yml = readFileSync(join(ROOT, p, 'action.yml'), 'utf8');
      expect(yml, p).not.toMatch(/license|enterprise|report-key/i);
      const inputs = Object.keys((parse(yml) as { inputs?: Record<string, unknown> }).inputs ?? {});
      expect(inputs.filter((k) => /api-key$/.test(k) && k !== 'neon-api-key'), p).toEqual([]);
    }
  });

  it('both CLIs run with no token and no network: they explain what is missing and carry on', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'cb-free-'));
    const env = { PATH: process.env.PATH ?? '', HOME: cwd };
    const prices = spawnSync(process.execPath, [join(ROOT, 'tollbook', 'dist', 'cli.js'), 'prices'], { cwd, env, encoding: 'utf8' });
    expect(prices.status).toBe(0);
    expect(prices.stdout).toContain('actions_linux');
    const config = join(cwd, '.winnow.yml');
    execFileSync('cp', [join(ROOT, 'winnow', 'examples', '.winnow.yml'), config]);
    const plan = spawnSync(process.execPath, [join(ROOT, 'winnow', 'dist', 'cli.js'), 'plan', '-p', 'vercel'], { cwd, env, encoding: 'utf8' });
    expect(plan.status).toBe(1);
    expect(plan.stdout + plan.stderr).toContain('VERCEL_TOKEN is not set');
    expect(plan.stdout + plan.stderr).not.toMatch(/enterprise|licen[cs]e|upgrade/i);
  });
});

describe('Enterprise is named plainly and never gates the free run', () => {
  it('the README names the contact', () => expect(CONTACT).not.toBe('missing'));

  it('every doc that mentions the org report says it is Enterprise and not available yet, with the contact', () => {
    const docs = ['README.md', 'AGENTS.md', 'tollbook/README.md', 'tollbook/docs/org-report.md', 'prompts/setup.md'];
    for (const d of docs) {
      const text = readFileSync(join(ROOT, d), 'utf8');
      if (!/org[- ]wide|org report/i.test(text)) continue;
      expect(text, d).toMatch(/Enterprise/);
      expect(text, d).toContain(CONTACT);
      if (d !== 'prompts/setup.md' && d !== 'AGENTS.md') expect(text, d).toMatch(/not available yet/);
    }
  });

  it('the design note fixes the one line a missing or invalid key prints, and that it never fails the run', () => {
    const note = readFileSync(join(ROOT, 'tollbook', 'docs', 'org-report.md'), 'utf8');
    expect(note).toContain(`<Part> needs an Enterprise key. Contact ${CONTACT} to get one.`);
    expect(note).toMatch(/never fails the run/);
    expect(note).toMatch(/no non-zero exit/);
  });
});
