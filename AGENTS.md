# AGENTS.md

For coding agents working in this repository, or using its tools from another one.

## What this is

Two GitHub Actions, each also a CLI and a TypeScript library, under FSL-1.1-ALv2 (`LICENSE`):

- `winnow/`: finds and deletes orphaned preview environments (Neon, Supabase, Vercel, Fly.io,
  Railway, Cloudflare). `plan` by default; `apply --yes` deletes.
- `tollbook/`: GitHub Actions cost per pull request, a weekly repo summary and a budget gate.

Everything here is free and runs with the user's own tokens. Nothing calls a server of ours.
- Enterprise (hosted parts, support): chaffbroom@sivakoza.ai. Nothing here needs it.

## Using the tools (from another repository)

- No install: `node <clone>/winnow/dist/cli.js` and `node <clone>/tollbook/dist/cli.js` are
  single bundled files; Node 20+. The packages are not on npm.
- `--help` on each CLI lists every flag. `--format json` is the machine-readable output.
- Ready prompts: `prompts/setup.md` (set it up and try it), `prompts/winnow.md`,
  `prompts/tollbook.md`.
- Never run `winnow apply`, `tollbook pr --comment` or `tollbook weekly --issue` without the
  user's explicit yes. Never ask for a token in chat or print one; read it from the
  environment (`gh auth token` for GitHub).

## Working in this repository

```sh
npm install
npm run all            # brand check, typecheck, every test, build
npm run lint:actions   # actionlint on the example workflows
```

- Node 20+. npm workspaces: `winnow`, `tollbook`. Suite tests are in `test/`.
- Tests never reach the network: `test/setup.ts` replaces `fetch` with one that throws. Inject
  `test/helpers/mockFetch` in a product test instead.
- `dist/` is committed. After changing `src/`, run `npm run build` and commit `dist/` too.
- Brand strings (names, org, action refs, CLI names) live in `brand.json`. Change them there,
  then `npm run brand:sync`. A brand literal in `src/` outside `brand.ts` fails the tests.
- Keep the safety rules in each README: plan by default, delete only by the id the provider
  listed, fail closed when PR state cannot be read, escape untrusted text (`src/markdown.ts`),
  and keep log lines on one line.
- Prompts in `prompts/` may only use flags the CLI has: `test/prompts.test.ts` checks them.
- Do not add Claude Code plugins or plugin manifests: the tools work from any agent through the CLIs.
- Commit subjects: one line, lowercase.
