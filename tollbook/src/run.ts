import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BRAND } from './brand.js';
import { ConfigError, DEFAULT_CONFIG, loadConfig, parseConfig } from './config.js';
import { apiFor, checkPath, gitlabApi, originRepo, PLATFORMS, repoFromEnv, type Platform, type RepoRef } from './hosts.js';
import { GitHub } from './github.js';
import type { FetchLike } from './http.js';
import { oneLine } from './markdown.js';
import { addNet, billingByRepo, prCost, upsertStickyComment, weeklyReport } from './ops.js';
import { loadPriceTable } from './prices.js';
import { changeNumber, ciHost, hostCommentAuthor, hostPrCost, hostWeekly, upsertHostComment } from './platform.js';
import { plural, prComment, textSummary, usd, weeklyMarkdown, words } from './render.js';
import { resolveCommentAuthor } from './sticky.js';

export const HELP = `${BRAND.displayName} ${BRAND.version}: what CI costs per pull (merge) request, and where it is wasted.
GitHub Actions, GitLab CI and Bitbucket Pipelines.

Usage:
  ${BRAND.product} pr [--pr N] [--comment] [--budget USD]   Cost of one PR or MR (reruns + cancelled included); mr is the same
  ${BRAND.product} weekly [--days 7] [--top 5] [--issue]    Repo summary: top workflows (pipelines), rerun waste
  ${BRAND.product} billing --org ORG [--year Y --month M]   GitHub's own per-repo Actions spend (billing usage API; coming soon on GitLab and Bitbucket)
  ${BRAND.product} prices [--platform P]                    Show the price table source and date

Options:
  --platform P          github, gitlab or bitbucket. Default: the CI it runs in, else the origin of this clone
  --repo PATH           owner/name, group/project or workspace/repo. Default: the CI's own variables
                        ($GITHUB_REPOSITORY, $CI_PROJECT_PATH, $BITBUCKET_REPO_FULL_NAME), else the origin of this clone
  --gitlab-url URL      A self-managed GitLab (default $CI_SERVER_URL in GitLab CI, else https://gitlab.com)
  --pr N | --mr N       Default: the PR from $GITHUB_EVENT_PATH; GitLab $CI_MERGE_REQUEST_IID or the
                        open MR of the branch; Bitbucket $BITBUCKET_PR_ID or the open PR of the branch
  --comment             Create or update the sticky PR comment (MR note on GitLab)
  --comment-author L    Who the comment is posted as (default: GET /user; on GitHub else github-actions[bot];
                        GitLab: a username, Bitbucket: an account uuid {...}); only a comment by them that
                        starts with the marker is updated
  --budget USD          Fail (exit 1) when the PR costs more than this (list price)
  --net                 Also estimate the net cost (after included minutes) from the billing usage
                        report; needs an org owner / billing manager token
  --issue               Open an issue with the weekly summary (Bitbucket: only when the issue tracker is on)
  --out FILE            Also write the comment or summary (Markdown) to FILE, e.g. for a CI artifact
  -c, --config <path>   Default ${BRAND.configFile} (optional)
  --prices <path>       Alternative price table JSON
  -f, --format <fmt>    text | markdown | json (default text); with json, errors are JSON too
  -h, --help | -v, --version

GitHub: GITHUB_TOKEN (actions: read; pull-requests: write for --comment, read for weekly; issues: write for --issue).
GitLab: GITLAB_TOKEN (read_api; api for --comment and --issue).
Bitbucket: BITBUCKET_TOKEN, an access token (pipelines and pull requests: read; pull requests:
write for --comment), or an Atlassian API token with BITBUCKET_EMAIL.
Docs: ${BRAND.docsUrl}`;

export interface RunIO {
  env?: NodeJS.ProcessEnv;
  fetch?: FetchLike;
  cwd?: string;
  now?: Date;
  stdout?: (s: string) => void;
  stderr?: (s: string) => void;
}

export interface RunOutcome {
  code: number;
  costUsd?: number;
  wasteUsd?: number;
  overBudget?: boolean;
  markdown?: string;
  commentId?: number;
  /** The comment could not be posted (e.g. a fork PR's read-only token); the gate still ran. */
  commentError?: string;
  netUsd?: number;
  issueUrl?: string;
  /** Why no weekly issue was opened although --issue asked for one (Bitbucket with its tracker off). */
  issueSkipped?: string;
  platform?: Platform;
}

