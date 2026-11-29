# Chaffbroom

Two small GitHub Actions for the cost and clutter that pull requests leave behind. Each is also
a CLI and a TypeScript library. Site: <https://chaffbroom.dev>.

| Dir | Product | One line |
| --- | --- | --- |
| [`winnow/`](winnow/) | Chaffbroom Winnow | Deletes preview environments (Neon, Supabase, Vercel, Fly.io, Railway, Cloudflare) whose PR is merged, closed or missing, or that are past their TTL. A TTL never deletes an open PR's preview unless `reap_open: true`. `plan` by default, `apply --yes` to delete. |
| [`tollbook/`](tollbook/) | Chaffbroom Tollbook | CI cost per PR, including reruns and cancelled runs, as a sticky comment, a per-repo weekly summary and an optional budget gate. |

Both run on GitHub Actions, GitLab CI ([`gitlab/`](gitlab/): CI/CD templates) and Bitbucket
Pipelines ([`bitbucket/`](bitbucket/): steps). On GitLab a PR is a merge request; Tollbook counts
GitLab compute minutes and Bitbucket build minutes and prices them at each one's published
price for extra minutes, an estimate of the margin (plan-included minutes are not deducted).

Both run on your own runner with your own tokens and send nothing anywhere. No account, no
license key.

## Quick start

In your repository, with Node 20+:

```sh
npx chaffbroom init           # shows the workflow files it would write; writes nothing
npx chaffbroom init --yes     # writes .winnow.yml and .github/workflows/{winnow,tollbook-pr,tollbook-weekly}.yml
```

`init` finds your preview providers (`vercel.json`, `fly.toml`, ...; or name them with
`--provider`) and the workflows that run on your pull requests. It never asks for a token: it
prints the `gh api` lines that create the environment `winnow` (usable only from the default
branch) and the `gh secret set --env winnow` lines for the provider tokens, and `gh` asks you for
each value.
Winnow starts in plan mode (it lists, it deletes nothing) until you set `WINNOW_MODE: apply`.
Tollbook needs no secret. Try both locally first:

```sh
npx chaffbroom winnow plan                                        # lists orphans, deletes nothing
GITHUB_TOKEN=$(gh auth token) npx chaffbroom tollbook weekly    # in a clone: the repo is its origin
```

Winnow reads each provider's token from the environment (`NEON_API_KEY`, `VERCEL_TOKEN`, ...);
a provider without one is skipped and reported, and the exit code is 1. Tollbook needs a
`GITHUB_TOKEN` that can read Actions. The npm package is one bundled file with no
dependencies ([`cli/`](cli/)); `npx chaffbroom winnow ...` and `npx chaffbroom tollbook ...`
take the same commands and flags as each product's CLI.

## GitLab and Bitbucket

```sh
npx chaffbroom init --platform gitlab      # .gitlab/chaffbroom.yml: includes of gitlab/templates at the release tag, checked by SHA-256
npx chaffbroom init --platform bitbucket   # bitbucket-pipelines.yml steps (printed to merge when you have one)
```

`init` picks the platform from the origin remote when you leave `--platform` out. The jobs run
`npx chaffbroom@<version>` with your own tokens: on GitLab, a Reporter project token for the MR
note and protected variables for Winnow and the providers; on Bitbucket, a repository access
token and deployment variables for Winnow. Details, limits and
what each number means: [gitlab/README.md](gitlab/README.md),
[bitbucket/README.md](bitbucket/README.md).

## GitHub Actions

```yaml
- uses: chaffbroom/winnow@<commit SHA of a release> # v0.x.y   (GitHub Marketplace: one Action per repository)
- uses: chaffbroom/tollbook@<commit SHA of a release> # v0.x.y
```

`npx chaffbroom init` writes these lines pinned to the full commit of the latest release, with
the version in a comment (the form Dependabot and Renovate update), so a moved tag cannot change
what runs in your CI. The commit of each release is on its tag in
[chaffbroom/winnow](https://github.com/chaffbroom/winnow/tags) and
[chaffbroom/tollbook](https://github.com/chaffbroom/tollbook/tags). If you would rather take
every 0.x release as it comes out, use `@v0` (`uses: chaffbroom/winnow@v0`), a tag that moves.
The same Actions also run from their folders here, as `uses: chaffbroom/chaffbroom/winnow@v0`
and `uses: chaffbroom/chaffbroom/tollbook@v0`; both run the same code. Workflows to copy by
hand: [`winnow/examples/workflows/`](winnow/examples/workflows/) and
[`tollbook/examples/workflows/`](tollbook/examples/workflows/). Winnow's starts in `plan`.

Nothing runs before the workflows are on your default branch: GitHub starts scheduled,
`workflow_run` and manually run workflows only from there. After the merge, the next pull request
gets the cost comment.

**What you pay, to others, not to us:** the GitHub Actions minutes these jobs use (free on
public repositories; billed by GitHub on private ones; a Tollbook cost job is a minute or two on
`ubuntu-slim`). Provider and GitHub API calls are made with your tokens and count against your
own rate limits; none of the providers listed charges for them.

## Plans

- **Free & source available:** all of the code, source available under FSL-1.1-ALv2:
  Winnow, Tollbook, the CLIs, the npm package and the libraries, with no key and no plan gate.
- **Enterprise:** the hosted parts, plus support. Today that is support and an org key for the
  hosted org-wide Tollbook report: keys are issued; the org report itself is not available yet
  ([design note](tollbook/docs/org-report.md)), and nothing in the free tools reads the key.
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
- [`brand.json`](brand.json) holds every name, the org, the URLs and the action refs.
  `npm run brand:sync` rewrites each product's `src/brand.ts`, `action.yml`, example `uses:`
  refs, `package.json` and one-line `LICENSE` pointer, and the npm package's `src/brand.ts`,
  `package.json` and workflow templates; `npm run brand:check` and `test/brand.test.ts` fail on drift or on
  a brand literal in `src/` outside `brand.ts`. A rename is one edit plus a sync (prose in
  READMEs and docs is not rewritten: grep for the old value).
- `dist/` holds each product's bundled CLI and Action entry, and the npm package's one-file
  bundle (`cli/dist/chaffbroom.js`), and is committed; `lib/` (tsc output for library
  consumers) is gitignored. `npm run check:bundles` fails when the package bundle is stale.
- [`cli/`](cli/) is the npm package `chaffbroom`: `init` plus both CLIs, built with esbuild into
  one file with no runtime dependencies. Releases: [RELEASING.md](RELEASING.md) and
  [`.github/workflows/release.yml`](.github/workflows/release.yml) (npm trusted publishing,
  provenance).
- Every product test runs with a global `fetch` that throws (`test/setup.ts`), so no test can
  reach a real provider or GitHub API.

## Checks

```
npm install
npm run all            # brand:check, typecheck, tests (both products + suite), build
npm run lint:actions   # actionlint on the example, init and release workflows
```

The suite tests include an actionlint smoke (`test/actionlint.test.ts`): both `action.yml`
files, a workflow that sets every input and reads every output, and the example workflows
(rewritten to `uses: ./winnow` / `./tollbook`) are linted inside a throwaway git repo, because
actionlint silently skips local actions that are not at the git root. A negative control
proves the action metadata was really read.

Requirements: Node 20+. The Actions use `runs.using: node24` (GitHub removed Node 20 from
runners on 2026-09-23). Third-party actions in the examples are pinned to full commit SHAs.
