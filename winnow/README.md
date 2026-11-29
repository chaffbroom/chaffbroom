# Chaffbroom Winnow

Finds and deletes orphaned preview environments across Neon, Supabase, Vercel, Fly.io, Railway
and Cloudflare, based on the state of the pull request each one belongs to and its age.
Library, CLI and GitHub Action; it also runs in GitLab CI and Bitbucket Pipelines, where PR state
is merge request state (GitLab) or pull request state (Bitbucket): [GitLab](../gitlab/README.md),
[Bitbucket](../bitbucket/README.md). **Free & source available** under FSL-1.1-ALv2 ([LICENSE](../LICENSE)):
no key, no plan gate. Use it from your coding agent: [`prompts/winnow.md`](../prompts/winnow.md).

What you pay, to others and not to us: the GitHub Actions minutes of the sweep job (free on
public repositories, billed by GitHub on private ones). Winnow calls each provider's API with
your token; none of the listed providers charges for those calls.

## What counts as an orphan

| Reason | Meaning | Deleted by `apply`? |
| --- | --- | --- |
| `pr-merged` | Mapped PR is merged (after `grace_after_close`) | yes |
| `pr-closed` | Mapped PR is closed without merge (after `grace_after_close`) | yes |
| `pr-missing` | An explicit PR **number** was looked up (`GET /repos/{o}/{r}/pulls/{n}`) and GitHub answered 404, **and** the token was proven first in the run to read the repository (`GET /repos/{o}/{r}` returned 200) **and its PRs** (`GET /repos/{o}/{r}/pulls?state=all&per_page=1` returned at least one PR) | yes |
| `ttl-expired` | Older than the provider's `ttl` | yes, **except** when the PR is still open (or its state is unknown): then only with `reap_open: true`; and never for an unmapped resource without `reap_unmapped: true` |
| `no-pr-mapping` | No PR number or branch could be found, **or** a branch has no PR of its own (a miss is not proof: fork PRs, a token without repo access, search limits, API errors), **or** the branch's last PR closed before the preview was made (a reused or long-lived branch) | **only with `reap_unmapped: true`**, whatever its age |

**TTL and open PRs:** a TTL never deletes a preview whose PR is
open. Such a preview is listed with `ttl-expired` and the note `PR #N is open; TTL does not
delete open-PR previews (set reap_open: true)`. The same holds when the preview maps to a PR
but GitHub could not be asked (no `github.repo`): the PR may be open, so it is kept. Set
`reap_open: true` (in `defaults:` or per provider), pass `--reap-open`, or set the Action input
`reap-open: true` to let TTL delete them. The merged / closed / missing-PR rules are unchanged
and ignore `reap_open`.

**Unmapped resources are never deleted by default** (since 0.5.0). A resource with no PR (a Neon
branch someone made by hand, a Fly app's base machine, a Vercel CLI preview) is listed with
`no-pr-mapping` and kept, however old, unless `reap_unmapped: true` is set (per provider or in
`defaults:`). Before 0.5.0 a TTL alone deleted such resources, although the example config said
they were "listed, not deleted"; `reap_open` no longer deletes them either.

**Reused and long-lived branches.** A PR found through the preview's branch decides only when
it is that preview's PR: an open PR of the branch always wins (it is asked for on its own, so no
number of closed PRs can hide it), and a closed or merged PR counts only when the preview was made
before it closed (5 minutes of slack for clocks). A preview made after the branch's last PR
merged (`develop` after a release PR, a branch name used again) is unmapped, so it is kept.
**`protected_branches:`** lists long-lived branches whose previews are never reaped (by git
branch or by name, `*` matches anything); left out it is `main`, `master`, `trunk`, `develop`,
`development`, `dev`, `next`, `staging`, `stage`, `production`, `prod`, `release/*` and
`releases/*`. The repository's **default branch** (from the host's API) is always protected.

Protected resources are never touched: Neon default/primary/protected branches, Supabase default
and persistent branches, Vercel production/custom-environment deployments, Railway `production`,
the latest Worker version, the default branch and `protected_branches`, and any name or branch
listed under `protect:` (exact). A preview whose provider names another repository (Vercel
`githubOrg`/`githubRepo`) is never judged by this repository's PRs.

