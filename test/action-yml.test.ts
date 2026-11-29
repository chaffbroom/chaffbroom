/**
 * Every action.yml must load on GitHub, not only in the `yaml` package. v0.3.2 and v0.3.3 of
 * Tollbook failed at "Set up job" (`Unexpected value 'rerun waste (weekly)'`) because an
 * unquoted comma in a flow mapping split a description into a second key, which `yaml` accepts
 * and GitHub's action schema does not. scripts/check-action-yml.mjs reads the file strictly (no
 * flow collections, strict parse) and validates it against GitHub's action metadata schema
 * (vendored, no network). The Marketplace repo cut runs the same check.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkActionYml, checkActionYmlFile } from '../scripts/check-action-yml.mjs';

const ROOT = join(import.meta.dirname, '..');

describe('action.yml loads the way GitHub reads it', () => {
  it.each(['winnow', 'tollbook'])('%s/action.yml: block style, strict parse, GitHub action schema', (dir) => {
    expect(checkActionYmlFile(join(ROOT, dir, 'action.yml'), `${dir}/action.yml`)).toEqual([]);
  });

  it('fails on the tollbook/action.yml GitHub refused (v0.3.3)', () => {
    const errors = checkActionYml(readFileSync(join(ROOT, 'test', 'fixtures', 'tollbook-action-0.3.3.yml'), 'utf8'), 'old');
    expect(errors).toEqual(expect.arrayContaining([
      "old:50: 'rerun waste (weekly)' became a key of its own: an unquoted comma split a plain scalar; quote the value",
      "old:53: 'when created' became a key of its own: an unquoted comma split a plain scalar; quote the value",
      "old:50: schema: /outputs/waste-usd unexpected key 'rerun waste (weekly)'",
      "old:53: schema: /outputs/issue-url unexpected key 'when created'",
    ]));
  });

  it('refuses any flow collection, even one GitHub would read the same way', () => {
    const ok = 'name: x\ndescription: x\nruns:\n  using: node24\n  main: dist/index.js\n';
    expect(checkActionYml(ok)).toEqual([]);
    expect(checkActionYml(`${ok}outputs:\n  a: { description: "fine" }\n`)).toEqual(['action.yml:7: flow mapping { ... }; write it in block style (GitHub ends a plain scalar at a comma inside one)']);
    expect(checkActionYml(`${ok}inputs:\n  a:\n    description: x\n    default: [1, 2]\n`).join('\n')).toMatch(/flow sequence/);
  });

  it('refuses what the schema refuses and what a strict parse refuses', () => {
    const ok = 'name: x\ndescription: x\nruns:\n  using: node24\n  main: dist/index.js\n';
    expect(checkActionYml(`${ok}outputs:\n  a:\n    description: x\n    default: y\n`)).toEqual(["action.yml:9: schema: /outputs/a unexpected key 'default'"]);
    expect(checkActionYml(`${ok}outputs:\n  a:\n    description: x\n  a:\n    description: y\n`).join('\n')).toMatch(/YAML: .*unique/i);
    expect(checkActionYml('name: x\nruns:\n  using: node24\n  main: dist/index.js\n').join('\n')).toMatch(/description/);
  });
});
