import { BRAND } from './brand.js';
import type { CostSummary, WeeklySummary } from './cost.js';
import { mdCode, mdText, oneLine } from './markdown.js';
import type { Platform } from './hosts.js';
import type { PriceTable } from './prices.js';

export function usd(micros: number): string {
  if (micros === 0) return '$0.00';
  if (micros > 0 && micros < 5_000) return '<$0.01';
  return `$${(micros / 1_000_000).toFixed(2)}`;
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[i]}`;
}

// Workflow and job names, runner labels, runner_map values and warnings that quote them are not
// ours (anyone who can push a workflow file picks them): everything untrusted goes through mdText
// / mdCode from markdown.ts, so no input can inject HTML, Markdown, @mentions or a forged marker.
const cell = (s: string) => mdText(s, 200);

/** Minutes as the platforms count them: whole on GitHub, to one decimal on GitLab and Bitbucket. */
export function minutes(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/**
 * The marker that starts the sticky comment. GitLab hides HTML comments like GitHub; Bitbucket
 * shows them as text, so there it is an empty Markdown link reference, which renders as nothing.
 */
export function stickyMarker(platform: Platform = 'github'): string {
  if (platform !== 'bitbucket') return BRAND.commentMarker;
  const id = /<!--\s*(.*?)\s*-->/.exec(BRAND.commentMarker)?.[1] ?? 'tollbook';
  return `[//]: # (${id})`;
}

/** What a platform calls its runs and changes. */
export function words(platform: Platform = 'github') {
  return platform === 'gitlab'
    ? { pr: 'MR', prs: 'MRs', ref: '!', run: 'pipeline', workflow: 'Pipeline', workflows: 'pipelines' }
    : platform === 'bitbucket'
      ? { pr: 'PR', prs: 'PRs', ref: '#', run: 'pipeline', workflow: 'Pipeline', workflows: 'pipelines' }
      : { pr: 'PR', prs: 'PRs', ref: '#', run: 'workflow run', workflow: 'Workflow', workflows: 'workflows' };
}

/** "12.5 compute minutes + 3 min on your own runners", for GitLab and Bitbucket. */
function platformMinutes(s: CostSummary, t: PriceTable): string {
  const own = s.ownMinutes > 0 ? ` + ${minutes(s.ownMinutes)} min on your own runners` : '';
  return `${minutes(s.hostedMinutes)} ${t.unit ?? 'minutes'}${own}`;
}

export function priceFootnote(t: PriceTable): string {
  if (t.footnote) return `${t.footnote} Table retrieved ${t.retrieved}.`;
  return (
    `List prices effective ${t.effective} (source: ${t.source}, retrieved ${t.retrieved}). ` +
    `Per job, rounded up to the minute. Self-hosted runners counted at $${t.selfHosted.rate.toFixed(3)}/min. ` +
    `Plan-included minutes are not deducted.`
  );
}

export interface PrCommentOptions {
  pr: number;
  table: PriceTable;
  budgetUsd?: number;
  topJobs?: number;
  /** When the numbers were taken (shown with the budget line: later runs are not in them). */
  checkedAt?: Date;
  platform?: Platform;
}

function netLine(s: CostSummary): string[] {
  if (!s.net) return [];
  return [
    '',
    `≈ **${usd(s.net.micros)} net** of plan-included minutes and discounts (this repo's net/gross ratio ${(s.net.factor * 100).toFixed(0)}% for ${s.net.month} from GitHub's billing usage report; an estimate).`,
  ];
}

