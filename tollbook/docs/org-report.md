# Org-wide weekly report (design note: ENTERPRISE, PARTLY BUILT)

Status: keys are issued; the org report itself is **not available yet**. Plan: **Enterprise**
(a monthly subscription, priced per organization, by agreement; the subscription comes with the
org key the hosted side checks).

Built so far (29 Nov 2026): the `org` table below (with `revoked_at` and `note`), org keys issued
by hand, and a hosted check of a key, `GET /v1/key` with `Authorization: Bearer <key>` (200 with
the org, else 401). A key is a prefix and 256 random bits; only its SHA-256 is stored. Not built:
the ingest, the other tables, the report, and anything in Tollbook that sends or reads the key.
Contact: chaffbroom@sivakoza.ai

Everything else in Chaffbroom Tollbook (the PR comment, the budget gate
and the **per-repo** weekly summary) is free, source available under FSL-1.1-ALv2, and stays that way; nothing in
this note changes it.

## What it is

One weekly report (email and/or a page) per organization: Actions spend across all its
repositories, ranked repos and workflows, rerun and cancelled waste, week-over-week change,
and a trend over the last 12 weeks. The free per-repo summary already answers "what did this repo
cost". The org report answers "which repos and workflows cost the org money, and is it getting
worse", which takes data from many repos in one place. That place is the hosted part.

## How the data gets there: customer-side push, aggregates only

Every repo that opts in already runs the free Action weekly (`mode: weekly`). The Enterprise
feature adds one input pair:

```yaml
- uses: <actionRef>            # brand.json
  with:
    mode: weekly
    report-url: https://<hosted origin>/v1/ingest   # hypothetical
    report-key: ${{ secrets.TOLLBOOK_ORG_KEY }}        # one key per org
```

The Action computes the week **on the customer's runner** exactly as today, then POSTs one small
JSON document. We never get a token to the customer's GitHub, never call their API, never see a
log. A GitHub App that reads `actions:read` org-wide would be simpler to install, but it would mean
we hold read access to every run and job log; the push model keeps that on the customer's side.
Revisit only if customers ask for it.

### A missing or invalid key never fails the run

The push is an extra after the free summary, never a gate on it. When `report-key` is empty,
wrong, expired, or the hosted side cannot be reached, the weekly job still writes its summary
and issue, exits as it would without the push, and prints one line (log and job summary):

    <Part> needs an Enterprise key. Contact chaffbroom@sivakoza.ai to get one.

with `<Part>` = `Org report`. No retry loop, no non-zero exit, no `::error::`. A test must cover
each case before the feature ships. Today nothing in Tollbook calls a hosted endpoint
(`test/free.test.ts` at the suite root checks every URL in the source and the bundles).

## What leaves the customer (complete list)

Per repo, per ISO week:

| Field | Example | Why |
| --- | --- | --- |
| `org` | `acme` | the account the subscription is for |
| `repo` | `acme/shop` | rank repos (option: send a salted hash instead, see below) |
| `week` | `2026-W44` | bucket |
| `isPublic` | `false` | public repos run standard runners free |
| `priceTable` | `{ retrieved: "2026-10-27", effective: "2026-01-01" }` | which list prices were used |
| `totals` | `{ runs, minutes, listMicros, rerunMicros, cancelledMicros, failedMicros }` | headline numbers |
| `workflows[]` | `{ name, runs, minutes, listMicros, rerunMicros, cancelledMicros }` | per-workflow ranking |
| `bySku[]` | `{ sku: "actions_linux", minutes, listMicros }` | runner mix |
| `unpricedMinutes` | `15` | how much is missing a `runner_map` entry |
| `toolVersion` | `0.2.0` | compatibility |

**Never sent:** logs, job names, step names, commands, branch names, PR numbers or titles, commit
SHAs or messages, authors, runner names or labels, cache keys, secrets, tokens, file contents.
Workflow names are the only free text; `report-hash-names: true` replaces them (and `repo`) with
`HMAC-SHA256(org key, name)` so the report shows "workflow 3f9a…" unless the viewer has the key
locally. The payload is built by one function with a schema test that fails if any field outside
this table appears; the job summary prints the exact JSON that was sent.

## Data model (hosted side)

```
org          (id, github_login, key_hash, created_at, revoked_at, note)   -- built; one live key per org
repo         (id, org_id, name_or_hash, is_public)
week_report  (repo_id, week, received_at, tool_version, price_retrieved,
              runs, minutes, list_micros, rerun_micros, cancelled_micros, failed_micros,
              unpriced_minutes)                               -- one row per repo per week, upsert
workflow_week(repo_id, week, workflow_name_or_hash, runs, minutes,
              list_micros, rerun_micros, cancelled_micros)
sku_week     (repo_id, week, sku, minutes, list_micros)
```

Money is integer micro-dollars, as in the free tool. A resend of the same repo/week replaces the
previous row (the Action is idempotent). Retention: 15 months, then rows are deleted; deleting an
org deletes everything at once.

## Report contents

- Org total for the week, list price, and the change vs the previous week and the 4-week average.
- Top repos and top workflows by cost, by rerun waste and by cancelled waste.
- Runner mix (SKUs) and unpriced minutes (with "add a runner_map entry" hints).
- Repos that stopped reporting (opted in but no data this week).
- Optional net estimate: only if the customer's weekly job runs with `net: true` and sends the
  repo's net/gross ratio (one number per repo, from GitHub's billing usage report).

## Open questions (before building)

- Hosted origin and sign-in for the report page (an email code and a passkey), and whether the
  report is email-only at first.
- Billing: the Enterprise subscription (set up by hand after a call, invoiced monthly by agreement);
  what happens when it lapses (stop accepting pushes; keep data for 30 days).
- Whether one org key per org is enough or keys should be per repo (revocation granularity).
  Built as one live key per org; a revoked key keeps its row.
- Rate limits on the ingest endpoint (one push per repo per week is the expected load).
