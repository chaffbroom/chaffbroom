import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BRAND } from './brand.js';
import { ConfigError, loadConfig } from './config.js';
import { GitHub } from './github.js';
import type { FetchLike } from './http.js';
import { oneLine } from './markdown.js';
import { addNet, billingByRepo, prCost, upsertStickyComment, weeklyReport } from './ops.js';
import { loadPriceTable } from './prices.js';
import { prComment, textSummary, usd, weeklyMarkdown } from './render.js';
import { resolveCommentAuthor } from './sticky.js';

export const HELP = `${BRAND.displayName} ${BRAND.version}: what GitHub Actions costs per PR, and where it is wasted.

Usage:
  ${BRAND.product} pr [--pr N] [--comment] [--budget USD]   Cost of one PR (reruns + cancelled included)
  ${BRAND.product} weekly [--days 7] [--top 5] [--issue]    Repo summary: top workflows, rerun waste
  ${BRAND.product} billing --org ORG [--year Y --month M]   GitHub's own per-repo Actions spend (billing usage API)
  ${BRAND.product} prices                                   Show the price table source and date

Options:
  --repo owner/name     Default $GITHUB_REPOSITORY
  --pr N                Default: PR from $GITHUB_EVENT_PATH
  --comment             Create or update the sticky PR comment
  --comment-author L    Login the comment is posted as (default: GET /user, else github-actions[bot]);
                        only a comment by this login that starts with the marker is updated
  --budget USD          Fail (exit 1) when the PR costs more than this (list price)
  --net                 Also estimate the net cost (after included minutes) from the billing usage
                        report; needs an org owner / billing manager token
  --issue               Open an issue with the weekly summary
  -c, --config <path>   Default ${BRAND.configFile} (optional)
  --prices <path>       Alternative price table JSON
  -f, --format <fmt>    text | markdown | json (default text)
  -h, --help | -v, --version

Needs GITHUB_TOKEN (actions: read; pull-requests: write for --comment; issues: write for --issue).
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

export async function run(argv: string[], io: RunIO = {}): Promise<RunOutcome> {
  const out = io.stdout ?? ((s) => process.stdout.write(s + '\n'));
  const err = io.stderr ?? ((s) => process.stderr.write(s + '\n'));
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
        pr: { type: 'string' },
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
    err(`${(e as Error).message}\n\n${HELP}`);
    return { code: 2 };
  }
  const { values: v, positionals } = parsed;
  if (v.help) return out(HELP), { code: 0 };
  if (v.version) return out(BRAND.version), { code: 0 };
  const command = positionals[0] ?? 'pr';
  const format = v.format ?? 'text';
  if (!['text', 'markdown', 'json'].includes(format)) {
    err('--format must be text, markdown or json');
    return { code: 2 };
  }

  try {
    const cwd = io.cwd ?? process.cwd();
    const config = loadConfig(resolve(cwd, v.config ?? BRAND.configFile));
    const table = loadPriceTable(v.prices ? resolve(cwd, v.prices) : config.pricesFile ? resolve(cwd, config.pricesFile) : undefined);

    if (command === 'prices') {
      out(format === 'json' ? JSON.stringify(table, null, 2) : `${table.source}\nretrieved ${table.retrieved}, effective ${table.effective}\n` +
        Object.entries(table.skus).map(([k, p]) => `  ${k.padEnd(22)} $${p.rate.toFixed(3)}/min  ${p.name}`).join('\n'));
      return { code: 0 };
    }

    const repoStr = v.repo ?? env.GITHUB_REPOSITORY;
    const [owner, name] = (repoStr ?? '').split('/');
    if (!owner || !name) throw new ConfigError('repository unknown: pass --repo owner/name or set GITHUB_REPOSITORY');
    const gh = new GitHub(owner, name, env.GITHUB_TOKEN, fetchFn);

    if (command === 'pr') {
      const prNumber = v.pr !== undefined ? Number(v.pr) : prFromEvent(env);
      if (!prNumber || !Number.isInteger(prNumber)) throw new ConfigError('PR number unknown: pass --pr N');
      const budget = v.budget !== undefined ? Number(v.budget) : undefined;
      if (budget !== undefined && !(budget >= 0)) throw new ConfigError('--budget must be a number of USD');
      const res = await prCost(gh, prNumber, config, table, budget);
      if (v.net) await addNet(gh, res.summary, now);
      const effectiveBudget = budget ?? config.budgetUsd;
      const md = prComment(res.summary, { pr: prNumber, table, budgetUsd: effectiveBudget, checkedAt: now });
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
      if (v.issue) {
        const issue = await gh.createIssue(`${BRAND.displayName}: week of ${w.since}`, md, [BRAND.weeklyIssueLabel]);
        outcome.issueUrl = issue.html_url;
      }
      if (format === 'json') out(JSON.stringify({ ...w, workflows: w.workflows.slice(0, top) }, null, 2));
      else if (format === 'markdown') out(md);
      else {
        out(`${w.since}..${w.until}: ${textSummary(w.totals).split('\n')[0]}`);
        w.workflows.slice(0, top).forEach((x, i) => out(`  ${i + 1}. ${usd(x.micros).padStart(8)}  ${oneLine(x.workflow)} (${x.runs} runs, rerun waste ${usd(x.rerunMicros)})`));
      }
      return outcome;
    }

    if (command === 'billing') {
      if (!v.org) throw new ConfigError('billing needs --org');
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

    err(`unknown command "${command}"\n\n${HELP}`);
    return { code: 2 };
  } catch (e) {
    const msg = oneLine((e as Error).message);
    err(e instanceof ConfigError ? `config error: ${msg}` : `error: ${msg}`);
    return { code: e instanceof ConfigError ? 2 : 1 };
  }
}
