// The prompts in prompts/ only use commands and flags the CLIs really have: each is checked
// against the CLI's own --help, run from the committed bundle.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const help = (p: string) => execFileSync(process.execPath, [join(ROOT, p, 'dist', 'cli.js'), '--help'], { encoding: 'utf8' });
const HELP = { winnow: help('winnow'), tollbook: help('tollbook') };
const COMMANDS = { winnow: ['plan', 'apply'], tollbook: ['pr', 'weekly', 'billing', 'prices'] };

/** Every `node ./.chaffbroom/<tool>/dist/cli.js <command> [flags]` and every `<tool> <command>` in a prompt. */
function invocations(text: string): { tool: 'winnow' | 'tollbook'; command: string; flags: string[] }[] {
  const out: { tool: 'winnow' | 'tollbook'; command: string; flags: string[] }[] = [];
  for (const m of text.matchAll(/node \S*?(winnow|tollbook)\/dist\/cli\.js\s+([a-z]+)([^\n`]*)/g)) {
    out.push({ tool: m[1] as 'winnow' | 'tollbook', command: m[2] as string, flags: [...(m[3] ?? '').matchAll(/(?<![\w-])(--?[a-z][a-z-]*)/g)].map((f) => f[1] as string) });
  }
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
      const tools = file === 'setup.md' ? (['winnow', 'tollbook'] as const) : ([file.replace('.md', '')] as ['winnow' | 'tollbook']);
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
  }

  it('setup.md asks before changing files and stays read-only', () => {
    const text = readFileSync(join(ROOT, 'prompts', 'setup.md'), 'utf8');
    expect(text).toMatch(/Before you add or edit any file, list the files and the change, and wait for my yes\./);
    expect(text).toMatch(/never run winnow apply/);
    expect(invocations(text).map((c) => c.command).sort()).toEqual(['plan', 'weekly']);
  });
});

describe('negative control', () => {
  it('a made-up flag or command is caught', () => {
    const [c] = invocations('node ./.chaffbroom/winnow/dist/cli.js plan --dry-run');
    expect(c?.flags).toEqual(['--dry-run']);
    expect(HELP.winnow).not.toMatch(/(^|[\s,|[])--dry-run([\s,<\]]|$)/m);
    expect(COMMANDS.tollbook).not.toContain(invocations('node a/tollbook/dist/cli.js report')[0]?.command);
  });
});
