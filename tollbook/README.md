# Chaffbroom Tollbook

What CI costs per pull request, including reruns and cancelled runs: GitHub Actions, and GitLab
CI ([gitlab/README.md](../gitlab/README.md): compute minutes per merge request) and Bitbucket
Pipelines ([bitbucket/README.md](../bitbucket/README.md): build minutes per pull request). It posts a
sticky PR comment, writes a weekly repo summary (top 5 most expensive workflows, rerun waste in
$), and can fail a PR that goes over a budget. Library, CLI and GitHub Action. Use it from your
coding agent:
[`prompts/tollbook.md`](../prompts/tollbook.md).

## Free and Enterprise

- **Free & source available** under FSL-1.1-ALv2 ([LICENSE](../LICENSE)): the PR comment, the budget
  gate and the per-repo weekly summary, with no key and no plan gate. They run on your runner
  with your token and send nothing anywhere.
- **Enterprise:** support, and later a hosted **org-wide** weekly report across repositories.
  Org keys for it are issued; the report itself is not available yet. Nothing in this tool
  calls it or needs a key. Monthly
  subscription, priced per organization. Contact: chaffbroom@sivakoza.ai
- Design note for the org report, including exactly what would leave the customer (aggregate
  counts and costs per repo/workflow; never logs): [`docs/org-report.md`](docs/org-report.md).

