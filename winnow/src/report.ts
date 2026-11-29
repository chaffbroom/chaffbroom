import { BRAND } from './brand.js';
import { formatAge } from './duration.js';
import { mdText, oneLine } from './markdown.js';
import type { Plan } from './winnow.js';
import { TERMS, type Platform } from './hosts.js';
import type { ApplyResult, Verdict } from './types.js';

export type Format = 'text' | 'markdown' | 'json';

function prCell(v: Verdict, platform: Platform = 'github'): string {
  const ref = TERMS[platform].ref;
  if (v.pr) return `${ref}${v.pr.number} ${v.pr.state === 'closed' ? (v.pr.merged ? 'merged' : 'closed') : 'open'}`;
  if (v.prNumber !== undefined) return `${ref}${v.prNumber} ?`;
  return '-';
}

function rows(verdicts: Verdict[], results?: ApplyResult[], platform?: Platform) {
  const res = new Map(results?.map((r) => [r.verdict, r]));
  return verdicts.map((v) => {
    const r = res.get(v);
    const outcome = r ? (r.deleted ? 'deleted' : `failed: ${r.error}`) : v.action;
    return {
      provider: v.resource.provider,
      name: v.resource.name,
      pr: prCell(v, platform),
      age: formatAge(v.ageMs),
      reasons: v.reasons.join(', ') || '-',
      action: outcome + (v.note && !r ? ` (${v.note})` : ''),
    };
  });
}

function summaryLine(p: Plan, results?: ApplyResult[]): string {
  const orphans = p.verdicts.filter((v) => v.orphan).length;
  const toDelete = p.verdicts.filter((v) => v.action === 'delete').length;
  const reportOnly = p.verdicts.filter((v) => v.action === 'report-only').length;
  const parts = [`${p.verdicts.length} preview resources`, `${orphans} orphans`, `${toDelete} to delete`];
  if (reportOnly) parts.push(`${reportOnly} report-only`);
  if (results) {
    parts.push(`${results.filter((r) => r.deleted).length} deleted`);
    const failed = results.filter((r) => !r.deleted).length;
    if (failed) parts.push(`${failed} failed`);
  }
  if (p.errors.length) parts.push(`${p.errors.length} provider errors`);
  return parts.join(' · ');
}

export function render(p: Plan, format: Format, opts: { results?: ApplyResult[]; showKept?: boolean } = {}): string {
  const shown = opts.showKept ? p.verdicts : p.verdicts.filter((v) => v.orphan);
  if (format === 'json') {
    return JSON.stringify(
      {
        tool: BRAND.product,
        version: BRAND.version,
        generatedAt: p.generatedAt.toISOString(),
        platform: p.platform ?? 'github',
        mode: opts.results ? 'apply' : 'plan',
        summary: summaryLine(p, opts.results),
        verdicts: p.verdicts.map((v) => {
          const r = opts.results?.find((x) => x.verdict === v);
          return {
            provider: v.resource.provider,
            id: v.resource.id,
            name: v.resource.name,
            url: v.resource.url,
            createdAt: v.resource.createdAt?.toISOString() ?? null,
            ageHours: v.ageMs === null ? null : Math.round(v.ageMs / 360_000) / 10,
            pr: v.pr ?? (v.prNumber !== undefined ? { number: v.prNumber } : null),
            orphan: v.orphan,
            reasons: v.reasons,
            action: v.action,
            note: v.note,
            result: r ? { deleted: r.deleted, error: r.error } : undefined,
          };
        }),
        errors: p.errors,
        notes: p.notes,
      },
      null,
      2,
    );
  }
  const table = rows(shown, opts.results, p.platform);
  const header = ['provider', 'name', 'pr', 'age', 'reasons', 'action'] as const;
  const title = `${BRAND.displayName} ${opts.results ? 'apply' : 'plan'}: ${summaryLine(p, opts.results)}`;
  const errs = p.errors.map((e) => `error: ${e.provider}: ${e.error}`);

  if (format === 'markdown') {
    // Resource names, branches and provider error text are not ours: every cell and error line
    // goes through mdText (no HTML, no Markdown, no @mentions, one line).
    const lines = [`### ${title}`, ''];
    if (table.length) {
      lines.push(`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`);
      for (const r of table) lines.push(`| ${header.map((h) => mdText(r[h])).join(' | ')} |`);
    } else lines.push('No orphaned preview environments.');
    if (errs.length) lines.push('', ...errs.map((e) => `- ${mdText(e)}`));
    if (p.notes.length) lines.push('', ...p.notes.map((n) => `- ${mdText(n)}`));
    if (!opts.results && table.some((r) => r.action.startsWith('delete'))) {
      lines.push('', '_Plan only. Run `apply --yes` to delete._');
    }
    return lines.join('\n');
  }

  // Text goes to the Actions log: one line per row (oneLine drops newlines and control characters),
  // so a hostile name can never start a line with a `::workflow-command::`.
  const widths = header.map((h) => Math.min(60, Math.max(h.length, ...table.map((r) => oneLine(r[h]).length))));
  const fmt = (cells: string[]) => cells.map((c, i) => oneLine(c).slice(0, 60).padEnd(widths[i]!)).join('  ').trimEnd();
  const lines = [title, ''];
  if (table.length) {
    lines.push(fmt([...header]), fmt(widths.map((w) => '-'.repeat(w))));
    for (const r of table) lines.push(fmt(header.map((h) => r[h])));
  } else lines.push('No orphaned preview environments.');
  if (errs.length) lines.push('', ...errs.map(oneLine));
  if (p.notes.length) lines.push('', ...p.notes.map((n) => oneLine(`note: ${n}`)));
  return lines.join('\n');
}
