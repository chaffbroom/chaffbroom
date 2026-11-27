# Tollbook from your coding agent

Paste this into your coding agent:

```text
Create a skill (or a saved command) called "ci-cost" for this repository.

It runs Chaffbroom Tollbook to show what GitHub Actions costs:

1. If ./.chaffbroom does not exist, clone https://github.com/chaffbroom/chaffbroom into it
   (depth 1). The CLI is ./.chaffbroom/tollbook/dist/cli.js and needs only Node 20+.
2. It needs GITHUB_TOKEN with actions: read. If it is not set, use the output of
   `gh auth token`. Never print the token. Pass --repo owner/name (from `git remote`).
3. For one pull request, run:
   node ./.chaffbroom/tollbook/dist/cli.js pr --repo <owner/name> --pr <N> --format json
   Money is in micro-dollars (totalMicros, micros, wasteMicros: millionths of a US dollar,
   list price). Summarise the total,
   the rerun and cancelled waste (byBucket.rerun and byBucket.cancelled), and the three most
   expensive jobs from "jobs". Mention any "warnings".
4. For the repository, run:
   node ./.chaffbroom/tollbook/dist/cli.js weekly --repo <owner/name> --days 7 --top 5 --format json
   and summarise the three most expensive workflows and the rerun waste.
5. Never post a comment or open an issue on your own. Only if I ask, add --comment (pr) or
   --issue (weekly); those need pull-requests: write or issues: write.

Add ./.chaffbroom to .gitignore.
```

Flags it relies on: `pr`, `weekly`, `billing --org`, `prices`, `--repo`, `--pr`, `--days`,
`--top`, `--budget`, `--net`, `--comment`, `--issue`, `-c/--config`, `-f/--format
text|markdown|json` (`node tollbook/dist/cli.js --help` lists them). More:
[tollbook/README.md](../tollbook/README.md).
