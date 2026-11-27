# Chaffbroom

Two small GitHub Actions for the cost and clutter that pull requests leave behind. Each is also
a CLI and a TypeScript library. Site: <https://chaffbroom.dev>.

| Dir | Product | One line |
| --- | --- | --- |
| [`winnow/`](winnow/) | Chaffbroom Winnow | Deletes preview environments (Neon, Supabase, Vercel, Fly.io, Railway, Cloudflare) whose PR is merged, closed or missing, or that are past their TTL. A TTL never deletes an open PR's preview unless `reap_open: true`. `plan` by default, `apply --yes` to delete. |
| [`tollbook/`](tollbook/) | Chaffbroom Tollbook | GitHub Actions cost per PR, including reruns and cancelled runs, as a sticky comment, a per-repo weekly summary and an optional budget gate. |

Both run on your own runner with your own tokens and send nothing anywhere. No account, no
license key.

## Quick start

Node 20+ and nothing else: each product's `dist/cli.js` is one bundled file, so a clone needs no
`npm install`. The packages are not on npm yet.

```sh
git clone --depth 1 https://github.com/chaffbroom/chaffbroom   # next to your repository
cd your-repo
cp ../chaffbroom/winnow/examples/.winnow.yml .     # keep only the providers you use
node ../chaffbroom/winnow/dist/cli.js plan          # lists orphans, deletes nothing
GITHUB_TOKEN=$(gh auth token) node ../chaffbroom/tollbook/dist/cli.js weekly --repo owner/name
```

Winnow reads each provider's token from the environment (`NEON_API_KEY`, `VERCEL_TOKEN`, ...);
a provider without one is skipped and reported, and the exit code is 1. Tollbook needs a
`GITHUB_TOKEN` that can read Actions. For CI, copy a workflow from
[`winnow/examples/workflows/`](winnow/examples/workflows/) or
[`tollbook/examples/workflows/`](tollbook/examples/workflows/); run Winnow in `plan` first.

**What you pay, to others, not to us:** the GitHub Actions minutes these jobs use (free on
public repositories; billed by GitHub on private ones; a Tollbook cost job is a minute or two on
`ubuntu-slim`). Provider and GitHub API calls are made with your tokens and count against your
own rate limits; none of the providers listed charges for them.

## Plans

- **Free & open source:** all of the code. Winnow, Tollbook, the CLIs and the libraries, with
  no key and no plan gate.
- **Enterprise:** the hosted parts, plus support. Today that is support. The hosted org-wide
  Tollbook report is Enterprise and not available yet ([design note](tollbook/docs/org-report.md)).
  Monthly subscription, priced per organization.
  Contact: chaffbroom@sivakoza.ai

## Use it from your coding agent

[`prompts/`](prompts/) has copy-paste prompts that turn each CLI into a skill or command for any
coding agent: [Winnow](prompts/winnow.md), [Tollbook](prompts/tollbook.md), and one that has
your agent [set Chaffbroom up and try it](prompts/setup.md). Agents working in this repository:
read [AGENTS.md](AGENTS.md).

## Licence

The code is under the [Functional Source License, Version 1.1, ALv2 Future License
(FSL-1.1-ALv2)](LICENSE). In plain words:

- You may use, copy, modify and run it, including in your company and for your clients' systems.
- You may not sell it or offer it, or a substitute for it, as a competing product or service.
- Every release becomes Apache-2.0 two years after it is published.
- Contributions are welcome.

The [LICENSE](LICENSE) file is what applies; this list is not legal advice. Chaffbroom was
MIT-licensed while it was unreleased; no version was published under MIT, so every release,
from 0.2.0 on, is under FSL-1.1-ALv2. Third-party code: [LICENSES.md](LICENSES.md).

## Layout

- npm workspaces at this root; one toolchain: TypeScript 5.9.3, @types/node 22, Vitest 5,
  esbuild 0.28.
- [`brand.json`](brand.json) holds every name, the org and the URLs. `npm run brand:sync`
  rewrites each product's `src/brand.ts`, `action.yml`, example `uses:` refs, `package.json` and
  one-line `LICENSE` pointer; `npm run brand:check` and `test/brand.test.ts` fail on drift or on
  a brand literal in `src/` outside `brand.ts`. A rename is one edit plus a sync (prose in
  READMEs and docs is not rewritten: grep for the old value).
- `dist/` holds each product's bundled CLI and Action entry and is committed; `lib/` (tsc
  output for library consumers) is gitignored.
- Every product test runs with a global `fetch` that throws (`test/setup.ts`), so no test can
  reach a real provider or GitHub API.

## Checks

```
npm install
npm run all            # brand:check, typecheck, tests (both products + suite), build
npm run lint:actions   # actionlint on the example workflows
```

The suite tests include an actionlint smoke (`test/actionlint.test.ts`): both `action.yml`
files, a workflow that sets every input and reads every output, and the example workflows
(rewritten to `uses: ./winnow` / `./tollbook`) are linted inside a throwaway git repo, because
actionlint silently skips local actions that are not at the git root. A negative control
proves the action metadata was really read.

Requirements: Node 20+. The Actions use `runs.using: node24` (GitHub removed Node 20 from
runners on 2026-09-23). Third-party actions in the examples are pinned to full commit SHAs.
