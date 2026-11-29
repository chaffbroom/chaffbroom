// Brand drift: every machine-read brand string in the suite comes from brand.json, through
// scripts/sync-brand.mjs, and src/ names them only in each product's brand.ts.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
// @ts-expect-error plain .mjs script without types
import { brand, brandLiterals, docsUrl, drifted, licensePointer, ROOT, userAgent } from '../scripts/sync-brand.mjs';
import { BRAND as CLI } from '../cli/src/brand.js';
import { BRAND as TOLLBOOK } from '../tollbook/src/brand.js';
import { BRAND as WINNOW } from '../winnow/src/brand.js';

function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...tsFiles(p));
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

const R = brand.products.winnow;
const C = brand.products.tollbook;
const S = brand.suite;

describe('brand.json is the one brand source', () => {
  it('no generated file has drifted (run `npm run brand:sync`)', () => {
    expect(drifted()).toEqual([]);
  });

  it.each([
    ['winnow', WINNOW, R],
    ['tollbook', TOLLBOOK, C],
  ] as const)('%s brand.ts equals brand.json', (_dir, b, p) => {
    expect(b).toMatchObject({
      product: p.cliName,
      displayName: p.productName,
      suite: S.name,
      org: S.githubOrg,
      repoUrl: `https://github.com/${S.githubOrg}/${S.githubRepo}`,
      docsUrl: docsUrl(p),
      actionRef: p.actionRef,
      configFile: p.configFile,
      version: p.version,
      userAgent: userAgent(p),
    });
  });

  it('the npm package brand.ts and package.json equal brand.json, and its templates pin the Marketplace repos to a release commit', () => {
    const P = brand.cli;
    expect(CLI).toMatchObject({ suite: S.name, bin: P.binName, npmName: P.npmName, version: P.version, repoUrl: `https://github.com/${S.githubOrg}/${S.githubRepo}` });
    for (const p of [R, C]) {
      expect(CLI[p.dir as 'winnow' | 'tollbook']).toEqual({
        displayName: p.productName,
        actionRepo: p.actionRepo,
        actionRef: p.actionRef,
        sourceActionRef: p.sourceActionRef,
        pinnedRef: `${p.actionRepo}@${p.actionPin.commit}`,
        pinnedVersion: p.actionPin.version,
        configFile: p.configFile,
        docsUrl: docsUrl(p),
      });
      expect(p.actionPin.commit, 'a full 40-character commit SHA').toMatch(/^[0-9a-f]{40}$/);
      expect(p.actionPin.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(p.actionRef).toBe(`${p.actionRepo}@v0`);
      expect(p.actionRepo).toBe(`${S.githubOrg}/${p.dir}`);
      expect(p.sourceActionRef).toBe(`${S.githubOrg}/${S.githubRepo}/${p.dir}@v0`);
      expect(p.version, 'one version for the whole suite').toBe(P.version);
    }
    const pkg = JSON.parse(readFileSync(join(ROOT, 'cli', 'package.json'), 'utf8'));
    expect(pkg).toMatchObject({ name: P.npmName, version: P.version, license: 'FSL-1.1-ALv2', bin: { [P.binName]: 'dist/chaffbroom.js' } });
    expect(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version).toBe(P.version);
    const dir = join(ROOT, 'cli', 'templates');
    for (const f of readdirSync(dir)) {
      const refs = [...readFileSync(join(dir, f), 'utf8').matchAll(/uses: ([\w.-]+\/[\w.-]+(?:\/[\w.-]+)?@\S+)(.*)/g)].filter((m) => !m[1]?.startsWith('actions/'));
      expect(refs.length, f).toBeGreaterThan(0);
      for (const [, ref, comment] of refs) {
        const p = [R, C].find((x) => ref === `${x.actionRepo}@${x.actionPin.commit}`);
        expect(p, `${f}: ${ref} is not a pinned release commit`).toBeDefined();
        expect(comment, f).toBe(` # v${p.actionPin.version}`);
      }
    }
  });

  it('tollbook marker and issue label come from brand.json', () => {
    expect(TOLLBOOK.commentMarker).toBe(C.commentMarker);
    expect(TOLLBOOK.commentMarker).toMatch(/^<!-- [\w:.-]+ -->$/);
    expect(TOLLBOOK.weeklyIssueLabel).toBe(C.weeklyIssueLabel);
  });

  it.each([R, C])('$dir: action.yml, package.json and the LICENSE pointer carry the names (FSL-1.1-ALv2)', (p) => {
    const action = parse(readFileSync(join(ROOT, p.dir, 'action.yml'), 'utf8')) as Record<string, unknown>;
    expect(action).toMatchObject({ name: p.productName, description: p.description, author: S.author });
    const pkg = JSON.parse(readFileSync(join(ROOT, p.dir, 'package.json'), 'utf8'));
    expect(pkg).toMatchObject({ name: p.npmName, version: p.version, license: 'FSL-1.1-ALv2', author: S.author, bin: { [p.cliName]: 'dist/cli.js' } });
    expect(p.license).toBe('FSL-1.1-ALv2');
    const pointer = readFileSync(join(ROOT, p.dir, 'LICENSE'), 'utf8');
    expect(pointer).toBe(licensePointer(p));
    expect(pointer.trim().split('\n')).toHaveLength(1);
    expect(pointer).toContain('../LICENSE');
  });

  it.each([R, C])('$dir: example workflows use the brand action ref', (p) => {
    const dir = join(ROOT, p.dir, 'examples', 'workflows');
    for (const f of readdirSync(dir)) {
      const text = readFileSync(join(dir, f), 'utf8');
      const refs = [...text.matchAll(/uses: ([\w.-]+\/(?:[\w.-]+\/)?(?:winnow|tollbook)@\S+)/g)].map((m) => m[1]);
      expect(refs.length, f).toBeGreaterThan(0);
      // The commit of the last published release (actionPin), as init writes; @v0 is the opt-in.
      for (const ref of refs) expect(ref).toBe(`${p.actionRepo}@${p.actionPin.commit}`);
      expect(text).toContain(`# v${p.actionPin.version}`);
    }
  });

  it.each(Object.entries(brandLiterals() as Record<string, string[]>))('%s: no brand literal in src/ outside brand.ts', (dir, literals) => {
    for (const f of tsFiles(join(ROOT, dir, 'src'))) {
      if (f.endsWith('brand.ts')) continue;
      const text = readFileSync(f, 'utf8');
      for (const lit of literals) expect(text.includes(lit), `${f} contains "${lit}"`).toBe(false);
    }
  });

  it('the root LICENSE is the official FSL-1.1-ALv2 template with only the notice filled in', () => {
    const text = readFileSync(join(ROOT, 'LICENSE'), 'utf8');
    // The licensor is the operator company (named in the LICENSE only, not in brand.json).
    const notices = text.split('\n').filter((l) => l.startsWith('Copyright '));
    expect(notices).toHaveLength(1);
    const notice = notices[0] as string;
    expect(notice).toMatch(new RegExp(`^Copyright ${S.copyrightYear} [A-Z][a-z]+ [A-Z][a-z]+ d\\.o\\.o\\.$`));
    // sha256 of https://fsl.software's FSL-1.1-ALv2.template.md (getsentry/fsl.software), fetched 27 Nov 2026.
    const template = text.replace(notice, 'Copyright ${year} ${licensor name}');
    expect(createHash('sha256').update(template).digest('hex')).toBe('36b6082235c0a2105174927fc57cc6ae9c41f45a08af2bdcaee18a8dace56177');
  });

  it('every manifest declares FSL-1.1-ALv2 and none MIT', () => {
    // site/ is the private Worker: not in the public repo.
    const manifests = ['package.json', 'winnow/package.json', 'tollbook/package.json', 'cli/package.json', 'site/package.json'].filter((f) => f !== 'site/package.json' || existsSync(join(ROOT, f)));
    for (const f of manifests) {
      expect(JSON.parse(readFileSync(join(ROOT, f), 'utf8')).license, f).toBe('FSL-1.1-ALv2');
    }
    expect(S.license).toBe('FSL-1.1-ALv2');
  });

  it('LICENSES.md exists and covers both products', () => {
    const text = readFileSync(join(ROOT, 'LICENSES.md'), 'utf8');
    expect(text).toContain('FSL-1.1-ALv2');
    expect(text).toContain('winnow/');
    expect(text).toContain('tollbook/');
    expect(text).not.toMatch(/\$\d/);
  });
});

// GitHub Marketplace refuses an action whose description is 125 characters or more, or that
// lacks a name or branding (icon and color). Check the generated action.yml and its source.
describe('every action.yml passes the Marketplace metadata rules', () => {
  it.each(['winnow', 'tollbook'] as const)('%s/action.yml: name, description under 125 characters, icon and color', (dir) => {
    const action = parse(readFileSync(join(ROOT, dir, 'action.yml'), 'utf8')) as {
      name?: unknown;
      description?: unknown;
      branding?: { icon?: unknown; color?: unknown };
    };
    expect(typeof action.name === 'string' && action.name.trim().length > 0, 'name').toBe(true);
    expect(typeof action.description, 'description').toBe('string');
    const description = (action.description as string).trim();
    expect(description.length, 'description').toBeGreaterThan(0);
    expect(description.length, `description is ${description.length} characters: ${description}`).toBeLessThan(125);
    expect(brand.products[dir].description.length, 'brand.json description').toBeLessThan(125);
    expect(action.branding?.icon, 'branding.icon').toMatch(/^[a-z0-9-]+$/);
    expect(action.branding?.color, 'branding.color').toMatch(/^(white|black|yellow|blue|green|orange|red|purple|gray-dark)$/);
  });
});
