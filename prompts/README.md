# Use it from your coding agent

Copy-paste prompts that turn a Chaffbroom CLI into a skill, command or saved prompt for any
coding agent. Paste one into your agent, check what it writes, and keep it in your repo.

| File | Tool |
| --- | --- |
| [winnow.md](winnow.md) | Chaffbroom Winnow: orphaned preview environments |
| [tollbook.md](tollbook.md) | Chaffbroom Tollbook: GitHub Actions cost per pull request |
| [setup.md](setup.md) | Both: set Chaffbroom up in a repository and try it, read-only |

The CLIs are the bundled `dist/cli.js` of each product in this repository. They need Node 20+
and nothing else. Each prompt only reads unless it says otherwise, and keeps deletion behind a
question to you.
