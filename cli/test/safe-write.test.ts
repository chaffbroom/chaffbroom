import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { init } from '../src/init.js';
import { inspect, safeWrite, UnsafePathError } from '../src/safe-write.js';

const fresh = () => {
  const root = mkdtempSync(join(tmpdir(), 'cb-safe-'));
  const repo = join(root, 'repo');
  const outside = join(root, 'outside');
  mkdirSync(repo);
  mkdirSync(join(repo, '.git'));
  mkdirSync(outside);
  return { repo, outside };
};

describe('safeWrite never writes through a symlink or outside the repo', () => {
  it('writes a normal new file and creates plain parent directories', () => {
    const { repo } = fresh();
    safeWrite(repo, '.github/workflows/a.yml', 'x', false);
    expect(readFileSync(join(repo, '.github/workflows/a.yml'), 'utf8')).toBe('x');
    expect(inspect(repo, '.github/workflows/a.yml')).toBe('file');
  });

  it('refuses a symlinked .github directory and writes nothing outside', () => {
    const { repo, outside } = fresh();
    symlinkSync(outside, join(repo, '.github'));
    expect(inspect(repo, '.github/workflows/a.yml')).toBe('unsafe');
    expect(() => safeWrite(repo, '.github/workflows/a.yml', 'x', false)).toThrow(UnsafePathError);
    expect(existsSync(join(outside, 'workflows'))).toBe(false);
  });

  it('refuses a symlinked workflow file, also with overwrite', () => {
    const { repo, outside } = fresh();
    mkdirSync(join(repo, '.github/workflows'), { recursive: true });
    writeFileSync(join(outside, 'victim'), 'keep me');
    symlinkSync(join(outside, 'victim'), join(repo, '.github/workflows/a.yml'));
    expect(inspect(repo, '.github/workflows/a.yml')).toBe('unsafe');
    expect(() => safeWrite(repo, '.github/workflows/a.yml', 'x', true)).toThrow(UnsafePathError);
    expect(readFileSync(join(outside, 'victim'), 'utf8')).toBe('keep me');
  });

  it('refuses a dangling symlink', () => {
    const { repo, outside } = fresh();
    mkdirSync(join(repo, '.github/workflows'), { recursive: true });
    symlinkSync(join(outside, 'nope'), join(repo, '.github/workflows/a.yml'));
    expect(inspect(repo, '.github/workflows/a.yml')).toBe('unsafe');
    expect(() => safeWrite(repo, '.github/workflows/a.yml', 'x', false)).toThrow();
    expect(existsSync(join(outside, 'nope'))).toBe(false);
  });

  it('refuses absolute and parent paths', () => {
    const { repo } = fresh();
    for (const p of ['/etc/x', '../x', 'a/../../x']) expect(() => safeWrite(repo, p, 'x', false)).toThrow(UnsafePathError);
  });

  it('init --yes in a repo with a symlinked .github refuses, exits 1 and writes nothing outside', async () => {
    const { repo, outside } = fresh();
    symlinkSync(outside, join(repo, '.github'));
    const out: string[] = [];
    const err: string[] = [];
    const code = await init(['--yes', '--dir', repo], { stdout: (s) => out.push(s), stderr: (s) => err.push(s) });
    expect(code).toBe(1);
    expect(err.join('\n')).toMatch(/refusing to write through a symlink/);
    expect(existsSync(join(outside, 'workflows'))).toBe(false);
  });
});