/** The repository and its host: flags, else the CI's variables, else the origin remote. */
export function resolveRepo(v: { platform?: string; repo?: string; 'gitlab-url'?: string }, env: NodeJS.ProcessEnv, cwd: string): RepoRef | undefined {
  if (v.platform !== undefined && !(PLATFORMS as readonly string[]).includes(v.platform)) throw new ConfigError(`--platform must be github, gitlab or bitbucket, not "${v.platform}"`);
  const fromEnv = repoFromEnv(env);
  const origin = !v.repo && !fromEnv ? originRepo(cwd) : undefined;
  const platform = (v.platform as Platform | undefined) ?? fromEnv?.platform ?? origin?.platform ?? 'github';
  const path = v.repo ?? (fromEnv?.platform === platform ? fromEnv.path : origin?.platform === platform ? origin.path : undefined);
  if (!path) return undefined;
  const glUrl = v['gitlab-url'] ?? env.GITLAB_URL ?? (env.GITLAB_CI === 'true' ? env.CI_SERVER_URL : undefined);
  const api = platform === 'gitlab' ? gitlabApi(glUrl) : apiFor(platform);
  return { platform, path: checkPath(platform, path), api };
}

/**
 * A `pull_request` (or `pull_request_target`) run in GitHub Actions: the checkout, and so the
 * local config file, may be the PR's own. Its budget, runner_map and ignore_workflows are then
 * read from the PR's base branch instead, which the PR cannot change.
 */
export function prControlledCheckout(env: NodeJS.ProcessEnv): boolean {
  return env.GITHUB_ACTIONS === 'true' && /^pull_request/.test(env.GITHUB_EVENT_NAME ?? '');
}

function prFromEvent(env: NodeJS.ProcessEnv): number | undefined {
  if (!env.GITHUB_EVENT_PATH) return undefined;
  try {
    const ev = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    const n = ev.pull_request?.number ?? ev.workflow_run?.pull_requests?.[0]?.number ?? ev.issue?.number;
    return typeof n === 'number' ? n : undefined;
  } catch {
    return undefined;
  }
}

/** `--format json`, `-f json` or `--format=json` in argv, read before the flags are parsed. */
export function wantsJson(argv: string[]): boolean {
  return argv.some((a, i) => a === '--format=json' || a === '-fjson' || ((a === '--format' || a === '-f') && argv[i + 1] === 'json'));
}

