// The one command: init, and the products' CLIs with exactly their own flags.
import { describe, expect, it } from 'vitest';
import { HELP as TOLLBOOK_HELP } from '../../tollbook/src/run.js';
import { HELP as WINNOW_HELP } from '../../winnow/src/run.js';
import { BRAND } from '../src/brand.js';
import { HELP, main, nodeTooOld } from '../src/main.js';

async function run(...argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, { stdout: (s) => out.push(s), stderr: (s) => err.push(s) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

describe('chaffbroom', () => {
  it('--version and -v print the package version', async () => {
    for (const flag of ['--version', '-v']) expect(await run(flag)).toEqual({ code: 0, out: BRAND.version, err: '' });
  });

  it('--help, -h and no command print the help, which names every command', async () => {
    for (const argv of [['--help'], ['-h'], []]) {
      const r = await run(...argv);
      expect(r.code).toBe(0);
      expect(r.out).toBe(HELP);
    }
    for (const c of ['init', 'winnow plan|apply', 'tollbook pr|weekly|billing|prices']) expect(HELP).toContain(`${BRAND.bin} ${c}`);
    // It names the three hosts, not GitHub alone.
    for (const host of ['GitHub', 'GitLab', 'Bitbucket']) expect(HELP).toContain(host);
    expect(HELP).not.toMatch(/write the GitHub workflows|calls only GitHub/);
  });

  it('winnow and tollbook hand over to the products\' CLIs, flags and all', async () => {
    expect((await run('winnow', '--help')).out).toBe(WINNOW_HELP);
    expect((await run('tollbook', '--help')).out).toBe(TOLLBOOK_HELP);
    const prices = await run('tollbook', 'prices', '--format', 'json');
    expect(prices.code).toBe(0);
    expect(prices.out).toContain('actions_linux');
    expect(() => JSON.parse(prices.out)).not.toThrow();
    const bad = await run('winnow', 'plan', '--no-such-flag');
    expect(bad.code).toBe(2);
  });

  it('an unknown command is a usage error', async () => {
    const r = await run('reap');
    expect(r.code).toBe(2);
    expect(r.err).toContain('unknown command "reap"');
  });

  it('refuses Node older than 20', () => {
    expect(nodeTooOld('18.20.0')).toBe(true);
    expect(nodeTooOld('20.0.0')).toBe(false);
    expect(nodeTooOld('24.1.0')).toBe(false);
  });
});
