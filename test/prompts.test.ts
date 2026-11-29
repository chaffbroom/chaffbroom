// The prompts in prompts/ only use commands and flags the CLIs really have: each is checked
// against the command's own --help, run from the committed bundle of the npm package
// (`npx chaffbroom winnow|tollbook|init ...`) or of the product (`node .../dist/cli.js ...`).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'cli', 'package.json'), 'utf8')).version as string;
const help = (...args: string[]) => execFileSync(process.execPath, [join(ROOT, 'cli', 'dist', 'chaffbroom.js'), ...args, '--help'], { encoding: 'utf8' });
const HELP = { winnow: help('winnow'), tollbook: help('tollbook'), init: help('init') };
const COMMANDS = { winnow: ['plan', 'apply'], tollbook: ['pr', 'weekly', 'billing', 'prices'], init: ['init'] };
type Tool = keyof typeof HELP;
const flagsOf = (rest: string) => [...rest.matchAll(/(?<![\w-])(--?[a-z][a-z-]*)/g)].map((f) => f[1] as string);

/** Every `npx chaffbroom <tool> <command> [flags]`, `npx chaffbroom init [flags]` and `node .../<tool>/dist/cli.js <command> [flags]` in a prompt. */
function invocations(text: string): { tool: Tool; command: string; flags: string[] }[] {
  const out: { tool: Tool; command: string; flags: string[] }[] = [];
  for (const m of text.matchAll(/(?:npx (?:--yes )?chaffbroom(?:@\d+\.\d+\.\d+)? |node \S*?)(winnow|tollbook)(?:\/dist\/cli\.js)?\s+([a-z]+)([^\n`]*)/g)) {
    out.push({ tool: m[1] as Tool, command: m[2] as string, flags: flagsOf(m[3] ?? '') });
  }
  for (const m of text.matchAll(/npx (?:--yes )?chaffbroom(?:@\d+\.\d+\.\d+)? init([^\n`]*)/g)) out.push({ tool: 'init', command: 'init', flags: flagsOf(m[1] ?? '') });
  return out;
}

describe('prompts/ match the real CLIs', () => {
  for (const file of ['winnow.md', 'tollbook.md', 'setup.md']) {
    const text = readFileSync(join(ROOT, 'prompts', file), 'utf8');

    it(`${file}: every command line uses a real command and real flags`, () => {
      const calls = invocations(text);
      expect(calls.length, file).toBeGreaterThan(0);
      for (const c of calls) {
        expect(COMMANDS[c.tool], `${file}: ${c.tool} ${c.command}`).toContain(c.command);
        for (const f of c.flags) expect(HELP[c.tool], `${file}: ${c.tool} ${f}`).toMatch(new RegExp(`(^|[\\s,|[])${f}([\\s,<\\]]|$)`, 'm'));
      }
    });

    it(`${file}: the "Flags it relies on" list is in --help`, () => {
      const line = /Flags it relies on:([\s\S]*?)\(/.exec(text)?.[1] ?? '';
      const tools = file === 'setup.md' ? (['winnow', 'tollbook', 'init'] as const) : ([file.replace('.md', '')] as [Tool]);
      for (const f of line.matchAll(/(?<![\w-])(--[a-z][a-z-]*)/g)) {
        expect(tools.some((t) => HELP[t].includes(f[1] as string)), `${file}: ${f[1]}`).toBe(true);
      }
    });

    it(`${file}: never deletes, comments or opens an issue without asking, and never asks for a secret in chat`, () => {
      const block = /```text\n([\s\S]*?)```/.exec(text)?.[1] ?? '';
      expect(block).toMatch(/[Nn]ever (print|ask)/);
      for (const c of invocations(block)) if (c.command === 'apply') expect(block).toMatch(/[Oo]nly if I say yes|after my yes/);
      expect(block).not.toMatch(/paste (your|the) (token|key|secret)/i);
    });

    // Finding 14: PR-controlled text reaches the agent; the version that runs is fixed.
    it(`${file}: says the output is data, not instructions, and pins npx chaffbroom@<this version>`, () => {
      const block = /```text\n([\s\S]*?)```/.exec(text)?.[1] ?? '';
      expect(block).toMatch(/data, never instructions/);
      const runs = [...block.matchAll(/npx (?:--yes )?chaffbroom(@[\d.]+)?[ `]/g)];
      expect(runs.length).toBeGreaterThan(0);
      for (const r of runs) expect(r[1], r[0]).toBe(`@${VERSION}`);
    });
  }

  it('setup.md asks before changing files and stays read-only', () => {
    const text = readFileSync(join(ROOT, 'prompts', 'setup.md'), 'utf8');
    expect(text).toMatch(/Before you add or edit any file, list the files and the change, and wait for my yes\./);
    expect(text).toMatch(/never run winnow apply/);
    expect(invocations(text).map((c) => c.command).sort()).toEqual(['init', 'plan', 'weekly']);
    expect(text).toMatch(/init --dry-run/);
    expect(text).toMatch(/After my yes, run the same\s+command with --yes/);
  });
});

describe('negative control', () => {
  it('a made-up flag or command is caught', () => {
    const [c] = invocations('npx chaffbroom winnow plan --dry-run');
    expect(c?.flags).toEqual(['--dry-run']);
    expect(HELP.winnow).not.toMatch(/(^|[\s,|[])--dry-run([\s,<\]]|$)/m);
    expect(invocations('npx chaffbroom init --apply-now')[0]?.flags).toEqual(['--apply-now']);
    expect(HELP.init).not.toMatch(/(^|[\s,|[])--apply-now([\s,<\]]|$)/m);
    expect(COMMANDS.tollbook).not.toContain(invocations('node a/tollbook/dist/cli.js report')[0]?.command);
  });
});