**Fail closed.** Only a 404 on an explicit PR number (with verified repo access, and a PR list
the token can read) means a PR is missing; without that proof the PR state is unknown and the
preview is kept (a public GitLab project whose MRs are members-only answers 404 for every MR to
an outsider). A branch with no PR found is `no-pr-mapping`, never `pr-missing`. Any other error on a PR
lookup (5xx, 429, network) keeps the preview with the note `PR lookup failed`. If the token cannot
read the repo (`GET /repos/{o}/{r}` is 401/403/404), PR state is *unverified*: no preview is
classified `pr-merged`, `pr-closed` or `pr-missing`, all mapped previews are kept, and the report
carries one note saying so. Fork PRs (head `owner:branch`): the branch lookup also tries
`head=<owner>:<branch>` when the provider names the head owner (Vercel `githubCommitOrg`);
otherwise only the explicit-number path can find them, and a miss is kept.

PR mapping, in order: a PR number the provider records (Supabase `pr_number`, Vercel
`meta.githubPrId`, Fly machine metadata) → the git branch (provider-recorded, or pulled from the
name with `branch_pattern`), looked up with `GET /repos/{o}/{r}/pulls?head=owner:branch&state=all`
→ `pr_pattern` on the name / branch / label (default matches `pr-123`, `pr123`, `pr_123`,
`pull/123`).

## Deletion safety

- **Names never pick what is deleted.** Every delete call uses the id the provider's own list
  API returned (Neon branch id, Supabase branch ref, Vercel `uid`, Fly app name / machine id,
  Railway environment id, Pages deployment id), URL-encoded as one path segment or sent as a
  GraphQL variable. Branch names, deployment URLs, labels and annotations only choose a PR.
- **The branch is authoritative.** When a preview has a branch, the PR is looked up by that
  branch; a number in the name (`revert-pr-102`) only counts if that PR's head *is* the branch.
  So a branch name cannot point an open PR's preview at another, merged PR, and PR #102's
  on-close run never sweeps up a preview whose branch merely mentions 102.
- `plan` is the default; `apply` needs `--yes`; `--max-deletes` caps a run; protected resources
  are never listed as deletable; Cloudflare Workers versions are never deleted.
- **Untrusted text is escaped.** Resource names, branches and provider error text go through
  `src/markdown.ts` in the job summary: no HTML, no Markdown, no
  `@mentions`, no extra table cells. The text log keeps each row on one line, so a hostile name
  cannot start a line with a `::workflow-command::`.

## Providers

API endpoints were checked against each provider's public reference on 2026-10-27 (`src/endpoints.ts`).

| Provider | Lists | Deletes | Status |
| --- | --- | --- | --- |
| Neon | `GET /projects/{id}/branches` (cursor) | `DELETE /projects/{id}/branches/{branch_id}` | implemented |
| Supabase | `GET /v1/projects/{ref}/branches` | `DELETE /v1/branches/{branch_ref}` | implemented |
| Vercel | `GET /v7/deployments` (until-pagination) | `DELETE /v13/deployments/{id}` | implemented |
| Fly.io apps | `GET /v1/apps?org_slug=` + machines for age | `DELETE /v1/apps/{name}?force=true` | implemented |
| Fly.io machines | `GET /v1/apps/{app}/machines` | `DELETE /v1/apps/{app}/machines/{id}?force=true` | implemented |
| Railway | GraphQL `environments(projectId, isEphemeral: true)` | GraphQL `environmentDelete(id)` | implemented |
| Cloudflare Pages | `GET .../pages/projects/{p}/deployments?env=preview` | `DELETE .../deployments/{id}?force=true` | implemented |
| Cloudflare Workers versions | `GET .../workers/scripts/{s}/versions` | none documented | **report-only stub** |
| GitLab environments (review apps) | `GET /projects/:id/environments?states=available` + each environment's last deployment | `POST /projects/:id/environments/:id/stop` (runs `on_stop`) | implemented |
| Netlify, Render deploy previews | | | coming soon |
| GitHub deployment environments, Bitbucket Deployments | | | coming soon |

Notes:

- **Fly apps** have no `created_at` in the API, so age is the oldest machine's `created_at`.
  `app_pattern` is required so production apps can never be in scope.
- **Railway** PR environments are matched by **name** (`pr_pattern`). **Unverified:** Railway's
  docs do not say how PR environments are named, and no real payload has been checked; the
  default pattern expects the PR number in the name (e.g. `shop-pr-123`). Run `plan` and check the
  `pr` column before the first `apply`; set `pr_pattern` if the names differ. Project tokens use
  the `Project-Access-Token` header (`token_kind: project`).
