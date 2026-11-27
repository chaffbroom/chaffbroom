/** GitHub REST endpoints used, checked against docs.github.com on 2026-10-27. */
export const VERIFIED_ON = '2026-10-27';
export const GITHUB_API = 'https://api.github.com';
export const DOCS = {
  workflowRuns: 'https://docs.github.com/en/rest/actions/workflow-runs', // GET /repos/{o}/{r}/actions/runs
  workflowJobs: 'https://docs.github.com/en/rest/actions/workflow-jobs', // GET /repos/{o}/{r}/actions/runs/{id}/jobs?filter=all
  caches: 'https://docs.github.com/en/rest/actions/cache', // GET /repos/{o}/{r}/actions/caches?ref=
  billingUsage: 'https://docs.github.com/en/rest/billing/usage', // GET /organizations/{org}/settings/billing/usage
  issueComments: 'https://docs.github.com/en/rest/issues/comments',
  runnerPricing: 'https://docs.github.com/en/billing/reference/actions-runner-pricing',
} as const;
