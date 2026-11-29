import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import type { RunnerMapValue } from './prices.js';

export interface CicostConfig {
  budgetUsd?: number;
  runnerMap: Record<string, RunnerMapValue>;
  ignoreWorkflows: string[];
  weekly: { days: number; top: number };
  pricesFile?: string;
  maxRuns: number;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export const DEFAULT_CONFIG: CicostConfig = {
  runnerMap: {},
  ignoreWorkflows: [],
  weekly: { days: 7, top: 5 },
  maxRuns: 500,
};

/**
 * `ignore_workflows`: workflow FILES (`.github/workflows/tollbook-pr.yml`, or just
 * `tollbook-pr.yml`) or numeric workflow ids, never display names. A workflow's `name:` is set by
 * whoever edits the file, a PR included, so a name would let a PR rename its expensive workflow
 * to an ignored one and drop its cost (and pass the budget gate).
 */
function ignoreList(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ConfigError('ignore_workflows must be a list of workflow files (e.g. .github/workflows/tollbook-pr.yml) or workflow ids');
  return v.map((e) => {
    const s = String(e).trim();
    if (/^\d+$/.test(s) || /\.ya?ml$/i.test(s)) return s;
    throw new ConfigError(
      `ignore_workflows entry "${s}" is not a workflow file or id: since 0.5.0 workflows are matched by their file (e.g. .github/workflows/tollbook-pr.yml), not by name, which a PR can change`,
    );
  });
}

/** True when `entries` names the run's workflow file (full path or file name) or its numeric id. */
export function isIgnored(run: { path?: string; workflow_id?: number }, entries: readonly string[]): boolean {
  if (!entries.length) return false;
  const path = (run.path ?? '').replace(/@.*$/, '');
  const file = path.split('/').pop() ?? '';
  return entries.some((e) => (/^\d+$/.test(e) ? run.workflow_id !== undefined && run.workflow_id !== 0 && run.workflow_id === Number(e) : path !== '' && (e === path || (!e.includes('/') && e === file))));
}

export function parseConfig(text: string): CicostConfig {
  let raw: any;
  try {
    raw = parse(text) ?? {};
  } catch (e) {
    throw new ConfigError(`could not parse YAML: ${(e as Error).message}`);
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new ConfigError('config must be a mapping');
  const budget = raw.budget_usd;
  if (budget !== undefined && (typeof budget !== 'number' || budget < 0)) throw new ConfigError('budget_usd must be a positive number');
  const runnerMap: Record<string, RunnerMapValue> = {};
  for (const [k, v] of Object.entries(raw.runner_map ?? {})) {
    if (typeof v !== 'string' && typeof v !== 'number') throw new ConfigError(`runner_map.${k} must be a SKU, "self-hosted" or a USD/min rate`);
    runnerMap[k] = v;
  }
  return {
    budgetUsd: budget,
    runnerMap,
    ignoreWorkflows: ignoreList(raw.ignore_workflows),
    weekly: { days: Number(raw.weekly?.days ?? 7), top: Number(raw.weekly?.top ?? 5) },
    pricesFile: raw.prices_file,
    maxRuns: Number(raw.max_runs ?? 500),
  };
}

/** The config file is optional; a missing file means defaults. */
export function loadConfig(path: string): CicostConfig {
  if (!existsSync(path)) return { ...DEFAULT_CONFIG };
  return parseConfig(readFileSync(path, 'utf8'));
}
