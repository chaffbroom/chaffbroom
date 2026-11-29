import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from '../src/config.js';

describe('parseConfig', () => {
  it('loads the shipped example config', () => {
    const cfg = parseConfig(readFileSync(join(__dirname, '..', 'examples', '.winnow.yml'), 'utf8'), {});
    expect(cfg.repo).toEqual({ owner: 'your-org', name: 'your-repo' });
    expect(cfg.protect).toEqual(['main', 'staging']);
    expect(Object.keys(cfg.providers).sort()).toEqual(
      ['cloudflare_pages', 'cloudflare_workers', 'fly', 'gitlab_environments', 'neon', 'railway', 'supabase', 'vercel'].sort(),
    );
    expect(cfg.providers.neon!.ttlMs).toBe(3 * 86_400_000);
    expect(cfg.providers.supabase!.ttlMs).toBe(7 * 86_400_000); // inherited default
    expect(cfg.providers.vercel!.graceAfterCloseMs).toBe(3_600_000);
    expect(cfg.providers.neon!.branchPattern!.exec('preview/feature-x')![1]).toBe('feature-x');
    expect(cfg.providers.fly!.options.app_pattern).toBe('^yourapp-pr-\\d+$');
    expect(cfg.providers.neon!.options).not.toHaveProperty('ttl');
  });

  it('falls back to GITHUB_REPOSITORY', () => {
    expect(parseConfig('providers: {}', { GITHUB_REPOSITORY: 'a/b' }).repo).toEqual({ owner: 'a', name: 'b' });
  });

  it('default PR pattern finds common forms and not unrelated digits', () => {
    const re = parseConfig('providers: { neon: { project_id: x } }', {}).providers.neon!.prPattern;
    const num = (s: string) => re.exec(s)?.[1];
    expect(num('shop-pr-42')).toBe('42');
    expect(num('preview/pr42-thing')).toBe('42');
    expect(num('PR_7')).toBe('7');
    expect(num('pull/9')).toBe('9');
    expect(num('release-2026')).toBeUndefined();
    expect(num('sprint-12')).toBeUndefined();
  });

  it('rejects unknown providers, bad durations, bad versions', () => {
    expect(() => parseConfig('providers: { heroku: {} }', {})).toThrow(ConfigError);
    expect(() => parseConfig('providers: { neon: { ttl: soon } }', {})).toThrow(/providers.neon: invalid duration/);
    expect(() => parseConfig('version: 2', {})).toThrow(/unsupported config version/);
    expect(() => parseConfig('github: { repo: nope }', {})).toThrow(/owner\/name/);
  });

  it('ttl never disables TTL', () => {
    expect(parseConfig('providers: { neon: { project_id: x, ttl: never } }', {}).providers.neon!.ttlMs).toBeNull();
  });
});