- **Cloudflare Pages**: `force=true` is needed to delete a preview deployment that still holds a
  branch alias.
- **GitLab environments** (`gitlab_environments`): environments whose name matches
  `name_pattern` (default `^review/`), never the production or staging tier, mapped to their MR
  by the last deployment's ref (`refs/merge-requests/<iid>/head` from an MR pipeline, else the
  branch). "Delete" is GitLab's stop, which runs the `on_stop` job; the environment record
  stays. GitLab itself stops an MR pipeline's environments when the MR is merged or closed (seen
  on gitlab.com); Winnow sweeps the ones it leaves: branch-pipeline review apps of merged or
  closed MRs, failed stops, and anything past its TTL. Needs `GITLAB_TOKEN` with `api`.
- **Cloudflare Workers**: Cloudflare documents no API to delete a Worker version or a version
  alias (it keeps the newest 1000 aliases). Versions are listed with their reasons but marked
  `report-only`; `apply` never calls delete. They stay in the report on purpose: it still shows
  which versions are stale, and a delete is a one-line change if Cloudflare ever documents one.
  PR mapping reads the `workers/tag` annotation set by
  `wrangler versions upload --tag pr-123` (annotations are not on the list reference page, so this
  is best-effort).

## Config: `.winnow.yml`

See [`examples/.winnow.yml`](examples/.winnow.yml). Every provider block accepts `ttl`,
`grace_after_close`, `reap_unmapped`, `pr_pattern`, `branch_pattern`, `enabled` and `token_env`;
`reap_open` and `defaults:` sets them for all providers. Durations: `90m`, `36h`, `7d`, `2w`, `never`.
Top level: `protect:` (exact names or branches) and `protected_branches:` (globs).

**Booleans are strict.** `enabled`, `reap_unmapped`, `reap_open` and Railway's `ephemeral_only`
take `true` or `false`, unquoted. `"false"`, `no`, `off`, `yes` or `1` are a config error (exit
2): YAML 1.2 reads `no` and `off` as strings, which used to count as true.

**`token_env`** names the environment variable a provider's token is read from. It must be an
upper-case name that names the provider and ends in `TOKEN` or `KEY` (`NEON_API_KEY`,
`PREVIEW_VERCEL_TOKEN`, `WINNOW_GITLAB_TOKEN`), so a config file cannot send another secret of the
job to a provider's API.

The repository is `github.repo`, or `gitlab.project`, or `bitbucket.repo`: one of them. Left
out, it comes from the CI (`GITHUB_REPOSITORY`; `CI_PROJECT_PATH` on `CI_SERVER_URL`;
`BITBUCKET_REPO_FULL_NAME`), else the clone's origin. A self-managed GitLab comes from the
environment (`CI_SERVER_URL` in GitLab CI, else `GITLAB_URL`); `gitlab.url` (and
`gitlab_environments.url`) in the file may only repeat it or name gitlab.com, so the file can
never send the GitLab token to a host of its choosing.

Tokens come from the environment: `GITHUB_TOKEN` (GitLab: `GITLAB_TOKEN`; Bitbucket:
`BITBUCKET_TOKEN`), `NEON_API_KEY`, `SUPABASE_ACCESS_TOKEN`, `VERCEL_TOKEN`, `FLY_API_TOKEN`,
`RAILWAY_TOKEN`, `CLOUDFLARE_API_TOKEN`.

### Provider tokens

Give Winnow the least access that lets it list and delete previews, and keep the tokens where only
the default branch's runs can read them (GitHub: secrets of the `winnow` environment; GitLab:
protected variables; Bitbucket: deployment variables). Anyone who can change the workflow or
`.winnow.yml` on a branch that gets them can use them.

| Token | Least access |
| --- | --- |
| `GITHUB_TOKEN` | the workflow's own token, `contents: read` and `pull-requests: read` (a fine-grained token: Pull requests: read on the one repository) |
| `GITLAB_TOKEN` (`WINNOW_GITLAB_TOKEN`) | a project access token, Reporter, `read_api`; Developer and `api` only for `gitlab_environments` |
| `BITBUCKET_TOKEN` (`WINNOW_BITBUCKET_TOKEN`) | a repository access token, Pull requests: Read. Not an Atlassian API token: it acts as your account everywhere |
| `NEON_API_KEY` | a project-scoped organization API key for the one project (not a personal key, which reaches every project of the account) |
| `SUPABASE_ACCESS_TOKEN` | Supabase has only account-wide personal tokens: create it on a separate account that is a Developer member of that one organization |
| `VERCEL_TOKEN` | a token scoped to the one team, with an expiry |
| `FLY_API_TOKEN` | `mode: machines`: a deploy token of the one app (`fly tokens create deploy -a <app>`); `mode: apps`: an org token of a separate organization that holds only previews |
| `RAILWAY_TOKEN` | a workspace (team) token, not an account token; a project token (`token_kind: project`) where `plan` lists your PR environments with it |
| `CLOUDFLARE_API_TOKEN` | a custom API token on the one account: Cloudflare Pages: Edit (Workers versions: Workers Scripts: Read) |

