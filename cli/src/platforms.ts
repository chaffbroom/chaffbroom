/**
 * What `init --platform gitlab` and `init --platform bitbucket` write and print. GitLab: a
 * `.gitlab/<npm name>.yml` that includes the CI/CD templates from this repository at the release
 * tag, checked by their SHA-256 (`include: integrity`), and one `include: local:` line for
 * `.gitlab-ci.yml`. Bitbucket has no remote include: the steps file, as `bitbucket-pipelines.yml`
 * when there is none, else printed to merge. Never a secret: the next steps name the variables.
 */
import { createHash } from 'node:crypto';
import bitbucketSteps from '../../bitbucket/bitbucket-pipelines.yml';
import gitlabTollbook from '../../gitlab/templates/tollbook.yml';
import gitlabTollbookWeekly from '../../gitlab/templates/tollbook-weekly.yml';
import gitlabWinnow from '../../gitlab/templates/winnow.yml';
import { BRAND } from './brand.js';

/** The file init writes for GitLab, and what .gitlab-ci.yml includes. */
export const GITLAB_FILE = `.gitlab/${BRAND.npmName}.yml`;
/** The custom pipelines of the Bitbucket steps (scheduled by the user). */
export const BB_WEEKLY = `${BRAND.npmName}-tollbook-weekly`;
export const BB_WINNOW = `${BRAND.npmName}-winnow`;

export type Platform = 'github' | 'gitlab' | 'bitbucket';

export const GITLAB_TEMPLATES = { tollbook: gitlabTollbook, 'tollbook-weekly': gitlabTollbookWeekly, winnow: gitlabWinnow } as const;
export type GitLabTemplate = keyof typeof GITLAB_TEMPLATES;

/** GitLab's `include: integrity` value of a template: sha256- and the base64 of its SHA-256. */
export function integrity(text: string): string {
  return `sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}`;
}

