# Licences

All of Chaffbroom's code is under one licence, the Functional Source License, Version 1.1, ALv2
Future License (FSL-1.1-ALv2): the root [LICENSE](LICENSE). Each release becomes Apache-2.0
two years after it is published.

| Path | What | Licence |
| --- | --- | --- |
| `winnow/` | Chaffbroom Winnow: deletes orphaned preview environments (GitHub Action, CLI, library) | FSL-1.1-ALv2 ([winnow/LICENSE](winnow/LICENSE) points to the root) |
| `tollbook/` | Chaffbroom Tollbook: Actions cost per PR as a sticky comment, a per-repo weekly summary and a budget gate (GitHub Action, CLI, library) | FSL-1.1-ALv2 ([tollbook/LICENSE](tollbook/LICENSE) points to the root) |
| `brand.json`, `scripts/`, `test/`, `prompts/` | Suite tooling and agent prompts | FSL-1.1-ALv2 |

Each product directory keeps a one-line `LICENSE` pointing to the root, so a directory copied on
its own still says how it is licensed. `scripts/sync-brand.mjs` writes those pointers from
`brand.json`.

Both products run on the customer's own GitHub runner with the customer's own tokens; neither
Action phones home. The hosted parts (Enterprise) are a separate service under their own
agreement, not part of this code.

## Third-party code

| Package | Licence | Where |
| --- | --- | --- |
| [`yaml`](https://github.com/eemeli/yaml) | ISC | inlined into `winnow/dist/*.js` and `tollbook/dist/*.js` |

`winnow/src/markdown.ts`, `tollbook/src/markdown.ts` and `tollbook/src/sticky.ts` are copied
from Mainfast (same rights holder).

Build and test tools (TypeScript, esbuild, Vitest, @types/node) are dev-only and are not
shipped. The example workflows reference `actions/checkout` (MIT, GitHub) by pinned commit; it
is not vendored.
