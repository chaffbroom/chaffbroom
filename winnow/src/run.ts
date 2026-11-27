import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BRAND } from './brand.js';
import { ConfigError, loadConfig } from './config.js';
import type { FetchLike } from './http.js';
import { oneLine } from './markdown.js';
import { apply, plan } from './winnow.js';
import { render, type Format } from './report.js';
import { PROVIDER_IDS, type ProviderId } from './types.js';

export const HELP = `${BRAND.displayName} ${BRAND.version}: find and delete orphaned preview environments.

Usage:
  ${BRAND.product} plan  [options]          List orphans (default; changes nothing)
  ${BRAND.product} apply --yes [options]    Delete orphans marked "delete"

Options:
  -c, --config <path>      Config file (default ${BRAND.configFile})
  -f, --format <fmt>       text | markdown | json (default text)
      --pr <number>        Only resources mapped to this PR (for the on-close workflow)
  -p, --provider <id>      Limit to provider(s); repeatable. One of: ${PROVIDER_IDS.join(', ')}
      --show-kept          Also list resources that are kept
      --max-deletes <n>    Stop after n deletions (apply only)
      --reap-open          Let TTL delete previews of PRs that are still open (default: never)
      --fail-on-orphans    Exit 1 from plan when deletable orphans exist
      --yes                Required by apply
  -h, --help | -v, --version

Tokens are read from the environment: GITHUB_TOKEN, NEON_API_KEY, SUPABASE_ACCESS_TOKEN,
VERCEL_TOKEN, FLY_API_TOKEN, RAILWAY_TOKEN, CLOUDFLARE_API_TOKEN (each overridable with token_env).
A provider whose token is missing is skipped and reported; the others still run (exit 1).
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
  orphans: number;
  toDelete: number;
  deleted: number;
  failed: number;
  markdown: string;
  /** Providers that could not be set up or listed (missing token, API error). */
  providerErrors: number;
}

/** CLI entry as a function: returns the exit code and counts instead of exiting. */
export async function run(argv: string[], io: RunIO = {}): Promise<RunOutcome> {
  const out = io.stdout ?? ((s) => process.stdout.write(s + '\n'));
  const err = io.stderr ?? ((s) => process.stderr.write(s + '\n'));
  const outcome: RunOutcome = { code: 0, orphans: 0, toDelete: 0, deleted: 0, failed: 0, markdown: '', providerErrors: 0 };
  let args;
  try {
    args = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: 'string', short: 'c' },
        format: { type: 'string', short: 'f' },
        pr: { type: 'string' },
        provider: { type: 'string', short: 'p', multiple: true },
        'show-kept': { type: 'boolean' },
        'max-deletes': { type: 'string' },
        'fail-on-orphans': { type: 'boolean' },
        'reap-open': { type: 'boolean' },
        yes: { type: 'boolean', short: 'y' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (e) {
    err(`${(e as Error).message}\n\n${HELP}`);
    return { ...outcome, code: 2 };
  }
  const { values, positionals } = args;
  if (values.help) return out(HELP), outcome;
  if (values.version) return out(BRAND.version), outcome;

  const command = positionals[0] ?? 'plan';
  if (command !== 'plan' && command !== 'apply') {
    err(`unknown command "${command}"\n\n${HELP}`);
    return { ...outcome, code: 2 };
  }
  const format = (values.format ?? 'text') as Format;
  if (!['text', 'markdown', 'json'].includes(format)) {
    err(`--format must be text, markdown or json`);
    return { ...outcome, code: 2 };
  }
  if (command === 'apply' && !values.yes) {
    err('apply deletes resources; re-run with --yes to confirm (run "plan" first to review).');
    return { ...outcome, code: 2 };
  }
  const providers = (values.provider ?? []) as ProviderId[];
  for (const p of providers) {
    if (!(PROVIDER_IDS as readonly string[]).includes(p)) {
      err(`unknown provider "${p}"`);
      return { ...outcome, code: 2 };
    }
  }
  const pr = values.pr !== undefined ? Number(values.pr) : undefined;
  if (pr !== undefined && !Number.isInteger(pr)) {
    err('--pr must be a number');
    return { ...outcome, code: 2 };
  }

  try {
    const env = io.env ?? process.env;
    const config = await loadConfig(resolve(io.cwd ?? process.cwd(), values.config ?? BRAND.configFile), env);
    const reapOpen = values['reap-open'] ? true : undefined;
    const p = await plan({ config, env, fetch: io.fetch, now: io.now, pr, providers, reapOpen });
    outcome.providerErrors = p.errors.length;
    outcome.orphans = p.verdicts.filter((v) => v.orphan).length;
    outcome.toDelete = p.verdicts.filter((v) => v.action === 'delete').length;
    let results;
    if (command === 'apply') {
      const max = values['max-deletes'] !== undefined ? Number(values['max-deletes']) : undefined;
      results = await apply(p, { yes: true, maxDeletes: max });
      outcome.deleted = results.filter((r) => r.deleted).length;
      outcome.failed = results.filter((r) => !r.deleted).length;
    }
    out(render(p, format, { results, showKept: values['show-kept'] }));
    outcome.markdown = render(p, 'markdown', { results, showKept: values['show-kept'] });
    if (p.errors.length || outcome.failed) outcome.code = 1;
    else if (command === 'plan' && values['fail-on-orphans'] && outcome.toDelete > 0) outcome.code = 1;
    return outcome;
  } catch (e) {
    const msg = oneLine((e as Error).message);
    err(e instanceof ConfigError ? `config error: ${msg}` : `error: ${msg}`);
    return { ...outcome, code: e instanceof ConfigError ? 2 : 1 };
  }
}
