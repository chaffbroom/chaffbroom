/**
 * actionlint only checks a local action's inputs when `./winnow` resolves from the git root, and
 * silently skips it otherwise (a checkout can sit inside another repo). So: copy both
 * action.yml files, test/actionlint/local-actions.yml and every example workflow into a throwaway
 * git repo and lint there. In the copy, the examples' published `uses: <org>/<repo>/<product>@v0`
 * is rewritten to `./<product>`, so their inputs are checked against the real action metadata too.
 * Skipped when actionlint or git is missing.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without types
import { brand } from '../scripts/sync-brand.mjs';

const ROOT = join(import.meta.dirname, '..');
const has = (cmd: string) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0;
const PRODUCTS = Object.values(brand.products) as { dir: string; actionRef: string }[];

function lintRepo(localWorkflow: string) {
  const dir = mkdtempSync(join(tmpdir(), 'chaffbroom-actionlint-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const wf = join(dir, '.github', 'workflows');
  mkdirSync(wf, { recursive: true });
  writeFileSync(join(wf, 'local-actions.yml'), localWorkflow);
  // the release workflow, as it is (it uses no local action)
  cpSync(join(ROOT, '.github', 'workflows', 'release.yml'), join(wf, 'release.yml'));
  for (const p of PRODUCTS) {
    mkdirSync(join(dir, p.dir));
    cpSync(join(ROOT, p.dir, 'action.yml'), join(dir, p.dir, 'action.yml'));
    // actionlint checks that `runs.main` exists: the committed bundle has to be there
    cpSync(join(ROOT, p.dir, 'dist'), join(dir, p.dir, 'dist'), { recursive: true });
    const ex = join(ROOT, p.dir, 'examples', 'workflows');
    for (const f of readdirSync(ex)) {
      const text = readFileSync(join(ex, f), 'utf8').replaceAll(`uses: ${p.actionRef}`, `uses: ./${p.dir}`);
      writeFileSync(join(wf, `example-${p.dir}-${f}`), text);
    }
  }
  return spawnSync('actionlint', ['-no-color'], { cwd: dir, encoding: 'utf8' });
}

describe.skipIf(!has('actionlint') || !has('git'))('actionlint with the local actions', () => {
  const workflow = readFileSync(join(ROOT, 'test', 'actionlint', 'local-actions.yml'), 'utf8');

  it('every action input/output and every example workflow pass', () => {
    const r = lintRepo(workflow);
    expect(r.stdout + r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it('negative control: an unknown input is reported, so the actions really were read', () => {
    const r = lintRepo(workflow.replace('reap-open: "false"', 'bogus-input: x').replace('net: "false"', 'bogus-tollbook: x'));
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('input "bogus-input" is not defined');
    expect(r.stdout).toContain('input "bogus-tollbook" is not defined');
  });
});