export function prComment(s: CostSummary, o: PrCommentOptions): string {
  const waste = s.byBucket.rerun.micros + s.byBucket.cancelled.micros;
  const over = o.budgetUsd !== undefined && s.totalMicros > Math.round(o.budgetUsd * 1_000_000);
  const w = words(o.platform);
  const github = (o.platform ?? 'github') === 'github';
  const lines = [
    stickyMarker(o.platform),
    `### ${BRAND.displayName}: ${usd(s.totalMicros)} for this ${w.pr}`,
    ...netLine(s),
    '',
    github
      ? `${plural(s.runs, 'workflow run')} · ${s.minutes} billable minutes · ${s.rerunRuns} rerun${s.rerunRuns === 1 ? '' : 's'} · ${s.cancelledRuns} cancelled`
      : `${plural(s.runs, w.run)} · ${platformMinutes(s, o.table)} · ${plural(s.byBucket.rerun.jobs, github ? 'rerun' : 'retried job')} · ${s.cancelledRuns} cancelled`,
    '',
    `**Waste:** ${usd(waste)} (${github ? 'reruns' : 'retried jobs'} ${usd(s.byBucket.rerun.micros)} / ${minutes(s.byBucket.rerun.minutes)} min, cancelled ${usd(s.byBucket.cancelled.micros)} / ${minutes(s.byBucket.cancelled.minutes)} min)` +
      (s.byBucket.failed.micros ? ` · failed runs ${usd(s.byBucket.failed.micros)}` : ''),
  ];
  if (o.budgetUsd !== undefined) {
    lines.push('', over ? `**Over budget:** ${usd(s.totalMicros)} > $${o.budgetUsd.toFixed(2)}` : `Budget: $${o.budgetUsd.toFixed(2)} (within)`);
    lines.push(
      '',
      `<sub>Budget checked against list price${o.checkedAt ? ` at ${o.checkedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC` : ''}: runs that were still going, and runs that start later (other workflows, reruns), count from the next check.</sub>`,
    );
  }
  const top = s.jobs.filter((j) => j.minutes > 0).slice(0, o.topJobs ?? 15);
  if (top.length) {
    lines.push('', `| ${w.workflow} / ${github ? 'job' : o.platform === 'bitbucket' ? 'step' : 'job'} | Runner | Executions | Minutes | Cost | Waste |`, '| --- | --- | ---: | ---: | ---: | ---: |');
    for (const j of top) {
      lines.push(`| ${cell(j.workflow)} / ${cell(j.job)} | ${cell(j.runner)} | ${j.executions} | ${minutes(j.minutes)} | ${usd(j.micros)} | ${j.wasteMicros ? usd(j.wasteMicros) : '-'} |`);
    }
    const rest = s.jobs.filter((j) => j.minutes > 0).length - top.length;
    if (rest > 0) lines.push('', `_${rest} more jobs not shown._`);
  }
  if (s.cache) {
    lines.push(
      '',
      `Cache: ${s.cache.entries} entr${s.cache.entries === 1 ? 'y' : 'ies'} for ${mdCode(s.cache.ref)} (${bytes(s.cache.bytes)})` +
        (s.cache.lastAccessedAt ? `, last used ${mdText(s.cache.lastAccessedAt)}` : '') +
        '. GitHub does not expose cache hit/miss through the API.',
    );
  }
  for (const w of s.warnings) lines.push('', `> ${mdText(w, 1000)}`);
  lines.push('', `<sub>${mdText(priceFootnote(o.table), 1000)}</sub>`);
  return lines.join('\n');
}

export function weeklyMarkdown(w: WeeklySummary, table: PriceTable, top = 5, platform: Platform = 'github'): string {
  const t = w.totals;
  const v = words(platform);
  const github = platform === 'github';
  const lines = [
    `### ${BRAND.displayName}: weekly summary ${w.since} to ${w.until}`,
    '',
    github ? `**${usd(t.totalMicros)}** across ${plural(t.runs, 'run')}, ${t.minutes} billable minutes.` : `**${usd(t.totalMicros)}** across ${plural(t.runs, v.run)}, ${platformMinutes(t, table)}.`,
    ...netLine(t),
    '',
    `**${github ? 'Rerun' : 'Retried-job'} waste: ${usd(t.byBucket.rerun.micros)}** (${minutes(t.byBucket.rerun.minutes)} min) · cancelled: ${usd(t.byBucket.cancelled.micros)} (${minutes(t.byBucket.cancelled.minutes)} min) · failed: ${usd(t.byBucket.failed.micros)}`,
    '',
    `#### Top ${top} most expensive ${v.workflows}`,
    '',
    `| # | ${v.workflow} | Runs | Minutes | Cost | ${github ? 'Rerun' : 'Retried'} waste | Cancelled |`,
    '| ---: | --- | ---: | ---: | ---: | ---: | ---: |',
  ];
  w.workflows.slice(0, top).forEach((x, i) => {
    lines.push(`| ${i + 1} | ${cell(x.workflow)} | ${x.runs} | ${minutes(x.minutes)} | ${usd(x.micros)} | ${usd(x.rerunMicros)} | ${usd(x.cancelledMicros)} |`);
  });
  if (!w.workflows.length) lines.push('| - | no runs | 0 | 0 | $0.00 | $0.00 | $0.00 |');
  if (w.prs.length) {
    lines.push('', `#### Most expensive ${v.prs}`, '');
    for (const p of w.prs.slice(0, top)) lines.push(`- ${v.ref}${p.number}: ${usd(p.micros)} over ${p.runs} run${p.runs === 1 ? '' : 's'}`);
  }
  if (t.bySku.length) {
    lines.push('', '#### By runner', '');
    for (const s of t.bySku) lines.push(`- ${cell(s.sku)}: ${minutes(s.minutes)} min, ${usd(s.micros)}`);
  }
  for (const warn of t.warnings) lines.push('', `> ${mdText(warn, 1000)}`);
  lines.push('', `<sub>${mdText(priceFootnote(table), 1000)}</sub>`);
  return lines.join('\n');
}

/** "1 run", "2 runs". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function textSummary(s: CostSummary): string {
  const lines = [
    `total ${usd(s.totalMicros)} · ${minutes(s.minutes)} min · ${plural(s.runs, 'run')} · rerun waste ${usd(s.byBucket.rerun.micros)} · cancelled ${usd(s.byBucket.cancelled.micros)}` +
      (s.byBucket.failed.micros ? ` · failed runs ${usd(s.byBucket.failed.micros)}` : '') +
      (s.net ? ` · ≈ net ${usd(s.net.micros)} (${(s.net.factor * 100).toFixed(0)}% of list, ${s.net.month})` : ''),
  ];
  // Log lines: oneLine() so a hostile workflow/job name cannot start a line with a ::command::.
  for (const j of s.jobs.filter((x) => x.minutes > 0)) {
    lines.push(`  ${usd(j.micros).padStart(8)}  ${minutes(j.minutes).padStart(5)} min  ${oneLine(j.workflow)} / ${oneLine(j.job)}  [${oneLine(j.runner)}]`);
  }
  for (const w of s.warnings) lines.push(`warning: ${oneLine(w)}`);
  return lines.join('\n');
}
