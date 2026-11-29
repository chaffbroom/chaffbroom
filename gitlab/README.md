# Chaffbroom on GitLab CI

Chaffbroom Winnow and Chaffbroom Tollbook run in GitLab CI pipelines (gitlab.com, or a
self-managed GitLab) from the templates in [`templates/`](templates/): GitLab CI/CD components
with `spec: inputs`. Each job runs the npm package `chaffbroom` with `npx`, pinned to the release
the template comes from. Nothing calls a server of ours; the jobs use your own GitLab token.

| Template | Job | Runs | Does |
| --- | --- | --- | --- |
| [`tollbook.yml`](templates/tollbook.yml) | `chaffbroom-tollbook` | stage `.post` of merge request pipelines, and branch pipelines of a branch with an open MR; also after a failed job | what the MR's pipelines cost, as one sticky MR note; optional budget gate (the job and the pipeline fail) |
| [`tollbook-weekly.yml`](templates/tollbook-weekly.yml) | `chaffbroom-tollbook-weekly` | a scheduled pipeline whose description contains `tollbook`; or by hand (Run pipeline) | the week's most expensive pipelines, retried-job waste and MRs: job log, artifact `tollbook-weekly.md`, an issue labelled `tollbook` |
| [`winnow.yml`](templates/winnow.yml) | `chaffbroom-winnow` | a scheduled pipeline whose description contains `winnow`; by hand; optionally after each push to the default branch | deletes preview environments of merged, closed or missing MRs, or past their TTL; `plan` until you set `mode: apply` |

## Set up

```sh
npx chaffbroom init --platform gitlab     # shows the files; --yes writes them
```

It writes `.winnow.yml` (when it finds a preview provider), `.gitlab/chaffbroom.yml` with the
includes, and `.gitlab-ci.yml` only when the project has none (otherwise it prints the one
`include: local:` line to add). By hand, in `.gitlab-ci.yml`:

```yaml
include:
  - remote: https://raw.githubusercontent.com/chaffbroom/chaffbroom/v0.x.y/gitlab/templates/tollbook.yml
    integrity: sha256-...        # init writes it; GitLab 17.9 or newer
    inputs:
      budget: "5"                # optional, USD
  - remote: https://raw.githubusercontent.com/chaffbroom/chaffbroom/v0.x.y/gitlab/templates/tollbook-weekly.yml
  - remote: https://raw.githubusercontent.com/chaffbroom/chaffbroom/v0.x.y/gitlab/templates/winnow.yml
    inputs:
      mode: plan
```

`integrity:` makes GitLab refuse a template whose bytes are not the ones of that release.
Once the components are in the GitLab CI/CD Catalog the same files are also
`include: - component: gitlab.com/<catalog project>/tollbook@0.x.y`; until then, use the
`remote:` form.

Then:

1. **CI/CD variable `GITLAB_TOKEN`** (Settings > CI/CD > Variables, masked): a personal, group or
   project access token with the `api` scope (`read_api` is enough without the MR note and the
   issue). `CI_JOB_TOKEN` cannot read other pipelines' jobs or write notes. Project and group
   access tokens need a paid tier on gitlab.com; on Free, use a personal access token (of a
   bot account if you have one: notes are posted as its user). Name a project or group access
   token `Chaffbroom`: its notes and issues then show Chaffbroom as the author. Winnow also needs each preview
   provider's token (`NEON_API_KEY`, `VERCEL_TOKEN`, ...), masked.
2. **Schedules** (Build > Pipeline schedules): one whose description contains `tollbook`
   (weekly, e.g. `0 7 * * 1`) and one whose description contains `winnow` (daily). The jobs
   key on `CI_PIPELINE_SCHEDULE_DESCRIPTION`, so no pipeline variable is needed. The rest of your
   pipeline runs in a schedule too unless its rules leave schedules out.
3. Commit, push. The next MR pipeline gets the note.

Inputs (each template): `stage`, `image` (default `node:22-alpine`: any image with Node 20+), and
`command` (default `npx --yes chaffbroom@<version>`; point it at a copy of the bundle to run
without npm). `tollbook`: `budget`, `comment`. `tollbook-weekly`: `days`, `top`, `issue`.
`winnow`: `mode` (`plan`/`apply`), `max_deletes`, `on_default_branch`.

## What the numbers mean (Tollbook)

GitLab bills **compute minutes**, not dollars: a job on a GitLab.com hosted runner uses
`duration / 60 x cost factor` of its machine type (Linux small 1, medium 2, large 3, xlarge 6,
2xlarge 12, GPU 7, macOS M1 medium 6, macOS large 12, Windows 1;
[docs](https://docs.gitlab.com/ci/pipelines/compute_minutes/)). Tollbook reads every job of the
MR's pipelines (retried ones too, and child pipelines) from the API, finds the machine type from
the job's `saas-*` tag, else the runner's description, else Linux small, and adds up the compute
minutes. The dollar figure is those minutes at GitLab's add-on price, **$10 per 1,000 compute
minutes** ([pricing](https://about.gitlab.com/pricing/), retrieved 2026-11-29). **It is an
estimate of the margin, not your bill**: you pay only once the top-level group's monthly quota
(400 Free, 10,000 Premium, 50,000 Ultimate) is used up. The comment says so.

- Jobs on your own runners (project or group runners, and every runner of a self-managed
  GitLab) use no compute minutes: their job minutes are shown at $0, unless `runner_map` in
  `.tollbook.yml` gives one of their tags a USD/min rate.
- Retried jobs are waste, like reruns on GitHub; cancelled jobs too; failed jobs are not.
  Manual jobs that never ran count nothing. The cost job leaves itself out.
- The cost factor of 0.5 for projects in GitLab's OSS program, and the community-contribution
  factors, are not applied.

The weekly summary groups pipelines by what started them (MR pipeline, branch pipeline,
scheduled pipeline, ...) or their `workflow:name`, and names each MR with `!N`.

## Winnow on GitLab

PR state is merge request state: `opened` and `locked` are open, `merged` is merged, `closed` is
closed, from `GET /projects/:id/merge_requests`. A branch is looked up only among MRs whose
source is this project: a fork's MR from a branch of the same name never decides a preview (a
fork MR counts only through an explicit MR number). The rules are the same as on GitHub (plan by
default, fail closed when MR state cannot be read). The repository is `gitlab.project` in
`.winnow.yml`, else `CI_PROJECT_PATH`; a self-managed server is `gitlab.url`, else
`CI_SERVER_URL`.

**GitLab review apps** are a provider, `gitlab_environments`: environments whose name matches
`name_pattern` (default `^review/`), never the production or staging tier. Each is mapped to
its MR by the deployment's ref (`refs/merge-requests/<iid>/head` from an MR pipeline, else the
branch). "Delete" is GitLab's **stop**: it runs the environment's `on_stop` job, which is what
tears a review app down; the environment record stays. GitLab's own
`environment:auto_stop_in` stops by age alone; Winnow adds the MR state.

GitLab starts no pipeline when an MR is closed, so the sweep is the schedule (and, with
`on_default_branch: true`, the pipeline of each merge into the default branch).
