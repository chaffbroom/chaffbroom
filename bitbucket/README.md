# Chaffbroom on Bitbucket Pipelines

Chaffbroom Winnow and Chaffbroom Tollbook run as Bitbucket Pipelines steps (Bitbucket Cloud; Bitbucket Data Center is coming soon):
[`bitbucket-pipelines.yml`](bitbucket-pipelines.yml) here has the three steps, as YAML anchors,
and the pipelines that use them. Each step runs the npm package `chaffbroom` with `npx`, pinned
to the release the file comes from. Nothing calls a server of ours; the steps use your own token.

## Set up

```sh
npx chaffbroom init --platform bitbucket     # shows the files; --yes writes them
```

Bitbucket has no remote include, so `init` writes `bitbucket-pipelines.yml` only when the
repository has none; otherwise it prints the steps to merge into yours: the `definitions`, the
Tollbook step **last** in your `pull-requests` pipeline, and the two `custom` pipelines.

Then, in Repository settings > Pipelines:

1. **Repository variable** `BITBUCKET_TOKEN`, Secured: a **repository** access token with Pull
   requests: Write and Pipelines: Read (Issues: Write for the weekly issue), nothing more. Every
   pipeline of the repository can read a repository variable, the pull-requests pipeline that any
   branch push runs included, so anyone who can push can use it: keep it to this one repository
   and these scopes. Name it `Chaffbroom`: its comments and issues then show Chaffbroom as the
   author. Do not use an Atlassian API token (with `BITBUCKET_EMAIL`): it acts as your account
   on every workspace and repository you can reach. (The CLIs still accept one, for runs on your
   own machine.)
2. **Deployment environment** `chaffbroom-winnow` (Repository settings > Deployments, e.g. under
   Production; on Premium, restrict it to the main branch with deployment permissions). Its
   **deployment variables**, Secured, reach only the Winnow step (`deployment: chaffbroom-winnow`):
   - `WINNOW_BITBUCKET_TOKEN`: a repository access token with Pull requests: Read;
   - each preview provider's token (`NEON_API_KEY`, `VERCEL_TOKEN`, ...), each with the least
     access its provider allows (see [Winnow: provider tokens](../winnow/README.md#provider-tokens));
   - optional `WINNOW_MODE=apply` when Winnow's plan looks right.

   Without Premium's branch restriction, anyone who can push can still start the custom pipeline
   on their branch with its own `bitbucket-pipelines.yml`: the deployment variables then reach
   their code. Keep write access to the people you would trust with those tokens.
3. Optional repository variables: `TOLLBOOK_BUDGET` (USD) for the budget gate; `CHAFFBROOM` to run
   another command than `npx --yes chaffbroom@<version>`.
4. **Schedules**: `custom: chaffbroom-tollbook-weekly` weekly, `custom: chaffbroom-winnow` daily,
   both on the main branch.

## What the numbers mean (Tollbook)

Bitbucket bills **build minutes**: step time x the step's size (1x, 2x, 4x, 8x, ... 32x;
[docs](https://support.atlassian.com/bitbucket-cloud/docs/global-options/)). Tollbook takes each
step's `build_seconds_used` from the Pipelines API as it is (a 34-second step at `size: 2x`
reports 66), so the minutes are Bitbucket's own. The dollar figure is those minutes at
Atlassian's pay-as-you-go price, **$10 per 1,000 additional build minutes**
([licensing](https://www.atlassian.com/licensing/bitbucket), retrieved 2026-11-29; for annual
plans from 3 Dec 2026). **It is an estimate of the margin, not your bill**: you pay only once the
monthly allowance (50 Free, 2,500 Standard, 3,500 Premium) is used up.

- A PR's pipelines are its pull-request pipelines and the branch pipelines of its source branch
  started after the PR was opened (Bitbucket does not link those to the PR).
- Steps on self-hosted runners use no build minutes: shown at $0.
- A rerun step (higher `run_number`) makes the earlier run waste. The cost step leaves itself out.

**Limits.** Bitbucket stops a pipeline at its first failed step and has no "run always" step, so
the comment (and the budget gate) are updated when the steps before them pass; a failed run is
counted the next time a pipeline of the PR gets to the cost step. The comment's marker is an empty
Markdown link reference (`[//]: # (chaffbroom-tollbook:sticky)`), which Bitbucket renders as
nothing; HTML comments show as text there.

**Weekly summary.** Bitbucket repositories have the issue tracker off by default (and Atlassian
is retiring it in many workspaces), so the summary goes to the step log and the artifact
`tollbook-weekly.md` (Pipelines > the run > Artifacts). With the tracker on, `--issue` also opens
an issue; with it off, the step says so and does not fail.

## Winnow on Bitbucket

PR state comes from `GET /repositories/{workspace}/{repo}/pullrequests`: `OPEN` is open, `MERGED`
is merged, `DECLINED` and `SUPERSEDED` are closed. A branch is looked up only among PRs whose
source repository is this one (`source.repository.full_name` in the query, checked again on the
answer): a fork's PR from a branch of the same name never decides a preview. Bitbucket records no close time, so
`grace_after_close` counts from the PR's last update (never earlier than the close). The
repository is `bitbucket.repo` in `.winnow.yml`, else `BITBUCKET_REPO_FULL_NAME`. Bitbucket
starts no pipeline when a PR is declined or merged, so the sweep is the schedule. Bitbucket has
no preview environments of its own to sweep; Winnow works on the providers you deploy previews
to (for Vercel, the deployment's Bitbucket branch maps it to its PR).

## A pipe?

A Bitbucket pipe is a Docker image on a public registry. None is published yet; the steps above
do the same with `node:22-alpine` (pinned by digest) and `npx`.
