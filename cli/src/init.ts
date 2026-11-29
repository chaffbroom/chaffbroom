/**
 * `init`: writes the GitHub workflows (and the Winnow config) for Winnow and Tollbook into a
 * repository. It shows the files first and writes them only with --yes. It never asks for a
 * secret and never writes one: it prints the `gh secret set --env winnow` lines for the provider
 * tokens (an environment only the default branch may use), and `gh` asks for each value itself.
 */
import { githubRepo } from '../../tollbook/src/git.js';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { inspect, safeWrite } from './safe-write.js';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { PROVIDER_IDS, type ProviderId } from '../../winnow/src/types.js';
import winnowConfigExample from '../../winnow/examples/.winnow.yml';
import tollbookPrTemplate from '../templates/tollbook-pr.yml';
import tollbookWeeklyTemplate from '../templates/tollbook-weekly.yml';
import winnowTemplate from '../templates/winnow.yml';
import { BRAND } from './brand.js';
import { originRepo } from '../../tollbook/src/hosts.js';
import { bitbucketNext, bitbucketPipelines, GITLAB_CI_NEW, GITLAB_FILE, gitlabIncludes, gitlabNext, type Platform } from './platforms.js';

export interface InitIO {
  cwd?: string;
  stdout?: (s: string) => void;
  stderr?: (s: string) => void;
}

/** The repository secret each provider reads, and the Action input it goes to. */
export const PROVIDER_SECRETS: Record<ProviderId, { label: string; secret: string; input: string }> = {
  neon: { label: 'Neon', secret: 'NEON_API_KEY', input: 'neon-api-key' },
  supabase: { label: 'Supabase', secret: 'SUPABASE_ACCESS_TOKEN', input: 'supabase-access-token' },
  vercel: { label: 'Vercel', secret: 'VERCEL_TOKEN', input: 'vercel-token' },
  fly: { label: 'Fly.io', secret: 'FLY_API_TOKEN', input: 'fly-api-token' },
  railway: { label: 'Railway', secret: 'RAILWAY_TOKEN', input: 'railway-token' },
  cloudflare_pages: { label: 'Cloudflare Pages', secret: 'CLOUDFLARE_API_TOKEN', input: 'cloudflare-api-token' },
  cloudflare_workers: { label: 'Cloudflare Workers', secret: 'CLOUDFLARE_API_TOKEN', input: 'cloudflare-api-token' },
  // GitLab only: the project's own GitLab token (api scope), which the GitLab jobs have anyway.
  gitlab_environments: { label: 'GitLab environments', secret: 'GITLAB_TOKEN', input: '' },
};

export const INIT_HELP = `${BRAND.bin} init: write the CI setup for ${BRAND.winnow.displayName} and ${BRAND.tollbook.displayName}
(GitHub workflows, GitLab CI includes or Bitbucket Pipelines steps).

Usage: ${BRAND.bin} init [--yes | --dry-run] [--platform github|gitlab|bitbucket] [options]

It shows the files it would write and writes nothing until you add --yes. It never asks for
or writes a secret: it prints the \`gh secret set --env winnow\` lines (GitHub) or the CI/CD
variables to add (GitLab, Bitbucket) for the tokens.

  -y, --yes              Write the files
      --dry-run          Show the files and write nothing (wins over --yes)
  -p, --provider ID      Preview providers for Winnow (repeatable or comma-separated):
                         ${PROVIDER_IDS.join(', ')}.
                         Default: what the repository shows (vercel.json, fly.toml, ...)
      --platform P       github, gitlab or bitbucket. Default: the origin remote's host, else
                         .gitlab-ci.yml or bitbucket-pipelines.yml if there is one, else github
      --only TOOL        Only winnow or only tollbook
      --pr-workflow NAME Workflow whose runs Tollbook costs (repeatable). Default: every
                         workflow in .github/workflows that runs on pull_request
      --dir PATH         Repository root (default: the current directory)
      --force            Overwrite files that exist and differ
  -h, --help

Files: ${BRAND.winnow.configFile}, and on GitHub .github/workflows/winnow.yml, tollbook-pr.yml and
tollbook-weekly.yml; on GitLab ${GITLAB_FILE} (and .gitlab-ci.yml when there is none); on
Bitbucket bitbucket-pipelines.yml when there is none (else the steps are printed to merge).
Exit codes: 0 ok, 2 usage error.`;

interface Planned {
  path: string;
  content: string;
  status: 'create' | 'unchanged' | 'overwrite' | 'keep' | 'refuse';
}