## CLI

`npx chaffbroom winnow <command>` (the npm package `chaffbroom`, Node 20+), or
`node dist/cli.js <command>` from a clone.

```sh
npx chaffbroom winnow plan                      # list orphans, change nothing
npx chaffbroom winnow plan --show-kept -f json  # everything, machine-readable
npx chaffbroom winnow apply --yes               # delete what plan marked "delete"
npx chaffbroom winnow apply --yes --pr 123      # only this PR's previews (skips the close grace)
npx chaffbroom winnow plan --fail-on-orphans    # exit 1 if anything is deletable
```

Exit codes: 0 ok, 1 provider/delete errors (or orphans with `--fail-on-orphans`), 2 usage or config error.
The repository is `github.repo`, else `$GITHUB_REPOSITORY`, else the github.com `origin` of the
clone you run it in. With `--format json`, an error is one JSON object on stdout too:
`{"error": {"kind": "usage" | "config" | "error", "message": "..."}, "code": 2}`.
A provider whose token is missing, or that fails to list, is a **per-provider error**: it is
reported (`error: vercel: environment variable VERCEL_TOKEN is not set (vercel skipped; the other
providers still ran)`), every other provider still runs (and `apply` still deletes their orphans),
and the exit code is 1 to show the partial failure. Other config mistakes (unknown provider, a
missing `project_id`) stop the run with exit 2. `--max-deletes N` caps a run; N must be a whole
number (`5O` or `-1` is a usage error, exit 2, where it used to mean no cap).

## GitHub Action

```yaml
- uses: chaffbroom/winnow@<commit SHA of a release> # v0.x.y   (the GitHub Marketplace repo)
```

Pin the full commit of a release tag ([tags](https://github.com/chaffbroom/winnow/tags)), as
`npx chaffbroom init` does, so a moved tag cannot change what runs. `@v0` instead takes every
0.x release as it comes out. `uses: chaffbroom/chaffbroom/winnow@v0` (this folder of the source
repo) runs the same code. Workflows run only once they are on your default branch.
`npx chaffbroom init` writes a workflow that starts in plan mode. By hand:
[`examples/workflows/winnow.yml`](examples/workflows/winnow.yml), the same workflow: a nightly
sweep, plus a run on `pull_request_target: closed` for only that PR's previews, in plan mode until
you set `WINNOW_MODE: apply`. The close run uses `pull_request_target`, so the workflow and
`.winnow.yml` are the default branch's (the checkout names it), never the PR's: a PR cannot change
the mode, `protect:` or the rules and then close itself. The provider tokens are secrets of the
environment `winnow`, limited to the default branch (`init` prints the `gh api` and
`gh secret set --env winnow` lines), so a workflow on any other branch gets none of them. Before
0.5.0 the example ran on `pull_request: closed` with repository secrets: move the secrets into
the environment and update the workflow. The job summary
always gets the markdown table; outputs are `orphans`, `to-delete`, `deleted`, `failed`,
`provider-errors`. Inputs include `reap-open` (default `false`).
`dist/index.js` is the bundled entry (`runs.using: node24`; Node 20 was removed from runners
on 2026-09-23).

## Library

The library is not published to npm. Build it from a clone of this repository and import it by path:

```sh
git clone --depth 1 https://github.com/chaffbroom/chaffbroom .chaffbroom
cd .chaffbroom && npm ci && npm run build:lib -w winnow
```

```ts
import { loadConfig, plan, apply, render } from './.chaffbroom/winnow/lib/index.js';
const p = await plan({ config: await loadConfig('.winnow.yml'), fetch });
console.log(render(p, 'markdown'));
await apply(p, { yes: true });
```

`plan` takes an injectable `fetch` and `providerInstances`, which is how the tests run with no network.

## Develop

From the suite root: `npm install && npm run all`.
