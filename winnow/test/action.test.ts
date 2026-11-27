import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionArgs, main } from '../src/action.js';
import { BRAND } from '../src/brand.js';
import { NOW } from './helpers/mockFetch.js';
import { CONFIG_YAML, world } from './helpers/world.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('action', () => {
  it('maps inputs to CLI args', () => {
    expect(
      actionArgs({ INPUT_MODE: 'apply', INPUT_YES: 'true', INPUT_PR: '12', INPUT_PROVIDERS: 'neon, vercel', 'INPUT_MAX-DELETES': '5', INPUT_FORMAT: '' }),
    ).toEqual(['apply', '--format', 'text', '--pr', '12', '--provider', 'neon', '--provider', 'vercel', '--max-deletes', '5', '--yes']);
    expect(actionArgs({})).toEqual(['plan', '--format', 'text']);
    expect(actionArgs({ 'INPUT_REAP-OPEN': 'true' })).toEqual(['plan', '--format', 'text', '--reap-open']);
  });

  it('runs plan, writes outputs and the job summary, passes token inputs through', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'winnow-action-'));
    writeFileSync(join(dir, '.winnow.yml'), CONFIG_YAML.replace(/providers:[\s\S]*/, "providers:\n  vercel:\n    project_id: prj_1\n    team_id: team_1\n"));
    const outFile = join(dir, 'out');
    const sumFile = join(dir, 'summary');
    writeFileSync(outFile, '');
    writeFileSync(sumFile, '');
    // The fixtures are dated: on the real clock their previews age past the TTL.
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    const m = world();
    vi.stubGlobal('fetch', m.fetch);
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const code = await main({
      GITHUB_WORKSPACE: dir,
      GITHUB_OUTPUT: outFile,
      GITHUB_STEP_SUMMARY: sumFile,
      'INPUT_GITHUB-TOKEN': 'gh-test',
      'INPUT_VERCEL-TOKEN': 'vc-from-input',
    });
    expect(code).toBe(0);
    expect(m.calls.find((c) => c.url.includes('vercel'))!.headers.authorization).toBe('Bearer vc-from-input');
    const outputs = readFileSync(outFile, 'utf8');
    expect(outputs).toMatch(/orphans<<ghadelim_[\w-]+\n1\n/);
    expect(outputs).toMatch(/to-delete<<ghadelim_[\w-]+\n1\n/);
    expect(outputs).toMatch(/provider-errors<<ghadelim_[\w-]+\n0\n/);
    expect(readFileSync(sumFile, 'utf8')).toContain(`### ${BRAND.displayName} plan`);
  });

  it('the global fetch guard is in place (no test reaches the network)', async () => {
    await expect(fetch('https://api.github.com/')).rejects.toThrow(/test tried to reach the network/);
  });
});
