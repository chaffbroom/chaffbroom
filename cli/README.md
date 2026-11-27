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
- `.github/workflows/winnow.yml`: nightly and on PR close, with `uses: chaffbroom/winnow@v0`.
  It starts in plan mode: it lists, it deletes nothing, until you set `WINNOW_MODE: apply`.
- `.github/workflows/tollbook-pr.yml`: the sticky PR cost comment, after each workflow that
  runs on your pull requests, with `uses: chaffbroom/tollbook@v0`.
- `.github/workflows/tollbook-weekly.yml`: the Monday summary.

It shows every file first and writes only with `--yes` (`--dry-run` never writes). A file that
exists and differs is kept unless you add `--force`. It never asks for a token and never
writes one: it prints the `gh secret set NAME` lines, and `gh` asks you for each value.
`npx chaffbroom init --help` lists the options.

## winnow, tollbook

`npx chaffbroom winnow ...` and `npx chaffbroom tollbook ...` are the products' own CLIs, with
the same commands and flags (`--help` on each). Tokens come from the environment
(`GITHUB_TOKEN`, `VERCEL_TOKEN`, ...). Nothing is sent anywhere but GitHub and your providers.

## Licence

Functional Source License, Version 1.1, ALv2 Future License (FSL-1.1-ALv2): see `LICENSE`.
Third-party code inlined into the bundle: `THIRD-PARTY-LICENSES.md`. Source:
<https://github.com/chaffbroom/chaffbroom/tree/main/cli>.
