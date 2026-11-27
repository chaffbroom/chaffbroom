# Winnow from your coding agent

Paste this into your coding agent:

```text
Create a skill (or a saved command) called "preview-cleanup" for this repository.

It runs Chaffbroom Winnow to find orphaned preview environments:

1. If ./.chaffbroom does not exist, clone https://github.com/chaffbroom/chaffbroom into it
   (depth 1). The CLI is ./.chaffbroom/winnow/dist/cli.js and needs only Node 20+.
2. Run: node ./.chaffbroom/winnow/dist/cli.js plan --format json
   Add --config <path> if the config is not ./.winnow.yml, and --provider <id> (repeatable:
   neon, supabase, vercel, fly, railway, cloudflare_pages, cloudflare_workers) to limit it.
   Tokens come from the environment: GITHUB_TOKEN, NEON_API_KEY, SUPABASE_ACCESS_TOKEN,
   VERCEL_TOKEN, FLY_API_TOKEN, RAILWAY_TOKEN, CLOUDFLARE_API_TOKEN. Never print them.
3. Read the JSON. Each entry in "verdicts" has provider, name, ageHours, pr, orphan,
   reasons, action ("delete", "keep" or "report-only") and note; "errors" lists providers
   that were skipped. Summarise: how many previews would be deleted, grouped by provider and
   reason, the three oldest, and any provider errors. Exit code 1 means a provider failed;
   2 means a usage or config error.
4. Never delete on your own. Only if I say yes, run
   node ./.chaffbroom/winnow/dist/cli.js apply --yes --max-deletes 20
   and report the "deleted" and "failed" counts from its output.

Add ./.chaffbroom to .gitignore.
```

Flags it relies on: `plan`, `apply --yes`, `-f/--format text|markdown|json`, `-c/--config`,
`-p/--provider`, `--pr`, `--show-kept`, `--max-deletes`, `--reap-open`, `--fail-on-orphans`
(`node winnow/dist/cli.js --help` lists them). More: [winnow/README.md](../winnow/README.md).
