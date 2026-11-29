/**
 * Every brand, org and URL this package prints or links to — the only place they appear in
 * src/. The block below is GENERATED from the suite's brand.json by scripts/sync-brand.mjs.
 * To rename, edit brand.json and run `npm run brand:sync`.
 */

// BEGIN GENERATED BRAND (scripts/sync-brand.mjs from brand.json; edit brand.json, then npm run brand:sync)
export const BRAND = {
  /** CLI binary and short product name. */
  product: "tollbook",
  /** Product name, shown in report titles, the PR comment and the CLI's help. */
  displayName: "Chaffbroom Tollbook",
  /** Suite name. */
  suite: "Chaffbroom",
  /** GitHub org of the public repo. */
  org: "chaffbroom",
  repoUrl: "https://github.com/chaffbroom/chaffbroom",
  docsUrl: "https://github.com/chaffbroom/chaffbroom/tree/main/tollbook#readme",
  /** What users write in `uses:`: the Marketplace repo of this Action. */
  actionRef: "chaffbroom/tollbook@v0",
  /** The same Action from its folder in the source repo; keeps working. */
  sourceActionRef: "chaffbroom/chaffbroom/tollbook@v0",
  /** Default config file name, at the repository root. */
  configFile: ".tollbook.yml",
  version: "0.3.4",
  userAgent: "chaffbroom-tollbook/0.3.4 (+https://github.com/chaffbroom/chaffbroom/tree/main/tollbook#readme)",
  /**
   * Hidden HTML comment that starts the sticky PR comment. The comment is ours only when it
   * starts with this AND was written by the identity we post as. Changing it orphans old comments.
   */
  commentMarker: "<!-- chaffbroom-tollbook:sticky -->",
  /** Label put on the weekly summary issue. */
  weeklyIssueLabel: "tollbook",
} as const;
// END GENERATED BRAND
