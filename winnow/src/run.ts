import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BRAND } from './brand.js';
import { ConfigError, loadConfig } from './config.js';
import { apiFor, originRepo } from './hosts.js';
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
  -f, --format <fmt>       text | markdown | json (default text); with json, errors are JSON too
      --pr <number>        Only resources mapped to this PR or MR (for the on-close workflow); --mr is the same
  -p, --provider <id>      Limit to provider(s); repeatable. One of: ${PROVIDER_IDS.join(', ')}
      --show-kept          Also list resources that are kept
      --max-deletes <n>    Stop after n deletions (apply only)
      --reap-open          Let TTL delete previews of PRs that are still open (default: never)
      --fail-on-orphans    Exit 1 from plan when deletable orphans exist
      --yes                Required by apply
  -h, --help | -v, --version

The repository is github.repo, gitlab.project or bitbucket.repo in the config, else the CI's own
variables (GitHub Actions, GitLab CI, Bitbucket Pipelines), else the origin of this clone.
Tokens are read from the environment: GITHUB_TOKEN, GITLAB_TOKEN, BITBUCKET_TOKEN (with
BITBUCKET_EMAIL for an Atlassian API token), NEON_API_KEY, SUPABASE_ACCESS_TOKEN,
VERCEL_TOKEN, FLY_API_TOKEN, RAILWAY_TOKEN, CLOUDFLARE_API_TOKEN, GITLAB_TOKEN for
gitlab_environments (each overridable with token_env).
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

/** `--format json`, `-f json` or `--format=json` in argv, read before the flags are parsed. */
export function wantsJson(argv: string[]): boolean {
  return argv.some((a, i) => a === '--format=json' || a === '-fjson' || ((a === '--format' || a === '-f') && argv[i + 1] === 'json'));
}

/** CLI entry as a function: returns the exit code and counts instead of exiting. */
export async function run(argv: string[], io: RunIO = {}): Promise<RunOutcome> {
  const out = io.stdout ?? ((s) => process.stdout.write(s + '\n'));
  const err = io.stderr ?? ((s) => process.stderr.write(s + '\n'));
  const outcome: RunOutcome = { code: 0, orphans: 0, toDelete: 0, deleted: 0, failed: 0, markdown: '', providerErrors: 0 };
  // With --format json an error is also one JSON object on stdout, so a caller that parses
  // stdout gets JSON either way. The text stays on stderr for people.
  const json = wantsJson(argv);
  const fail = (code: number, message: string, kind = code === 2 ? 'usage' : 'error'): RunOutcome => {
    if (json) out(JSON.stringify({ error: { kind, message: oneLine(message.split('\n\n')[0] ?? message) }, code }));
    err(message);
    return { ...outcome, code };
  };
  let args;
  try {
    args = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: 'string', short: 'c' },
        format: { type: 'string', short: 'f' },
        pr: { type: 'string' },
        mr: { type: 'string' },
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
    return fail(2, `${(e as Error).message}\n\n${HELP}`);
  }
  const { values, positionals } = args;
  if (values.help) return out(HELP), outcome;
  if (values.version) return out(BRAND.version), outcome;

  const command = positionals[0] ?? 'plan';
  if (command !== 'plan' && command !== 'apply') {
    return fail(2, `unknown command "${command}"\n\n${HELP}`);
  }
  const format = (values.format ?? 'text') as Format;
  if (!['text', 'markdown', 'json'].includes(format)) {
    return fail(2, `--format must be text, markdown or json`);
  }
  if (command === 'apply' && !values.yes) {
    return fail(2, 'apply deletes resources; re-run with --yes to confirm (run "plan" first to review).');
  }
  const providers = (values.provider ?? []) as ProviderId[];
  for (const p of providers) {
    if (!(PROVIDER_IDS as readonly string[]).includes(p)) {
      return fail(2, `unknown provider "${p}"`);
    }
  }
  const prArg = values.pr ?? values.mr;
  if (prArg !== undefined && !/^[1-9]\d{0,9}$/.test(prArg)) {
    return fail(2, '--pr must be a PR (MR) number');
  }
  const pr = prArg !== undefined ? Number(prArg) : undefined;
  const maxArg = values['max-deletes'];
  if (maxArg !== undefined && !/^\d{1,9}$/.test(maxArg)) {
    return fail(2, `--max-deletes must be a whole number 0 or more, got "${oneLine(maxArg)}"`);
  }
  const max = maxArg !== undefined ? Number(maxArg) : undefined;

  try {
    const env = io.env ?? process.env;
    const cwd = io.cwd ?? process.cwd();
    const config = await loadConfig(resolve(cwd, values.config ?? BRAND.configFile), env);
    // No repository in the file or the CI's variables: the origin of this clone, on github.com,
    // gitlab.com or bitbucket.org.
    if (!config.host && !config.repo) {
      const origin = originRepo(cwd);
      if (origin) {
        config.host = { ...origin, api: apiFor(origin.platform) };
        if (origin.platform === 'github') {
          const [owner, name] = origin.path.split('/') as [string, string];
          config.repo = { owner, name };
        }
      }
    }
    const reapOpen = values['reap-open'] ? true : undefined;
    const p = await plan({ config, env, fetch: io.fetch, now: io.now, pr, providers, reapOpen });
    outcome.providerErrors = p.errors.length;
    outcome.orphans = p.verdicts.filter((v) => v.orphan).length;
    outcome.toDelete = p.verdicts.filter((v) => v.action === 'delete').length;
    let results;
    if (command === 'apply') {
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
    return e instanceof ConfigError ? fail(2, `config error: ${msg}`, 'config') : fail(1, `error: ${msg}`);
  }
}