What you pay, to GitHub and not to us: the Actions minutes of the cost job (free on public
repositories; on private ones about a minute on `ubuntu-slim` per PR run, at the list price in
[Prices](#prices)). The API calls use your token's rate limit and cost nothing.

## Where the numbers come from

There is no per-PR billing data from GitHub, so cost is rebuilt from the Actions API
(checked 2026-10-27):

- `GET /repos/{o}/{r}/pulls/{n}`: head branch and head repo, and whether the repo is public.
- `GET /repos/{o}/{r}/actions/runs?branch=<head>`: runs whose `pull_requests` lists the PR, plus
  `pull_request*` runs from the PR's head repo with an empty `pull_requests` (fork PRs).
- `GET /repos/{o}/{r}/actions/runs/{id}/jobs?filter=all`: every job from every attempt, with
  `labels`, `runner_group_name`, `started_at`, `completed_at`, `run_attempt`, `conclusion`.
- `GET /repos/{o}/{r}/actions/caches?ref=refs/pull/{n}/merge`: cache entries, size and last use.
  The API does **not** expose cache hits or misses, and the comment says so.
- Weekly: `GET /repos/{o}/{r}/actions/runs?created=>=<date>`, and, only when some `pull_request`
  run there has an empty `pull_requests` (GitHub empties it once the PR is merged or its branch
  deleted), `GET /repos/{o}/{r}/pulls?state=all&sort=updated` to find its PR by head branch and
  head repo, the same rule as for one PR. Without `pull-requests: read` those PRs are left out
  with a warning.

Each job is billed at `ceil(minutes) × rate(SKU)`, where the SKU comes from the job's runner
labels. Every job lands in exactly one bucket:

| Bucket | Meaning | Waste? |
| --- | --- | --- |
| useful | final execution, passed | no |
| failed | final execution, failed or timed out | no (it is signal) |
| rerun | an execution that a later attempt of the same run redid | **yes** |
| cancelled | cancelled, e.g. by `concurrency: cancel-in-progress` | **yes** |
| skipped / in-progress | 0 minutes / not costed yet | - |

The **billing usage report** (`GET /organizations/{org}/settings/billing/usage`) exists, but it
only goes down to repository level (`repositoryName`, `sku`, `quantity`, `grossAmount`,
`netAmount`). It cannot split cost by PR or workflow. `tollbook billing --org X` shows it per repo
so you can check the estimates against GitHub's own numbers. It needs an org admin/billing token.
`GET .../runs/{id}/timing` is closing down and is not used.

## GitLab and Bitbucket

`npx chaffbroom tollbook mr` (or `pr`) and `weekly` take `--platform gitlab|bitbucket` (in their
CI it is found from the CI's variables). The minutes are the ones each platform counts against
your plan: GitLab compute minutes (job duration x the runner's cost factor) and Bitbucket build
minutes (each step's `build_seconds_used`, size included). Dollars are those minutes at the
published price for extra minutes ($10 per 1,000 on both, retrieved 2026-11-29: tables in
[`src/prices/`](src/prices/)), which you pay only once the plan's monthly minutes are used up: an
estimate of the margin, and the comment says so. `billing` and `--net` work on GitHub; on GitLab and Bitbucket they are coming soon. The
weekly issue on Bitbucket needs the repository's issue tracker on; otherwise the summary is in the
log and in `--out FILE`.

## Prices

[`src/prices/github-actions.json`](src/prices/github-actions.json). Source:
<https://docs.github.com/en/billing/reference/actions-runner-pricing>, retrieved 2026-10-27.
These are the list prices since GitHub's 2026-01-01 cut of up to 39%
([changelog](https://github.blog/changelog/2025-12-16-coming-soon-simpler-pricing-and-a-better-experience-for-github-actions/)).
Examples: Linux 1-core `$0.002`, Linux 2-core `$0.006`, Linux arm64 2-core `$0.005`,
Windows `$0.010`, macOS `$0.062`, up to Windows 96-core `$0.552` per minute.

- **Self-hosted runners count $0.** GitHub announced a $0.002/min platform charge for
  self-hosted minutes from 2026-03-01, then postponed it with no new date. If it ever
  takes effect, change `selfHosted.rate` in the table.
- **Public repos**: standard runners are free there, so they count $0. Larger runners are still charged.
- **Larger runners** use labels each org picks, so map them in `.tollbook.yml` `runner_map`
  (a SKU, `self-hosted`, or a USD/min rate). Unmapped labels count $0 and show a warning.
- macOS larger-runner labels (`macos-15-large`, `macos-latest-xlarge`, ...) are **unverified**:
  they are not on the reference page checked 2026-10-27, so they sit in `labelsUnverified`. A job
  priced through one gets a warning in the comment; confirm the SKU with a `runner_map` entry.

### List price vs net (included minutes)

All figures, and the budget gate, are **list price (gross)**: plan-included minutes and
discounts are not deducted, because GitHub does not expose them per job or per PR. With `--net`
(Action input `net: true`), Tollbook also reads the owner's billing usage report
(`GET /organizations/{org}/settings/billing/usage`, or `/users/{name}/...` for a personal
account), takes this repo's **net / gross ratio for the current month** (Actions minutes only)
and shows `≈ $X net` next to the list figure (output `net-usd`). It is an estimate: included
minutes are used first, so the ratio is low early in the month and rises once the quota is
gone. It needs an org owner / billing manager token; `GITHUB_TOKEN` cannot read billing, and
without access the comment says "Net cost unavailable" and carries on with list price.

## Config: `.tollbook.yml` (optional)

See [`examples/.tollbook.yml`](examples/.tollbook.yml): `budget_usd`, `runner_map`,
`ignore_workflows`, `weekly.days`/`weekly.top`, `max_runs`, `prices_file`.

`ignore_workflows` lists workflow **files** (`.github/workflows/tollbook-pr.yml`, or just
`tollbook-pr.yml`) or numeric workflow ids, never names: a workflow's `name:` is whatever its file
says, and a PR can rename its expensive workflow to an ignored name. Since 0.5.0 a name there is
a config error (exit 2) that says so.

**Whose config.** In a `pull_request` or `pull_request_target` run in GitHub Actions the checkout
can be the PR's own, so `pr` reads `.tollbook.yml` (budget, `runner_map`, `ignore_workflows`)
from the PR's **base branch** through the API (`contents: read`), and uses the bundled prices
instead of a `prices_file` in the checkout. The `workflow_run` workflow `init` writes checks out
the default branch, so its config is the default branch's already. On GitLab and Bitbucket the
MR (PR) pipeline is defined by the MR's own `.gitlab-ci.yml` / `bitbucket-pipelines.yml`, so
there too the gate is only as strong as the MR author's honesty.

## CLI

`npx chaffbroom tollbook <command>` (the npm package `chaffbroom`, Node 20+), or
`node dist/cli.js <command>` from a clone.

```sh
npx chaffbroom tollbook pr --pr 123             # text summary
npx chaffbroom tollbook pr --pr 123 --comment   # create or update the sticky comment
npx chaffbroom tollbook pr --pr 123 --budget 5  # exit 1 if over $5
npx chaffbroom tollbook weekly --top 5 --issue  # weekly summary, also as an issue
npx chaffbroom tollbook billing --org my-org    # GitHub's per-repo Actions spend this month
npx chaffbroom tollbook prices                  # the price table, with its source and date
```

`--repo` defaults to `$GITHUB_REPOSITORY`, else the github.com `origin` of the clone you run it
in; `billing` needs only `--org`. `--pr` defaults to the PR in `$GITHUB_EVENT_PATH`
(`pull_request` or `workflow_run` events). Exit codes: 0 ok, 1 over budget or API error, 2 usage
error. With `--format json`, an error is one JSON object on stdout too:
`{"error": {"kind": "usage" | "config" | "error", "message": "..."}, "code": 2}`.
`--comment-author LOGIN` names the identity the comment is posted as; `--net` adds the net
estimate.

## The sticky comment

The comment starts with a hidden marker (`commentMarker` in `brand.json`). An existing comment is
updated only when it **starts with the marker AND was written by the identity we post as**:
the `comment-author` input / `--comment-author`, else the login `GET /user` returns (a PAT),
else `github-actions[bot]` (what `GITHUB_TOKEN` posts as). Anyone can paste the marker into
their own comment; such a comment is never edited or followed, we post our own. If posting
fails (a fork PR's read-only token), it is a warning: the budget gate still decides the exit
code.

**The comment can be edited by the PR's own workflows.** With `GITHUB_TOKEN`, the comment is
posted as `github-actions[bot]`, and every workflow run in the repository posts as that same
identity, the PR's own workflows included. A PR author with write access can therefore edit
"our" comment from a workflow on their branch. Treat the figures in the comment as a report, not
as evidence; for a comment only Tollbook can write, post it with a token of its own (a GitHub App
or a bot account's token, `comment-author`).

Workflow names, job names, runner labels and anything quoting them come from whoever can push
a workflow file, so they are escaped (`src/markdown.ts`) in the comment,
the job summary and the weekly issue: no HTML, no Markdown, no `@mentions`, no forged marker,
no extra table cells. Log lines are kept to one line, so a name cannot start a
`::workflow-command::`.

## Budget gate timing

**The gate is advisory against a PR's author.** In a `pull_request` workflow, the workflow file
is the PR's own: the PR can change the `budget` input or remove the cost job. Tollbook reads
`.tollbook.yml` from the base branch (above), and ignores workflows only by file, so renaming a
workflow does not hide its cost; a required check that only a default-branch workflow can set
needs the `workflow_run` variant.

The gate runs when the `cost` job runs: last in its workflow (`needs:` the other jobs,
`if: always()`). It counts what is finished at that moment. Jobs still running (the cost job
itself, other workflows on the same PR that finish later) are not in the figure (the comment
says how many were left out), and a later rerun or another workflow can push the PR over budget
after the check passed. The comment prints the time it was checked. For a stricter gate, also
run the cost job from a `workflow_run: completed` workflow (it then re-checks after each
workflow finishes, but that run does not show as a check on the PR), or re-run the cost job.

## Known limits

- **Rerun dedupe is unverified against a real payload.** Jobs are listed with `filter=all`
  (every attempt). "Re-run failed jobs" may list the jobs that passed in attempt 1 again under
  attempt 2; such carry-overs are dropped by job id and by identical (name, start, end). Whether
  GitHub really lists them that way is not documented; a real payload is needed to confirm.
- Cache hit/miss is not in the API; the comment shows cache entries and size only.

## GitHub Action

```yaml
- uses: chaffbroom/tollbook@<commit SHA of a release> # v0.x.y   (the GitHub Marketplace repo)
```

Pin the full commit of a release tag ([tags](https://github.com/chaffbroom/tollbook/tags)), as
`npx chaffbroom init` does, so a moved tag cannot change what runs. `@v0` instead takes every
0.x release as it comes out. `uses: chaffbroom/chaffbroom/tollbook@v0` (this folder of the source
repo) runs the same code. Workflows run only once they are on your default branch.
`npx chaffbroom init` writes a `workflow_run` workflow for the PR comment and the weekly one.
By hand:

- [`examples/workflows/tollbook-pr.yml`](examples/workflows/tollbook-pr.yml): a last `cost` job in
  the PR workflow (`needs:` the others, `if: always()`), so the budget gate shows up as a PR check.
  Needs `actions: read` and `pull-requests: write`.
- [`examples/workflows/tollbook-weekly.yml`](examples/workflows/tollbook-weekly.yml): Monday summary
  to the job summary and, optionally, an issue (`issues: write`). `pull-requests: read` lets it
  name the PRs whose branches were merged or deleted (GitHub unlinks their runs).

Inputs include `comment-author` and `net` (see `action.yml`). Outputs: `cost-usd`, `waste-usd`, `net-usd`,
`over-budget`, `issue-url`. Bundled entry `dist/index.js`, `node24`.

## Develop

From the suite root: `npm install && npm run all`.
