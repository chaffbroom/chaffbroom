// Every document in the public part of the repository: links resolve, no old plan or plugin.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const PUBLIC = /^(AGENTS\.md|README\.md|LICENSES\.md|RELEASING\.md|prompts\/|winnow\/|tollbook\/|cli\/|gitlab\/|bitbucket\/|\.github\/)/;
const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const DOCS = tracked.filter((f) => PUBLIC.test(f) && /\.(md|ya?ml|txt)$/.test(f) && !f.includes('/dist/'));
const MANIFESTS = ['package.json', 'winnow/package.json', 'tollbook/package.json', 'cli/package.json', 'winnow/action.yml', 'tollbook/action.yml', 'brand.json'];

describe('public docs', () => {
  it('every relative link points at a file that is public too', () => {
    const broken: string[] = [];
    for (const f of DOCS.filter((d) => d.endsWith('.md'))) {
      for (const m of readFileSync(join(ROOT, f), 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = (m[1] as string).split('#')[0] as string;
        if (!target || /^(https?:|mailto:)/.test(target)) continue;
        const path = normalize(join(dirname(f), target)).replace(/\/$/, '');
        if (!existsSync(join(ROOT, path)) || !(PUBLIC.test(path) || PUBLIC.test(`${path}/`) || ['LICENSE', 'brand.json', 'package.json'].includes(path))) broken.push(`${f} -> ${m[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('no old plan, price, trial, checkout or plugin install anywhere', () => {
    for (const f of [...DOCS, ...MANIFESTS]) {
      const text = readFileSync(join(ROOT, f), 'utf8');
      expect(text, f).not.toMatch(/\b(Solo|Agency|Lite|Pro)\b|\bTeam (plan|tier)\b|free trial|\btrial\b|setup service|buy\.polar|polar_c[l]_|\/plugin install|claude-plugin|plugin marketplace|marketplace\.json/);
      expect(text, f).not.toMatch(/\$\s?\d+(\.\d+)?\s*(\/|per)\s*(org|month|seat|user|contributor)/i);
    }
  });

  it('calls it source available (FSL-1.1-ALv2 is not OSI-approved), never by the OSI term', () => {
    for (const f of [...DOCS, ...MANIFESTS, 'cli/src/main.ts', 'cli/src/init.ts']) {
      expect(readFileSync(join(ROOT, f), 'utf8'), f).not.toMatch(/(^|[^a-z])open[ -]?source/i);
    }
  });

  it('the README says what is free, what Enterprise adds and how to get it', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    expect(readme).toContain('**Free & source available:**');
    expect(readme).toContain('**Enterprise:**');
    expect(readme).toMatch(/^  Contact: chaffbroom@[a-z]+\.ai$/m);
    expect(readme).toContain('Monthly subscription, priced per organization');
    expect(readme).toContain('## Quick start');
    expect(readme).toMatch(/What you pay, to others, not to us/);
  });
});
