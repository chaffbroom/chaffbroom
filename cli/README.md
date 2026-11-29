# chaffbroom

[Chaffbroom Winnow](https://github.com/chaffbroom/chaffbroom/tree/main/winnow#readme) and
[Chaffbroom Tollbook](https://github.com/chaffbroom/chaffbroom/tree/main/tollbook#readme) from
one command. Node 20+, one bundled file, no dependencies.

```sh
npx chaffbroom init              # shows the workflow files it would write; writes nothing
npx chaffbroom init --yes        # writes them
npx chaffbroom winnow plan       # orphaned preview environments; deletes nothing
npx chaffbroom tollbook pr --repo owner/name --pr 123   # what one pull request cost in Actions
```

## init

Writes, into the repository you run it in:

- `.winnow.yml`: the Winnow config, with only the preview providers the repository shows
  (`vercel.json`, `fly.toml`, `railway.json`, `supabase/config.toml`, `wrangler.toml`, Neon in
  `package.json`), or the ones you name with `--provider`.
- `.github/workflows/winnow.yml` ("Chaffbroom Winnow"): nightly and on PR close. It starts in
  plan mode: it lists, it deletes nothing, until you set `WINNOW_MODE: apply`.
- `.github/workflows/tollbook-pr.yml` ("Chaffbroom Tollbook PR"): the sticky PR cost comment,
  after each workflow that runs when a pull request is opened or pushed to. A workflow that runs
  on pull requests only when they close is left out (name it with `--pr-workflow` to cost it).
- `.github/workflows/tollbook-weekly.yml` ("Chaffbroom Tollbook weekly"): the Monday summary.

Each workflow pins the Action to the full commit of the release this package came with, with the
version in a comment: `uses: chaffbroom/tollbook@<commit> # v0.x.y`. To take every 0.x release
as it comes out instead, change it to `@v0`. Nothing runs until the files are on your default
branch: GitHub starts scheduled, `workflow_run` and manually run workflows only from there.

It shows every file first and writes only with `--yes` (`--dry-run` never writes). A file that
exists and differs is kept unless you add `--force`. It never asks for a token and never
writes one: it prints the `gh api` lines that create the environment `winnow` (default branch
only) and the `gh secret set NAME --env winnow` lines, and `gh` asks you for each value.
`npx chaffbroom init --help` lists the options.

## winnow, tollbook

`npx chaffbroom winnow ...` and `npx chaffbroom tollbook ...` are the products' own CLIs, with
the same commands and flags (`--help` on each). Tokens come from the environment
(`GITHUB_TOKEN`, `VERCEL_TOKEN`, ...). Nothing is sent anywhere but GitHub and your providers.

## Licence

Functional Source License, Version 1.1, ALv2 Future License (FSL-1.1-ALv2): see `LICENSE`.
Third-party code inlined into the bundle: `THIRD-PARTY-LICENSES.md`. Source:
<https://github.com/chaffbroom/chaffbroom/tree/main/cli>.