export async function run(argv: string[], io: RunIO = {}): Promise<RunOutcome> {
  const out = io.stdout ?? ((s) => process.stdout.write(s + '\n'));
  const err = io.stderr ?? ((s) => process.stderr.write(s + '\n'));
  // With --format json an error is also one JSON object on stdout, so a caller that parses
  // stdout gets JSON either way. The text stays on stderr for people.
  const json = wantsJson(argv);
  const fail = (code: number, message: string, kind = code === 2 ? 'usage' : 'error'): RunOutcome => {
    if (json) out(JSON.stringify({ error: { kind, message: oneLine(message.split('\n\n')[0] ?? message) }, code }));
    err(message);
    return { code };
  };
  const env = io.env ?? process.env;
  const fetchFn = io.fetch ?? globalThis.fetch;
  const now = io.now ?? new Date();
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        repo: { type: 'string' },
        platform: { type: 'string' },
        'gitlab-url': { type: 'string' },
        pr: { type: 'string' },
        mr: { type: 'string' },
        out: { type: 'string' },
        comment: { type: 'boolean' },
        'comment-author': { type: 'string' },
        net: { type: 'boolean' },
        budget: { type: 'string' },
        issue: { type: 'boolean' },
        days: { type: 'string' },
        top: { type: 'string' },
        org: { type: 'string' },
        year: { type: 'string' },
        month: { type: 'string' },
        config: { type: 'string', short: 'c' },
        prices: { type: 'string' },
        format: { type: 'string', short: 'f' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (e) {
    return fail(2, `${(e as Error).message}\n\n${HELP}`);
  }
  const { values: v, positionals } = parsed;
  if (v.help) return out(HELP), { code: 0 };
  if (v.version) return out(BRAND.version), { code: 0 };
  const command = positionals[0] === 'mr' ? 'pr' : (positionals[0] ?? 'pr');
  if (v.mr !== undefined && v.pr === undefined) v.pr = v.mr;
  const format = v.format ?? 'text';
  if (!['text', 'markdown', 'json'].includes(format)) return fail(2, '--format must be text, markdown or json');

  try {
    const cwd = io.cwd ?? process.cwd();
    const config = loadConfig(resolve(cwd, v.config ?? BRAND.configFile));
    const ref = command === 'billing' ? undefined : resolveRepo(v, env, cwd);
    const platform: Platform = ref?.platform ?? (v.platform as Platform | undefined) ?? 'github';
    const table = loadPriceTable(v.prices ? resolve(cwd, v.prices) : config.pricesFile ? resolve(cwd, config.pricesFile) : undefined, platform);
    const save = (md: string) => {
      if (v.out) writeFileSync(resolve(cwd, v.out), md + '\n');
    };

    if (command === 'prices') {
      out(format === 'json' ? JSON.stringify(table, null, 2) : `${table.source}\nretrieved ${table.retrieved}, effective ${table.effective}\n` +
        Object.entries(table.skus).map(([k, p]) => `  ${k.padEnd(24)} $${p.rate.toFixed(3)}/${table.unit ? table.unit.replace(/s$/, '') : 'min'}  ${p.name}`).join('\n'));
      return { code: 0 };
    }
    if (ref && ref.platform !== 'github') {
      if (command !== 'pr' && command !== 'weekly') return fail(2, `unknown command "${command}" on ${ref.platform} (billing is on GitHub; coming soon on GitLab and Bitbucket)\n\n${HELP}`);
      return await runOnHost(command, ref, v, { env, fetchFn, now, config, table, format, out, err, save });
    }

    if (command === 'billing') {
      // The billing report is per organization: it needs no repository.
      if (!v.org) throw new ConfigError('billing needs --org');
      const gh = new GitHub(v.org, '', env.GITHUB_TOKEN, fetchFn);
      const items = await gh.billingUsage(v.org, {
        year: v.year ? Number(v.year) : now.getUTCFullYear(),
        month: v.month ? Number(v.month) : now.getUTCMonth() + 1,
      });
      const lines = billingByRepo(items);
      if (format === 'json') out(JSON.stringify(lines, null, 2));
      else {
        out(`GitHub billing usage report, Actions minutes, ${v.org}:`);
        for (const l of lines) out(`  ${oneLine(l.repository).padEnd(40)} ${String(Math.round(l.quantity)).padStart(7)} min  gross $${l.grossAmount.toFixed(2)}  net $${l.netAmount.toFixed(2)}`);
      }
      return { code: 0, costUsd: lines.reduce((a, l) => a + l.grossAmount, 0) };
    }
    if (command !== 'pr' && command !== 'weekly') return fail(2, `unknown command "${command}"\n\n${HELP}`);

    const [owner, name] = (ref?.path ?? '').split('/');
    if (!owner || !name) throw new ConfigError('repository unknown: pass --repo (and --platform), run it in CI, or in a clone whose origin is on github.com, gitlab.com or bitbucket.org');
    const gh = new GitHub(owner, name, env.GITHUB_TOKEN, fetchFn);

    if (command === 'pr') {
      const prNumber = v.pr !== undefined ? Number(v.pr) : prFromEvent(env);
      if (!prNumber || !Number.isInteger(prNumber)) throw new ConfigError('PR number unknown: pass --pr N');
      const budget = v.budget !== undefined ? Number(v.budget) : undefined;
      if (budget !== undefined && !(budget >= 0)) throw new ConfigError('--budget must be a number of USD');
      let prConfig = config;
      let prTable = table;
      if (prControlledCheckout(env)) {
        const baseRef = (await gh.getPull(prNumber)).base.ref;
        const file = (v.config ?? BRAND.configFile).replace(/^\.\//, '');
        const text = await gh.getFile(file, baseRef);
        prConfig = text === null ? { ...DEFAULT_CONFIG } : parseConfig(text);
        if (prConfig.pricesFile) {
          err(`warning: prices_file is read from the checkout, which this PR controls; the bundled prices are used`);
          prConfig = { ...prConfig, pricesFile: undefined };
        }
        if (!v.prices) prTable = loadPriceTable(undefined, platform);
        err(`note: ${file} read from the base branch ${oneLine(baseRef)}${text === null ? ' (none there: defaults)' : ''}; the PR's own copy is not used`);
      }
      const res = await prCost(gh, prNumber, prConfig, prTable, budget);
      if (v.net) await addNet(gh, res.summary, now);
      const effectiveBudget = budget ?? prConfig.budgetUsd;
      const md = prComment(res.summary, { pr: prNumber, table: prTable, budgetUsd: effectiveBudget, checkedAt: now });
      const outcome: RunOutcome = {
        code: 0,
        costUsd: res.summary.totalMicros / 1e6,
        wasteUsd: (res.summary.byBucket.rerun.micros + res.summary.byBucket.cancelled.micros) / 1e6,
        overBudget: res.overBudget,
        markdown: md,
        netUsd: res.summary.net ? res.summary.net.micros / 1e6 : undefined,
      };
      if (v.comment) {
        try {
          const author = await resolveCommentAuthor(gh, v['comment-author']);
          outcome.commentId = (await upsertStickyComment(gh, prNumber, md, author)).id;
        } catch (e) {
          // Not fatal: the budget gate below must still decide the exit code.
          outcome.commentError = oneLine((e as Error).message).slice(0, 300);
          err(`warning: could not post the PR comment: ${outcome.commentError}`);
        }
      }
      save(md);
      if (format === 'json') out(JSON.stringify({ pr: prNumber, ...res.summary, overBudget: res.overBudget, budgetUsd: effectiveBudget }, null, 2));
      else if (format === 'markdown') out(md);
      else out(`PR #${prNumber}: ${textSummary(res.summary)}`);
      if (res.overBudget) {
        err(`PR #${prNumber} CI cost ${usd(res.summary.totalMicros)} is over the $${effectiveBudget!.toFixed(2)} budget`);
        outcome.code = 1;
      }
      return outcome;
    }

    if (command === 'weekly') {
      const days = Number(v.days ?? config.weekly.days);
      const top = Number(v.top ?? config.weekly.top);
      // Public repos run standard runners for free; ask GitHub rather than guess.
      const isPublic = !(await gh.getRepo()).private;
      const w = await weeklyReport(gh, config, table, { days, now, isPublic });
      if (v.net) await addNet(gh, w.totals, now);
      const md = weeklyMarkdown(w, table, top);
      const outcome: RunOutcome = {
        code: 0,
        costUsd: w.totals.totalMicros / 1e6,
        wasteUsd: w.totals.byBucket.rerun.micros / 1e6,
        netUsd: w.totals.net ? w.totals.net.micros / 1e6 : undefined,
        markdown: md,
      };
      save(md);
      if (v.issue) {
        const issue = await gh.createIssue(`${BRAND.displayName}: week of ${w.since}`, md, [BRAND.weeklyIssueLabel]);
        outcome.issueUrl = issue.html_url;
      }
      if (format === 'json') out(JSON.stringify({ ...w, workflows: w.workflows.slice(0, top) }, null, 2));
      else if (format === 'markdown') out(md);
      else {
        out(`${w.since}..${w.until}: ${textSummary(w.totals).split('\n')[0]}`);
        w.workflows.slice(0, top).forEach((x, i) => out(`  ${i + 1}. ${usd(x.micros).padStart(8)}  ${oneLine(x.workflow)} (${plural(x.runs, 'run')}, rerun waste ${usd(x.rerunMicros)})`));
        w.prs.slice(0, top).forEach((p) => out(`  PR #${p.number}: ${usd(p.micros)} over ${plural(p.runs, 'run')}`));
      }
      return outcome;
    }

    return fail(2, `unknown command "${command}"\n\n${HELP}`);
  } catch (e) {
    const msg = oneLine((e as Error).message);
    return e instanceof ConfigError ? fail(2, `config error: ${msg}`, 'config') : fail(1, `error: ${msg}`);
  }
}

interface HostRunCtx {
  env: NodeJS.ProcessEnv;
  fetchFn: FetchLike;
  now: Date;
  config: ReturnType<typeof loadConfig>;
  table: ReturnType<typeof loadPriceTable>;
  format: string;
  out: (s: string) => void;
  err: (s: string) => void;
  save: (md: string) => void;
}

/** `pr` (`mr`) and `weekly` on GitLab and Bitbucket: same flags, same outputs, same exit codes. */
async function runOnHost(command: 'pr' | 'weekly', ref: RepoRef, v: Record<string, string | boolean | undefined>, c: HostRunCtx): Promise<RunOutcome> {
  const host = ciHost(ref, c.env, c.fetchFn, c.table);
  const w = words(ref.platform);
  if (v.net) c.err(`warning: --net reads GitHub's billing report; it does nothing on ${ref.platform}`);
  if (command === 'pr') {
    const given = v.pr !== undefined ? Number(v.pr) : undefined;
    if (given !== undefined && !(Number.isInteger(given) && given > 0)) throw new ConfigError(`--pr must be a ${w.pr} number`);
    const n = await changeNumber(host, given, c.env);
    if (!n) throw new ConfigError(`${w.pr} number unknown: pass --pr N (no ${w.pr} for this pipeline)`);
    const budget = v.budget !== undefined ? Number(v.budget) : undefined;
    if (budget !== undefined && !(budget >= 0)) throw new ConfigError('--budget must be a number of USD');
    const res = await hostPrCost(host, n, c.config, c.table, budget, c.now);
    const effectiveBudget = budget ?? c.config.budgetUsd;
    const outcome: RunOutcome = {
      code: 0,
      platform: ref.platform,
      costUsd: res.summary.totalMicros / 1e6,
      wasteUsd: (res.summary.byBucket.rerun.micros + res.summary.byBucket.cancelled.micros) / 1e6,
      overBudget: res.overBudget,
      markdown: res.markdown,
    };
    if (v.comment) {
      try {
        const author = await hostCommentAuthor(host, typeof v['comment-author'] === 'string' ? v['comment-author'] : undefined);
        outcome.commentId = (await upsertHostComment(host, n, res.markdown, author)).id;
      } catch (e) {
        outcome.commentError = oneLine((e as Error).message).slice(0, 300);
        c.err(`warning: could not post the ${w.pr} comment: ${outcome.commentError}`);
      }
    }
    c.save(res.markdown);
    if (c.format === 'json') c.out(JSON.stringify({ platform: ref.platform, pr: n, ...res.summary, overBudget: res.overBudget, budgetUsd: effectiveBudget }, null, 2));
    else if (c.format === 'markdown') c.out(res.markdown);
    else c.out(`${w.pr} ${w.ref}${n}: ${textSummary(res.summary)}`);
    if (res.overBudget) {
      c.err(`${w.pr} ${w.ref}${n} CI cost ${usd(res.summary.totalMicros)} is over the $${effectiveBudget!.toFixed(2)} budget`);
      outcome.code = 1;
    }
    return outcome;
  }
  const days = Number(v.days ?? c.config.weekly.days);
  const top = Number(v.top ?? c.config.weekly.top);
  const { w: week, markdown } = await hostWeekly(host, c.config, c.table, { days, now: c.now, top });
  const outcome: RunOutcome = { code: 0, platform: ref.platform, costUsd: week.totals.totalMicros / 1e6, wasteUsd: week.totals.byBucket.rerun.micros / 1e6, markdown };
  if (v.issue) {
    const issue = await host.createIssue(`${BRAND.displayName}: week of ${week.since}`, markdown, BRAND.weeklyIssueLabel);
    if ('url' in issue) outcome.issueUrl = issue.url;
    else {
      outcome.issueSkipped = issue.skipped;
      c.err(`note: ${issue.skipped}; the summary is in this log${v.out ? ` and in ${String(v.out)}` : ''}`);
    }
  }
  c.save(markdown);
  if (c.format === 'json') c.out(JSON.stringify({ platform: ref.platform, ...week, workflows: week.workflows.slice(0, top) }, null, 2));
  else if (c.format === 'markdown') c.out(markdown);
  else {
    c.out(`${week.since}..${week.until}: ${textSummary(week.totals).split('\n')[0]}`);
    week.workflows.slice(0, top).forEach((x, i) => c.out(`  ${i + 1}. ${usd(x.micros).padStart(8)}  ${oneLine(x.workflow)} (${plural(x.runs, 'run')}, retried-job waste ${usd(x.rerunMicros)})`));
    week.prs.slice(0, top).forEach((p) => c.out(`  ${w.pr} ${w.ref}${p.number}: ${usd(p.micros)} over ${plural(p.runs, 'run')}`));
    for (const warn of week.totals.warnings) c.out(`warning: ${oneLine(warn)}`);
  }
  return outcome;
}
