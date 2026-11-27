import { appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { run } from './run.js';

/** Minimal GitHub Actions toolkit (no @actions/core dependency). */
export function getInput(name: string, env: NodeJS.ProcessEnv = process.env): string {
  return (env[`INPUT_${name.replace(/ /g, '_').toUpperCase()}`] ?? '').trim();
}

export function setOutput(name: string, value: string | number | boolean, env: NodeJS.ProcessEnv = process.env): void {
  if (!env.GITHUB_OUTPUT) return;
  const delim = `ghadelim_${randomUUID()}`;
  appendFileSync(env.GITHUB_OUTPUT, `${name}<<${delim}\n${value}\n${delim}\n`);
}

export function actionArgs(env: NodeJS.ProcessEnv = process.env): string[] {
  const mode = getInput('mode', env) || 'pr';
  const args = [mode, '--format', 'text'];
  const opt = (input: string, flag = `--${input}`) => {
    const v = getInput(input, env);
    if (v) args.push(flag, v);
  };
  opt('config');
  opt('prices');
  if (mode === 'pr') {
    opt('pr');
    opt('budget');
    opt('comment-author');
    if ((getInput('comment', env) || 'true') === 'true') args.push('--comment');
    if (getInput('net', env) === 'true') args.push('--net');
  } else if (mode === 'weekly') {
    opt('days');
    opt('top');
    if (getInput('issue', env) === 'true') args.push('--issue');
    if (getInput('net', env) === 'true') args.push('--net');
  } else if (mode === 'billing') {
    opt('org');
  }
  return args;
}

export async function main(env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const runEnv = { ...env };
  const token = getInput('github-token', env);
  if (token) runEnv.GITHUB_TOKEN = token;
  const o = await run(actionArgs(env), { env: runEnv, cwd: env.GITHUB_WORKSPACE });
  if (o.costUsd !== undefined) setOutput('cost-usd', o.costUsd.toFixed(4), env);
  if (o.wasteUsd !== undefined) setOutput('waste-usd', o.wasteUsd.toFixed(4), env);
  if (o.netUsd !== undefined) setOutput('net-usd', o.netUsd.toFixed(4), env);
  if (o.commentError) process.stdout.write(`::warning::PR comment not posted (the budget gate still ran); see the log\n`);
  setOutput('over-budget', Boolean(o.overBudget), env);
  if (o.issueUrl) setOutput('issue-url', o.issueUrl, env);
  if (o.markdown && env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, o.markdown + '\n');
  if (o.overBudget) process.stdout.write(`::error::CI cost $${o.costUsd!.toFixed(2)} is over budget\n`);
  return o.code;
}

if (process.env.GITHUB_ACTIONS === 'true' && !process.env.VITEST) {
  process.exitCode = await main();
}