/** Where GitLab fetches a template: this repository at the release tag, on raw.githubusercontent.com. */
export function templateUrl(name: GitLabTemplate, version = BRAND.version): string {
  const [org, repo] = BRAND.repoUrl.replace(/^https:\/\/github\.com\//, '').split('/');
  return `https://raw.githubusercontent.com/${org}/${repo}/v${version}/gitlab/templates/${name}.yml`;
}

/** GITLAB_FILE: the includes, each pinned to the release tag and its hash. */
export function gitlabIncludes(opts: { winnow: boolean; tollbook: boolean }): string {
  const entry = (name: GitLabTemplate, inputs: string[] = []) =>
    [`  - remote: ${templateUrl(name)}`, `    integrity: ${integrity(GITLAB_TEMPLATES[name])}`, ...(inputs.length ? ['    inputs:', ...inputs.map((i) => `      ${i}`)] : [])].join('\n');
  const parts: string[] = [];
  if (opts.tollbook) {
    parts.push(entry('tollbook', ['# budget: "5"            # USD; the job (and the pipeline) fails above it']));
    parts.push(entry('tollbook-weekly', ['# stage: test           # a stage your pipeline has']));
  }
  if (opts.winnow) parts.push(entry('winnow', ['mode: plan               # plan lists, apply deletes', '# stage: test', '# on_default_branch: true   # also sweep after each merge']));
  return [
    `# Written by \`npx ${BRAND.npmName} init --platform gitlab\`. ${BRAND.suite} for GitLab CI: the templates from`,
    `# ${BRAND.repoUrl} (gitlab/templates) at v${BRAND.version}, checked against their SHA-256,`,
    '# so a moved tag cannot change what runs (GitLab 17.9 or newer for integrity:).',
    '# Add to .gitlab-ci.yml:',
    '#   include:',
    `#     - local: ${GITLAB_FILE}`,
    'include:',
    parts.join('\n'),
    '',
  ].join('\n');
}

/** A `.gitlab-ci.yml` for a project that has none: only the include. */
export const GITLAB_CI_NEW = `# Written by \`npx ${BRAND.npmName} init --platform gitlab\`.
include:
  - local: ${GITLAB_FILE}
`;

/** The Bitbucket steps file, for the repository's `bitbucket-pipelines.yml`. */
export const bitbucketPipelines = (): string => bitbucketSteps;

/** Next steps for GitLab: variables and schedules, by name; glab asks for each value. */
export function gitlabNext(o: { repo?: string; secrets: string[]; winnow: boolean; tollbook: boolean; hasCi: boolean }): string[] {
  const r = o.repo ? ` -R ${o.repo}` : '';
  const lines: string[] = [];
  let n = 1;
  if (o.hasCi) {
    lines.push(`  ${n++}. Add to .gitlab-ci.yml (it was not changed):`, '       include:', `         - local: ${GITLAB_FILE}`);
  }
  lines.push(
    `  ${n++}. CI/CD variables (Settings > CI/CD > Variables, or glab, which asks for each value). Use PROJECT access`,
    '     tokens (role Reporter), never a personal one, and never one api token for every job:',
  );
  if (o.tollbook) {
    lines.push(
      '     TOLLBOOK_GITLAB_TOKEN: project access token, Reporter, scope api (read_api with comment: false), masked.',
      '       MR pipelines run on unprotected refs, so it cannot be protected: keep it to that Reporter token.',
      `       glab variable set TOLLBOOK_GITLAB_TOKEN --masked${r}`,
    );
  }
  if (o.winnow) {
    const envs = o.secrets.includes('GITLAB_TOKEN');
    lines.push(
      `     WINNOW_GITLAB_TOKEN: project access token, ${envs ? 'Developer, scope api (gitlab_environments stops environments)' : 'Reporter, scope read_api'}, protected and masked.`,
      '     and each preview provider\'s token, protected and masked (Winnow runs only on protected refs, so no MR',
      '     or branch pipeline sees them):',
      `       glab variable set WINNOW_GITLAB_TOKEN --masked --protected${r}`,
    );
    for (const s of o.secrets.filter((x) => x !== 'GITLAB_TOKEN')) lines.push(`       glab variable set ${s} --masked --protected${r}`);
  }
  lines.push("     Never run a fork's MR pipeline in this project: its code would get the unprotected variables.");
  if (o.tollbook || o.winnow) {
    lines.push(`  ${n++}. Schedules (Build > Pipeline schedules); the jobs run in a schedule whose description names them:`);
    if (o.tollbook) lines.push(`       glab schedule create --cron "0 7 * * 1" --description "${BRAND.tollbook.displayName} weekly" --ref main${r}`);
    if (o.winnow) lines.push(`       glab schedule create --cron "17 3 * * *" --description "${BRAND.winnow.displayName}" --ref main${r}`);
  }
  if (o.winnow) lines.push(`     Winnow runs in plan mode (it lists, it deletes nothing) until you set mode: apply in ${GITLAB_FILE}.`);
  lines.push(
    `  ${n++}. Commit and push. The MR cost note comes from the next merge request pipeline (and branch pipelines of`,
    '     a branch with an open MR). A pipeline that would hold only the .post cost job is never created.',
  );
  return lines;
}

/** Next steps for Bitbucket: repository variables and schedules (no official CLI sets them). */
export function bitbucketNext(o: { secrets: string[]; winnow: boolean; tollbook: boolean; hasPipelines: boolean }): string[] {
  const lines: string[] = [];
  let n = 1;
  if (o.hasPipelines) {
    lines.push(
      `  ${n++}. Merge the steps above into bitbucket-pipelines.yml (it was not changed): the definitions, the`,
      '     Tollbook step last in your pull-requests pipeline, and the custom pipelines.',
    );
  }
  lines.push(
    `  ${n++}. Repository settings > Pipelines > Repository variables, Secured (every pipeline reads these, PR ones too):`,
    '       BITBUCKET_TOKEN   a REPOSITORY access token: Pull requests: Write, Pipelines: Read (Issues: Write for the',
    '                         weekly issue). Not an Atlassian API token: that one acts as your account everywhere.',
  );
  if (o.winnow) {
    lines.push(
      `  ${n++}. Repository settings > Deployments: an environment ${BB_WINNOW} (on Premium, restricted to the main`,
      '     branch). Its deployment variables, Secured, reach only the Winnow step:',
      '       WINNOW_BITBUCKET_TOKEN   a repository access token: Pull requests: Read',
    );
    for (const s of o.secrets.filter((x) => x !== 'BITBUCKET_TOKEN')) lines.push(`       ${s}`);
  }
  if (o.tollbook || o.winnow) {
    lines.push(`  ${n++}. Repository settings > Pipelines > Schedules:`);
    if (o.tollbook) lines.push(`       custom: ${BB_WEEKLY}, weekly`);
    if (o.winnow) lines.push(`       custom: ${BB_WINNOW}, daily`);
  }
  if (o.winnow) lines.push('     Winnow runs in plan mode (it lists, it deletes nothing) until the deployment variable WINNOW_MODE is apply.');
  lines.push(
    `  ${n++}. Commit and push. Bitbucket stops a pipeline at its first failed step, so the PR comment is updated when`,
    '     the steps before it pass. Bitbucket keeps issues off by default: the weekly summary is in the step log and',
    '     the tollbook-weekly.md artifact, and an issue only when the issue tracker is on.',
  );
  return lines;
}
