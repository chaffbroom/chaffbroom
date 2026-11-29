import { BRAND } from './brand.js';
import type { CostSummary, WeeklySummary } from './cost.js';
import { mdCode, mdText, oneLine } from './markdown.js';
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

export function priceFootnote(t: PriceTable): string {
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
  const lines = [
    BRAND.commentMarker,
    `### ${BRAND.displayName}: ${usd(s.totalMicros)} for this PR`,
    ...netLine(s),
    '',
    `${plural(s.runs, 'workflow run')} · ${s.minutes} billable minutes · ${s.rerunRuns} rerun${s.rerunRuns === 1 ? '' : 's'} · ${s.cancelledRuns} cancelled`,
    '',
    `**Waste:** ${usd(waste)} (reruns ${usd(s.byBucket.rerun.micros)} / ${s.byBucket.rerun.minutes} min, cancelled ${usd(s.byBucket.cancelled.micros)} / ${s.byBucket.cancelled.minutes} min)` +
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
    lines.push('', '| Workflow / job | Runner | Executions | Minutes | Cost | Waste |', '| --- | --- | ---: | ---: | ---: | ---: |');
    for (const j of top) {
      lines.push(`| ${cell(j.workflow)} / ${cell(j.job)} | ${cell(j.runner)} | ${j.executions} | ${j.minutes} | ${usd(j.micros)} | ${j.wasteMicros ? usd(j.wasteMicros) : '-'} |`);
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

export function weeklyMarkdown(w: WeeklySummary, table: PriceTable, top = 5): string {
  const t = w.totals;
  const lines = [
    `### ${BRAND.displayName}: weekly summary ${w.since} to ${w.until}`,
    '',
    `**${usd(t.totalMicros)}** across ${plural(t.runs, 'run')}, ${t.minutes} billable minutes.`,
    ...netLine(t),
    '',
    `**Rerun waste: ${usd(t.byBucket.rerun.micros)}** (${t.byBucket.rerun.minutes} min) · cancelled: ${usd(t.byBucket.cancelled.micros)} (${t.byBucket.cancelled.minutes} min) · failed: ${usd(t.byBucket.failed.micros)}`,
    '',
    `#### Top ${top} most expensive workflows`,
    '',
    '| # | Workflow | Runs | Minutes | Cost | Rerun waste | Cancelled |',
    '| ---: | --- | ---: | ---: | ---: | ---: | ---: |',
  ];
  w.workflows.slice(0, top).forEach((x, i) => {
    lines.push(`| ${i + 1} | ${cell(x.workflow)} | ${x.runs} | ${x.minutes} | ${usd(x.micros)} | ${usd(x.rerunMicros)} | ${usd(x.cancelledMicros)} |`);
  });
  if (!w.workflows.length) lines.push('| - | no runs | 0 | 0 | $0.00 | $0.00 | $0.00 |');
  if (w.prs.length) {
    lines.push('', `#### Most expensive PRs`, '');
    for (const p of w.prs.slice(0, top)) lines.push(`- #${p.number}: ${usd(p.micros)} over ${p.runs} run${p.runs === 1 ? '' : 's'}`);
  }
  if (t.bySku.length) {
    lines.push('', '#### By runner', '');
    for (const s of t.bySku) lines.push(`- ${cell(s.sku)}: ${s.minutes} min, ${usd(s.micros)}`);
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
    `total ${usd(s.totalMicros)} · ${s.minutes} min · ${plural(s.runs, 'run')} · rerun waste ${usd(s.byBucket.rerun.micros)} · cancelled ${usd(s.byBucket.cancelled.micros)}` +
      (s.byBucket.failed.micros ? ` · failed runs ${usd(s.byBucket.failed.micros)}` : '') +
      (s.net ? ` · ≈ net ${usd(s.net.micros)} (${(s.net.factor * 100).toFixed(0)}% of list, ${s.net.month})` : ''),
  ];
  // Log lines: oneLine() so a hostile workflow/job name cannot start a line with a ::command::.
  for (const j of s.jobs.filter((x) => x.minutes > 0)) {
    lines.push(`  ${usd(j.micros).padStart(8)}  ${String(j.minutes).padStart(5)} min  ${oneLine(j.workflow)} / ${oneLine(j.job)}  [${oneLine(j.runner)}]`);
  }
  for (const w of s.warnings) lines.push(`warning: ${oneLine(w)}`);
  return lines.join('\n');
}
