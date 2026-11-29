# Releasing

A release ships three things from one version number:

- the npm package [`chaffbroom`](cli/) (`npx chaffbroom ...`), published by
  [`.github/workflows/release.yml`](.github/workflows/release.yml) when a version tag is pushed,
  with npm trusted publishing (no token) and provenance;
- the two Marketplace Action repositories, `chaffbroom/winnow` and `chaffbroom/tollbook`
  (`uses: chaffbroom/winnow@<commit> # v0.3.2`, or the moving `@v0`), each holding one root
  `action.yml`, its bundle, README, LICENSE and examples;
- this repository's own `v0` tag, so `uses: chaffbroom/chaffbroom/winnow@v0` keeps working.

Tags are lightweight (`git tag v0.3.0`, no `-a`), so no tagger name goes public.

**Why the order matters.** The workflows `npx chaffbroom init` writes pin each Action to the
full commit of its release tag (`uses: chaffbroom/tollbook@<commit> # v0.3.2`). That commit only
exists once the Action repos are published, and it goes into the npm package (brand.json
`actionPin`, written into `cli/templates/*.yml` and `cli/src/brand.ts` by `npm run brand:sync`).
So the Action repos go out first, the pin is recorded, and only then is the npm version tagged.
The Action repos' READMEs hold no pin, and their examples pin the commit of the *previous*
release (brand.json `actionPin` when they are cut); recording the new pin changes the examples
in this repository for the next cut, never a published tree. The Release workflow runs
`node scripts/pin-actions.mjs --check` and stops if the pin is not the commit of this
version's tag in each Action repo.

## One-time setup (the owner)

1. **npm account.** Sign in to <https://www.npmjs.com> with the account that will own the
   package, with two-factor authentication on. Then, on this machine: `npm login`.
2. **First publish, by hand.** Trusted publishing can only be set up for a package that
   exists, so the first version goes up from a clean clone of this repository at the commit
   you will tag:

   ```sh
   git clone https://github.com/chaffbroom/chaffbroom chaffbroom-release
   cd chaffbroom-release
   npm ci && npm run all
   npm publish --workspace cli --access public
   ```

   npm asks for the one-time password. `npm view chaffbroom` then shows the version.
3. **Trusted publisher.** On npmjs.com: package `chaffbroom` > Settings > Trusted publishing >
   GitHub Actions, with organization or user `chaffbroom`, repository `chaffbroom`, workflow
   filename `release.yml` and environment `npm`. Then Settings > Publishing access: "Require
   two-factor authentication and disallow tokens". From now on only the workflow publishes.
4. **GitHub environment and tags.** In `chaffbroom/chaffbroom` (done 29 Nov 2026; the same
   with `gh api`):
   - Settings > Environments > `npm`: required reviewer **you** (every publish waits for your
     click), deployment branches and tags: **tags matching `v*`** only.
   - Settings > Rules > Rulesets: a tag ruleset "release tags" on `refs/tags/v*` restricting
     creation, update and deletion, with only repository admins (and org admins) as bypass. So
     nobody else can push a tag that starts the Release workflow, or move `v0`.
5. **Action repositories.** Create `chaffbroom/winnow` and `chaffbroom/tollbook`: public,
   empty (no README, licence or .gitignore). The first run of the action-repo publish script
   (step 4 below) fills them.
6. **Marketplace.** After that first run, in each Action repository: Releases > Draft a new
   release > choose the version tag > tick "Publish this Action to the GitHub Marketplace",
   accept the agreement, pick the categories (Continuous integration; Utilities) and publish.

## Each release

1. **Version.** Set the new version in `brand.json` (both products and `cli`) and in the root
   `package.json`, then:

   ```sh
   npm run brand:sync && npm install && npm run build && npm run all
   ```

   Commit, including the rebuilt `dist/` bundles. `actionPin` still names the last release.
2. **Action repositories.** Run the action-repo publish script from the maintainers'
   publishing tools: `tools/publish-actions.sh` (a dry run: cut, check, commit in a temp
   clone), then `tools/publish-actions.sh --apply`. It commits each repository's tree as
   `Chaffbroom <noreply@chaffbroom.dev>`, tags the version and moves `v0`.
3. **Pin.** Record the commit of each new tag, then rebuild and commit:

   ```sh
   node scripts/pin-actions.mjs          # reads v<version> in each Action repo with git ls-remote
   npm run brand:sync && npm run build && npm run all   # init's templates and the npm bundle now pin those commits
   node scripts/pin-actions.mjs --check
   ```
4. **Publish this repository's tree** (the maintainers' publishing tools; dry run first).
5. **Tag and push** the version in this repository, and move `v0` to it:

   ```sh
   git tag v0.3.0 && git push origin v0.3.0
   git tag -f v0 v0.3.0 && git push -f origin v0
   ```

   The version tag starts the Release workflow, in two jobs. `build` (no OIDC token, no
   environment): the pin check, every suite, the build, a check that the committed bundles are
   current, and `npm pack`. `publish` (environment `npm`, `id-token: write`, no checkout, no
   install): waits for your approval (Actions > the run > Review deployments), checks the
   tarball's SHA-256 against the build job's, then `npm publish <tarball> --provenance`. If that
   version is on npm already (the first one, published by hand), it says so and publishes
   nothing. `v0` does not start it.
6. **Marketplace.** In each Action repository, draft a release at the new version tag with
   "Publish this Action to the GitHub Marketplace" ticked. Marketplace lists a version only
   from a release.

Check: `npm view chaffbroom version`, the provenance badge on npmjs.com, and
`npx chaffbroom@<version> init --dry-run` in a scratch git repository: its `uses:` lines name
the commits of the `v<version>` tags (`git ls-remote https://github.com/chaffbroom/tollbook
refs/tags/v<version>`).