const WORKFLOWS = join('.github', 'workflows');

/** Providers the repository shows signs of, with the file that showed it. */
export function detectProviders(dir: string): { id: ProviderId; why: string }[] {
  const found: { id: ProviderId; why: string }[] = [];
  const has = (f: string) => existsSync(join(dir, f));
  const read = (f: string) => {
    try {
      return readFileSync(join(dir, f), 'utf8');
    } catch {
      return '';
    }
  };
  for (const f of ['vercel.json', '.vercel/project.json']) if (has(f)) { found.push({ id: 'vercel', why: f }); break; }
  if (has('fly.toml')) found.push({ id: 'fly', why: 'fly.toml' });
  for (const f of ['railway.json', 'railway.toml']) if (has(f)) { found.push({ id: 'railway', why: f }); break; }
  if (has('supabase/config.toml')) found.push({ id: 'supabase', why: 'supabase/config.toml' });
  for (const f of ['wrangler.toml', 'wrangler.json', 'wrangler.jsonc']) {
    if (!has(f)) continue;
    found.push({ id: /pages_build_output_dir/.test(read(f)) ? 'cloudflare_pages' : 'cloudflare_workers', why: f });
    break;
  }
  for (const f of ['package.json', '.env.example', '.env.sample', '.env.template']) {
    if (/neon\.tech|@neondatabase\//.test(read(f))) { found.push({ id: 'neon', why: f }); break; }
  }
  return found;
}

/** Names of the workflows that run on pull requests (what workflow_run matches on). */
export function prWorkflows(dir: string): string[] {
  return scanPrWorkflows(dir).names;
}

/** The pull_request activity types that mean "code was pushed to an open PR". */
const PUSH_TYPES = ['opened', 'synchronize', 'reopened'];

/**
 * Each workflow under .github/workflows that runs when a PR is opened or pushed to (the runs a
 * PR cost comment is about), and the ones left out because their pull_request triggers have
 * only other types, such as `types: [closed]`. A workflow like that would start the PR cost
 * workflow for nothing on each of its other runs (a schedule, say) and report only after the
 * PR closed. No `types:` means GitHub's default: opened, synchronize and reopened.
 */
export function scanPrWorkflows(dir: string): { names: string[]; skipped: string[] } {
  const wf = join(dir, WORKFLOWS);
  const names: string[] = [];
  const skipped: string[] = [];
  if (!existsSync(wf)) return { names, skipped };
  for (const f of readdirSync(wf).sort()) {
    if (!/\.ya?ml$/.test(f) || ['tollbook-pr.yml', 'tollbook-weekly.yml', 'winnow.yml'].includes(f)) continue;
    let doc: unknown;
    try {
      doc = parse(readFileSync(join(wf, f), 'utf8'));
    } catch {
      continue;
    }
    if (!doc || typeof doc !== 'object') continue;
    const on = (doc as Record<string, unknown>).on;
    const triggers: [string, unknown][] =
      typeof on === 'string' ? [[on, null]] : Array.isArray(on) ? on.map((e) => [String(e), null]) : on && typeof on === 'object' ? Object.entries(on) : [];
    const pr = triggers.filter(([e]) => e === 'pull_request' || e === 'pull_request_target');
    if (!pr.length) continue;
    const name = (doc as Record<string, unknown>).name;
    const label = typeof name === 'string' && name.trim() ? name.trim() : `${WORKFLOWS}/${f}`.replaceAll('\\', '/');
    const onPush = pr.some(([, cfg]) => {
      const types = cfg && typeof cfg === 'object' ? (cfg as Record<string, unknown>).types : undefined;
      const list = typeof types === 'string' ? [types] : Array.isArray(types) ? types.map(String) : undefined;
      return !list || list.some((t) => PUSH_TYPES.includes(t));
    });
    (onPush ? names : skipped).push(label);
  }
  return { names, skipped };
}

export { githubRepo };

/** The example Winnow config with only the chosen providers' blocks, for the repository's host. */
export function winnowConfig(providers: ProviderId[], repo?: string, platform: Platform = 'github'): string {
  const lines = winnowConfigExample.split('\n');
  const start = lines.findIndex((l) => l === 'providers:');
  const head = lines.slice(0, start + 1);
  head[0] = `# Written by \`npx ${BRAND.npmName} init\`. Fill in the ids below, then check with \`npx ${BRAND.npmName} winnow plan\`.`;
  if (repo && platform === 'github') {
    const i = head.findIndex((l) => /^  repo: /.test(l));
    if (i >= 0) head[i] = (head[i] as string).replace(/repo: \S+/, `repo: ${repo}`);
  }
  if (platform !== 'github') {
    // Only this host's repository block; the CI's own variables fill it in when it is left out.
    const g = head.findIndex((l) => l === 'github:');
    const end = head.findIndex((l, i) => i > g && l.trim() === '');
    const block =
      platform === 'gitlab'
        ? ['gitlab:', `  project: ${repo ?? 'your-group/your-project'}        # defaults to $CI_PROJECT_PATH in GitLab CI; url: for a self-managed server`]
        : ['bitbucket:', `  repo: ${repo ?? 'your-workspace/your-repo'}        # defaults to $BITBUCKET_REPO_FULL_NAME in Bitbucket Pipelines`];
    if (g >= 0) head.splice(g, (end > g ? end : g + 1) - g, ...block);
  }
  const blocks: string[][] = [];
  let current: { id: string; lines: string[] } | undefined;
  for (const line of lines.slice(start + 1)) {
    const m = /^  ([a-z_]+):/.exec(line);
    if (m) {
      current = { id: m[1] as string, lines: [] };
      if (providers.includes(current.id as ProviderId)) blocks.push(current.lines);
    }
    current?.lines.push(line);
  }
  const body = blocks.map((b) => {
    while (b.length && !(b[b.length - 1] as string).trim()) b.pop();
    return b.join('\n');
  });
  return `${head.join('\n')}\n${body.join('\n\n')}\n`;
}

/** The Winnow workflow with only the chosen providers' secrets. */
export function winnowWorkflow(providers: ProviderId[]): string {
  const keep = new Set(providers.map((p) => PROVIDER_SECRETS[p].input));
  const all = new Set(Object.values(PROVIDER_SECRETS).map((p) => p.input));
  return winnowTemplate
    .split('\n')
    .filter((l) => {
      const m = /^\s+([a-z-]+): \$\{\{ secrets\./.exec(l);
      return !m || !all.has(m[1] as string) || keep.has(m[1] as string);
    })
    .join('\n');
}

export function tollbookPrWorkflow(workflows: string[]): string {
  return tollbookPrTemplate.replace(/^(\s+workflows: )\[[^\]\n]*\]/m, (_, a: string) => `${a}${JSON.stringify(workflows)}`);
}

export const tollbookWeeklyWorkflow = (): string => tollbookWeeklyTemplate;

function plan(dir: string, path: string, content: string, force: boolean): Planned {
  const at = inspect(dir, path);
  if (at === 'unsafe') return { path, content, status: 'refuse' };
  if (at === 'missing') return { path, content, status: 'create' };
  const now = readFileSync(join(dir, path), 'utf8');
  if (now === content) return { path, content, status: 'unchanged' };
  return { path, content, status: force ? 'overwrite' : 'keep' };
}

export async function init(argv: string[], io: InitIO = {}): Promise<number> {
  const out = io.stdout ?? ((s) => process.stdout.write(s + '\n'));
  const err = io.stderr ?? ((s) => process.stderr.write(s + '\n'));
  let v;
  try {
    v = parseArgs({
      args: argv,
      allowPositionals: false,
      options: {
        yes: { type: 'boolean', short: 'y' },
        'dry-run': { type: 'boolean' },
        provider: { type: 'string', short: 'p', multiple: true },
        only: { type: 'string' },
        platform: { type: 'string' },
        'pr-workflow': { type: 'string', multiple: true },
        dir: { type: 'string' },
        force: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    }).values;
  } catch (e) {
    err(`${BRAND.bin} init: ${(e as Error).message}`);
    err(`Try: ${BRAND.bin} init --help`);
    return 2;
  }
  if (v.help) return out(INIT_HELP), 0;
  if (v.only !== undefined && v.only !== 'winnow' && v.only !== 'tollbook') {
    err(`${BRAND.bin} init: --only takes winnow or tollbook, not "${v.only}"`);
    return 2;
  }
  const dir = resolve(io.cwd ?? process.cwd(), v.dir ?? '.');
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    err(`${BRAND.bin} init: ${dir} is not a directory`);
    return 2;
  }
  const asked = (v.provider ?? []).flatMap((p) => p.split(',')).map((p) => p.trim()).filter(Boolean);
  const unknown = asked.filter((p) => !(PROVIDER_IDS as readonly string[]).includes(p));
  if (unknown.length) {
    err(`${BRAND.bin} init: unknown provider ${unknown.join(', ')} (known: ${PROVIDER_IDS.join(', ')})`);
    return 2;
  }
  const doWinnow = v.only !== 'tollbook';
  const doTollbook = v.only !== 'winnow';
  const write = Boolean(v.yes) && !v['dry-run'];
  const force = Boolean(v.force);
  if (v.platform !== undefined && !['github', 'gitlab', 'bitbucket'].includes(v.platform)) {
    err(`${BRAND.bin} init: --platform takes github, gitlab or bitbucket, not "${v.platform}"`);
    return 2;
  }
  const origin = originRepo(dir);
  const platform: Platform =
    (v.platform as Platform | undefined) ??
    origin?.platform ??
    (existsSync(join(dir, '.gitlab-ci.yml')) ? 'gitlab' : existsSync(join(dir, 'bitbucket-pipelines.yml')) ? 'bitbucket' : 'github');
  const repo = platform === 'github' ? githubRepo(dir) : origin?.platform === platform ? origin.path : undefined;
  if (platform !== 'github') return initOther(platform, { dir, repo, asked: asked as ProviderId[], doWinnow, doTollbook, write, force, argv, out, err });

  out(`${BRAND.bin} init: ${dir}${repo ? ` (${repo})` : ''}`);
  if (!existsSync(join(dir, '.git'))) out('note: this is not the root of a git repository; the files go here anyway.');

  const files: Planned[] = [];
  let providers: ProviderId[] = [];
  if (doWinnow) {
    if (asked.length) providers = [...new Set(asked as ProviderId[])];
    else {
      const found = detectProviders(dir);
      providers = found.map((f) => f.id);
      if (found.length) out(`Preview providers found: ${found.map((f) => `${f.id} (${f.why})`).join(', ')}`);
    }
    if (providers.length) {
      files.push(plan(dir, BRAND.winnow.configFile, winnowConfig(providers, repo), force));
      files.push(plan(dir, join(WORKFLOWS, 'winnow.yml'), winnowWorkflow(providers), force));
    } else {
      out(`Winnow: no preview provider found (vercel.json, fly.toml, railway.json, supabase/config.toml, wrangler.toml, neon in package.json).`);
      out(`        Name yours with --provider (${PROVIDER_IDS.join(', ')}); Winnow is skipped for now.`);
    }
  }
  if (doTollbook) {
    const named = (v['pr-workflow'] ?? []).map((w) => w.trim()).filter(Boolean);
    const scan = scanPrWorkflows(dir);
    const workflows = named.length ? named : scan.names;
    if (!named.length && scan.skipped.length) {
      out(`Not costed: ${scan.skipped.join(', ')} (no run when a PR is opened or pushed to, e.g. only on close). --pr-workflow NAME costs one anyway.`);
    }
    if (workflows.length) {
      out(`Workflows Tollbook costs: ${workflows.join(', ')}`);
      files.push(plan(dir, join(WORKFLOWS, 'tollbook-pr.yml'), tollbookPrWorkflow(workflows), force));
    } else {
      out('Tollbook: no workflow here runs when a pull request is opened or pushed to, so the PR cost comment is skipped. Name one with --pr-workflow.');
    }
    files.push(plan(dir, join(WORKFLOWS, 'tollbook-weekly.yml'), tollbookWeeklyWorkflow(), force));
  }

  out('');
  out('Files:');
  const label = { create: 'create   ', unchanged: 'unchanged', overwrite: 'overwrite', keep: 'keep     ', refuse: 'REFUSE   ' };
  for (const f of files) out(`  ${label[f.status]} ${f.path}${f.status === 'keep' ? '   (exists and differs; --force overwrites it)' : f.status === 'refuse' ? '   (a symlink or not a plain file on this path; not written)' : ''}`);
  const refused = files.filter((f) => f.status === 'refuse');
  if (refused.length) {
    err(`${BRAND.bin} init: refusing to write through a symlink or non-file path: ${refused.map((f) => f.path).join(', ')}. Nothing was written.`);
    return 1;
  }
  const changes = files.filter((f) => f.status === 'create' || f.status === 'overwrite');

  if (!write) {
    for (const f of changes) {
      out('');
      out(`--- ${f.path}`);
      out(f.content.replace(/\n$/, ''));
    }
    out('');
    out(v['dry-run'] ? 'Dry run: nothing was written.' : `Nothing written yet. To write ${changes.length === 1 ? 'this file' : 'these files'}: npx ${BRAND.npmName} init --yes${argv.filter((a) => a !== '--yes' && a !== '-y').map((a) => ` ${a}`).join('')}`);
  } else {
    for (const f of changes) {
      try {
        safeWrite(dir, f.path, f.content, f.status === 'overwrite');
      } catch (e) {
        err(`${BRAND.bin} init: ${(e as Error).message}`);
        return 1;
      }
      out(`wrote ${f.path}`);
    }
    if (!changes.length) out('Nothing to write.');
  }

  // Next steps: secrets by name only; `gh secret set NAME` asks for the value itself.
  out('');
  out('Next:');
  let step = 1;
  if (providers.length) {
    const secrets = [...new Set(providers.map((p) => PROVIDER_SECRETS[p].secret))];
    out(`  ${step++}. Fill in the ids in ${BRAND.winnow.configFile}, then try it with the tokens in your environment:`);
    out(`       npx ${BRAND.npmName} winnow plan`);
    const r = repo ? ` --repo ${repo}` : '';
    const api = `repos/${repo ?? '{owner}/{repo}'}/environments/winnow`;
    out(`  ${step++}. Create the environment "winnow", usable only from the default branch, so no other branch's`);
    out(`     workflow or .winnow.yml can reach the provider tokens (Settings > Environments, or):`);
    out(`       gh api -X PUT ${api} -F "deployment_branch_policy[protected_branches]=false" -F "deployment_branch_policy[custom_branch_policies]=true"`);
    out(`       gh api -X POST ${api}/deployment-branch-policies -f type=branch -f name="$(gh repo view${repo ? ` ${repo}` : ''} --json defaultBranchRef -q .defaultBranchRef.name)"`);
    out(`  ${step++}. Add the provider tokens as secrets of that environment, each with the least access its provider`);
    out(`     allows (${BRAND.winnow.docsUrl.replace(/#.*$/, "")}#provider-tokens). gh asks for each value; keep them out of files and chat:`);
    for (const s of secrets) out(`       gh secret set ${s} --env winnow${r}`);
    out(`     Winnow runs in plan mode (it lists, it deletes nothing) until you set WINNOW_MODE: apply in ${join(WORKFLOWS, 'winnow.yml')}.`);
  }
  if (doTollbook) out(`  ${step++}. Tollbook needs no secret: it uses the workflow's GITHUB_TOKEN.`);
  out(`  ${step++}. Commit the files, push, and merge them into your default branch. Nothing runs before that:`);
  out(`     GitHub starts scheduled, workflow_run and manually run workflows only from the default branch,`);
  out(`     so the pull request that adds these files gets no cost comment and no cleanup run.`);
  if (doTollbook) {
    out(`     After the merge, the next pull request gets the cost comment. To see the weekly summary at once:`);
    out(`       gh workflow run tollbook-weekly.yml${repo ? ` --repo ${repo}` : ''}`);
  }
  const pins = [...(doWinnow && providers.length ? [BRAND.winnow] : []), ...(doTollbook ? [BRAND.tollbook] : [])];
  if (pins.length) {
    out(`The workflows pin ${pins.map((p) => `${p.actionRepo} to the commit of v${p.pinnedVersion}`).join(' and ')}, so a moved tag cannot change`);
    out(`what runs. To take every 0.x release without editing, use ${pins.map((p) => p.actionRef).join(' or ')} instead.`);
  }
  out(`Docs: ${BRAND.winnow.docsUrl}  ${BRAND.tollbook.docsUrl}`);
  return 0;
}

interface OtherOpts {
  dir: string;
  repo?: string;
  asked: ProviderId[];
  doWinnow: boolean;
  doTollbook: boolean;
  write: boolean;
  force: boolean;
  argv: string[];
  out: (s: string) => void;
  err: (s: string) => void;
}

/** `init` for GitLab CI and Bitbucket Pipelines: the same show-first, write-with---yes flow. */
function initOther(platform: 'gitlab' | 'bitbucket', o: OtherOpts): number {
  const { dir, repo, out, err } = o;
  out(`${BRAND.bin} init: ${dir}${repo ? ` (${repo})` : ''}, ${platform === 'gitlab' ? 'GitLab CI' : 'Bitbucket Pipelines'}`);
  if (!existsSync(join(dir, '.git'))) out('note: this is not the root of a git repository; the files go here anyway.');
  let providers: ProviderId[] = [];
  if (o.doWinnow) {
    if (o.asked.length) providers = [...new Set(o.asked)];
    else {
      const found = detectProviders(dir);
      if (platform === 'gitlab' && /environment:[\s\S]*?on_stop:/.test(readText(join(dir, '.gitlab-ci.yml')))) found.push({ id: 'gitlab_environments', why: '.gitlab-ci.yml' });
      providers = found.map((f) => f.id);
      if (found.length) out(`Preview providers found: ${found.map((f) => `${f.id} (${f.why})`).join(', ')}`);
    }
    if (platform === 'bitbucket' && providers.includes('gitlab_environments')) {
      err(`${BRAND.bin} init: gitlab_environments is for GitLab projects`);
      return 2;
    }
    if (!providers.length) {
      out(`Winnow: no preview provider found; name yours with --provider (${PROVIDER_IDS.join(', ')}). Winnow is skipped for now.`);
    }
  }
  const winnow = o.doWinnow && providers.length > 0;
  const files: Planned[] = [];
  if (winnow) files.push(plan(dir, BRAND.winnow.configFile, winnowConfig(providers, repo, platform), o.force));
  let hasCi = false;
  if (platform === 'gitlab') {
    files.push(plan(dir, GITLAB_FILE, gitlabIncludes({ winnow, tollbook: o.doTollbook }), o.force));
    hasCi = existsSync(join(dir, '.gitlab-ci.yml'));
    if (!hasCi) files.push(plan(dir, '.gitlab-ci.yml', GITLAB_CI_NEW, o.force));
  } else {
    hasCi = existsSync(join(dir, 'bitbucket-pipelines.yml'));
    if (!hasCi) files.push(plan(dir, 'bitbucket-pipelines.yml', bitbucketPipelines(), o.force));
  }

  out('');
  out('Files:');
  const label = { create: 'create   ', unchanged: 'unchanged', overwrite: 'overwrite', keep: 'keep     ', refuse: 'REFUSE   ' };
  for (const f of files) out(`  ${label[f.status]} ${f.path}${f.status === 'keep' ? '   (exists and differs; --force overwrites it)' : f.status === 'refuse' ? '   (a symlink or not a plain file on this path; not written)' : ''}`);
  if (hasCi) out(`  keep      ${platform === 'gitlab' ? '.gitlab-ci.yml' : 'bitbucket-pipelines.yml'}   (yours: never changed; what to add is below)`);
  const refused = files.filter((f) => f.status === 'refuse');
  if (refused.length) {
    err(`${BRAND.bin} init: refusing to write through a symlink or non-file path: ${refused.map((f) => f.path).join(', ')}. Nothing was written.`);
    return 1;
  }
  const changes = files.filter((f) => f.status === 'create' || f.status === 'overwrite');
  if (!o.write) {
    for (const f of changes) {
      out('');
      out(`--- ${f.path}`);
      out(f.content.replace(/\n$/, ''));
    }
    out('');
    out(o.argv.includes('--dry-run') ? 'Dry run: nothing was written.' : `Nothing written yet. To write ${changes.length === 1 ? 'this file' : 'these files'}: npx ${BRAND.npmName} init --yes${o.argv.filter((a) => a !== '--yes' && a !== '-y').map((a) => ` ${a}`).join('')}`);
  } else {
    for (const f of changes) {
      try {
        safeWrite(dir, f.path, f.content, f.status === 'overwrite');
      } catch (e) {
        err(`${BRAND.bin} init: ${(e as Error).message}`);
        return 1;
      }
      out(`wrote ${f.path}`);
    }
    if (!changes.length) out('Nothing to write.');
  }
  if (platform === 'bitbucket' && hasCi) {
    out('');
    out('--- to merge into bitbucket-pipelines.yml');
    out(bitbucketPipelines().replace(/\n$/, ''));
  }
  const secrets = [...new Set(providers.map((p) => PROVIDER_SECRETS[p].secret))];
  out('');
  out('Next:');
  const next = platform === 'gitlab' ? gitlabNext({ repo, secrets, winnow, tollbook: o.doTollbook, hasCi }) : bitbucketNext({ secrets, winnow, tollbook: o.doTollbook, hasPipelines: hasCi });
  for (const l of next) out(l);
  out(`The jobs run ${BRAND.npmName}@${BRAND.version} from npm (npx); nothing calls a server of ours. Docs: ${BRAND.repoUrl}/tree/main/${platform}#readme`);
  return 0;
}

function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}
