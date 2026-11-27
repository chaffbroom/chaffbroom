import { appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { run } from './run.js';

/** Minimal GitHub Actions toolkit (no @actions/core dependency). */
export function getInput(name: string, env: NodeJS.ProcessEnv = process.env): string {
  return (env[`INPUT_${name.replace(/ /g, '_').toUpperCase()}`] ?? '').trim();
}

export function setOutput(name: string, value: string | number, env: NodeJS.ProcessEnv = process.env): void {
  const file = env.GITHUB_OUTPUT;
  if (!file) return;
  const delim = `ghadelim_${randomUUID()}`;
  appendFileSync(file, `${name}<<${delim}\n${value}\n${delim}\n`);
}

export function appendSummary(markdown: string, env: NodeJS.ProcessEnv = process.env): void {
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, markdown + '\n');
}

export function actionArgs(env: NodeJS.ProcessEnv = process.env): string[] {
  const mode = getInput('mode', env) || 'plan';
  const args = [mode, '--format', getInput('format', env) || 'text'];
  const config = getInput('config', env);
  if (config) args.push('--config', config);
  const pr = getInput('pr', env);
  if (pr) args.push('--pr', pr);
  for (const p of getInput('providers', env).split(/[\s,]+/).filter(Boolean)) args.push('--provider', p);
  const max = getInput('max-deletes', env);
  if (max) args.push('--max-deletes', max);
  if (getInput('yes', env) === 'true') args.push('--yes');
  if (getInput('fail-on-orphans', env) === 'true') args.push('--fail-on-orphans');
  if (getInput('reap-open', env) === 'true') args.push('--reap-open');
  return args;
}

export async function main(env: NodeJS.ProcessEnv = process.env): Promise<number> {
  // Action inputs carry tokens as inputs; expose them under the names the providers read.
  const tokenInputs: Record<string, string> = {
    'github-token': 'GITHUB_TOKEN',
    'neon-api-key': 'NEON_API_KEY',
    'supabase-access-token': 'SUPABASE_ACCESS_TOKEN',
    'vercel-token': 'VERCEL_TOKEN',
    'fly-api-token': 'FLY_API_TOKEN',
    'railway-token': 'RAILWAY_TOKEN',
    'cloudflare-api-token': 'CLOUDFLARE_API_TOKEN',
  };
  const runEnv = { ...env };
  for (const [input, name] of Object.entries(tokenInputs)) {
    const v = getInput(input, env);
    if (v) runEnv[name] = v;
  }
  const outcome = await run(actionArgs(env), { env: runEnv, cwd: env.GITHUB_WORKSPACE });
  setOutput('orphans', outcome.orphans, env);
  setOutput('to-delete', outcome.toDelete, env);
  setOutput('deleted', outcome.deleted, env);
  setOutput('failed', outcome.failed, env);
  setOutput('provider-errors', outcome.providerErrors, env);
  if (outcome.markdown) appendSummary(outcome.markdown, env);
  if (outcome.code !== 0) {
    const what = outcome.code === 2 ? 'usage/config error' : outcome.providerErrors ? `${outcome.providerErrors} provider(s) failed; see the job summary` : 'deletions failed or orphans found; see the job summary';
    process.stdout.write(`::error::${what}\n`);
  }
  return outcome.code;
}

// Run only when executed as the Action entry, not when imported by tests.
if (process.env.GITHUB_ACTIONS === 'true' && !process.env.VITEST) {
  process.exitCode = await main();
}
