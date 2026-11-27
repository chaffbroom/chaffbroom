# Set Chaffbroom up with your coding agent

One prompt that has any coding agent set Chaffbroom up in your repository and try it. The same
prompt is on the home page at <https://chaffbroom.dev>. It reads first, asks before it changes a
file, never asks for a secret in the chat and never deletes anything.

Paste this into your coding agent:

```text
Set up Chaffbroom (https://github.com/chaffbroom/chaffbroom) in this repository and try it.
Chaffbroom is two free, open-source tools that run with my own tokens and send nothing
anywhere: Winnow finds stale preview environments, Tollbook shows what GitHub Actions costs
per pull request.

Rules:
- Before you add or edit any file, list the files and the change, and wait for my yes.
- Never ask me to paste a token or secret into this chat, and never print one. Use tokens
  already in the environment, or `gh auth token`. I add repository secrets myself.
- Read only: never run winnow apply, never post a comment, never open an issue.
- No key, account or payment is needed. Support and the org-wide report are Enterprise:
  chaffbroom@sivakoza.ai. Do not try to set those up.

Steps:
1. Clone https://github.com/chaffbroom/chaffbroom with --depth 1 into ./.chaffbroom and add
   ./.chaffbroom to .gitignore. It needs Node 20+ and nothing else; there is nothing to install.
2. Tollbook: run
   node ./.chaffbroom/tollbook/dist/cli.js weekly --repo <owner/name> --days 7 --top 5 --format json
   with GITHUB_TOKEN from `gh auth token` (it needs actions: read). Sum up the total cost,
   the top workflows and the rerun waste. Money is in micro-dollars, at list price.
3. Winnow: find which preview providers this repository uses (Neon, Supabase, Vercel, Fly.io,
   Railway, Cloudflare Pages). Propose a .winnow.yml based on
   ./.chaffbroom/winnow/examples/.winnow.yml with only those providers. After my yes, run
   node ./.chaffbroom/winnow/dist/cli.js plan --format json
   and report what would be deleted, and which providers were skipped for a missing token.
4. Propose workflows based on ./.chaffbroom/winnow/examples/workflows/winnow.yml (in plan
   mode) and ./.chaffbroom/tollbook/examples/workflows/tollbook-pr.yml, and list the
   repository secrets and permissions they need. Say that the jobs use GitHub Actions minutes,
   which GitHub bills on private repositories.
```

Flags it relies on: `tollbook weekly --repo --days --top --format` and `winnow plan --format`
(each CLI's `--help` lists them; `test/prompts.test.ts` checks every flag in `prompts/`
against it). For one tool at a time: [winnow.md](winnow.md), [tollbook.md](tollbook.md).
