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
    ignoreWorkflows: Array.isArray(raw.ignore_workflows) ? raw.ignore_workflows.map(String) : [],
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
