// The escaping helpers are copied into each product (they stay standalone and bundle on their own).
// A fix in one copy must land in the other: they have to stay byte-identical.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mdCell, mdCode, mdText } from '../winnow/src/markdown.js';

const ROOT = join(import.meta.dirname, '..');

describe('copied helpers', () => {
  it('winnow/src/markdown.ts and tollbook/src/markdown.ts are identical', () => {
    expect(readFileSync(join(ROOT, 'tollbook/src/markdown.ts'), 'utf8')).toBe(readFileSync(join(ROOT, 'winnow/src/markdown.ts'), 'utf8'));
  });

  it('winnow/src/git.ts and tollbook/src/git.ts are identical (the npm package uses the tollbook copy)', () => {
    expect(readFileSync(join(ROOT, 'tollbook/src/git.ts'), 'utf8')).toBe(readFileSync(join(ROOT, 'winnow/src/git.ts'), 'utf8'));
  });

  it('winnow/src/hosts.ts and tollbook/src/hosts.ts are identical, and so are their http.ts', () => {
    for (const f of ['hosts.ts', 'http.ts']) expect(readFileSync(join(ROOT, 'tollbook/src', f), 'utf8'), f).toBe(readFileSync(join(ROOT, 'winnow/src', f), 'utf8'));
  });

  it('the copy behaves like the original: no HTML comments, no mentions, no table breaks', () => {
    expect(mdText('<!-- x --> @org/team | [a](b)')).toBe('&lt;\\!-- x --&gt; @\u200Borg/team \\| \\[a\\]\\(b\\)');
    expect(mdCode('a`b')).toBe('``a`b``');
    expect(mdCell('`a|b`')).toBe('`a\\|b`');
  });
});
