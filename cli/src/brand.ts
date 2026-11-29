/**
 * Every brand, ref and URL the npm package prints or writes: the only place they appear in
 * src/. The block below is GENERATED from the suite's brand.json by scripts/sync-brand.mjs.
 * To rename, edit brand.json and run `npm run brand:sync`.
 */

// BEGIN GENERATED BRAND (scripts/sync-brand.mjs from brand.json; edit brand.json, then npm run brand:sync)
export const BRAND = {
  /** Suite name, shown in the help. */
  suite: "Chaffbroom",
  /** The command (the npm bin) and the npm package name. */
  bin: "chaffbroom",
  npmName: "chaffbroom",
  version: "0.5.1",
  repoUrl: "https://github.com/chaffbroom/chaffbroom",
  winnow: {
    displayName: "Chaffbroom Winnow",
    actionRepo: "chaffbroom/winnow",
    /** The moving major tag: follows every release. Opt-in; init pins pinnedRef. */
    actionRef: "chaffbroom/winnow@v0",
    sourceActionRef: "chaffbroom/chaffbroom/winnow@v0",
    /** What init writes: the commit of the Action repo's v<pinnedVersion> tag. */
    pinnedRef: "chaffbroom/winnow@f698fa4e4eb27733c7ddf239275b1afc0158b14a",
    pinnedVersion: "0.5.1",
    configFile: ".winnow.yml",
    docsUrl: "https://github.com/chaffbroom/chaffbroom/tree/main/winnow#readme",
  },
  tollbook: {
    displayName: "Chaffbroom Tollbook",
    actionRepo: "chaffbroom/tollbook",
    /** The moving major tag: follows every release. Opt-in; init pins pinnedRef. */
    actionRef: "chaffbroom/tollbook@v0",
    sourceActionRef: "chaffbroom/chaffbroom/tollbook@v0",
    /** What init writes: the commit of the Action repo's v<pinnedVersion> tag. */
    pinnedRef: "chaffbroom/tollbook@bada68e9c5faabf4ba222942bf1e6f49743d9999",
    pinnedVersion: "0.5.1",
    configFile: ".tollbook.yml",
    docsUrl: "https://github.com/chaffbroom/chaffbroom/tree/main/tollbook#readme",
  },
} as const;
// END GENERATED BRAND
