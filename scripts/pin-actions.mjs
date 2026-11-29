// Pins the workflows `chaffbroom init` writes to the Action release commits.
//
// brand.json `products.<p>.actionPin` names the commit of the Action repo's v<version> tag
// (chaffbroom/winnow, chaffbroom/tollbook). `npm run brand:sync` writes it into
// cli/templates/*.yml (`uses: <actionRepo>@<commit> # v<version>`) and cli/src/brand.ts, so
// the npm package can only point at an Action release that already exists. The order of a
// release (RELEASING.md): publish the Action repos, run this, sync, build, then tag the npm
// release. The Release workflow runs it with --check before it publishes.
//
//   node scripts/pin-actions.mjs                     read each v<version> tag, write actionPin
//   node scripts/pin-actions.mjs --check             exit 1 unless every actionPin is the
//                                                    v<version> tag's commit, for the version
//                                                    in brand.json
//   --repo-base <prefix>   where the repos are: <prefix>winnow.git, <prefix>tollbook.git
//                          (default https://github.com/<org>/; a directory of bare repos in a test)
//   --brand <path>         brand.json to read and write (default: the suite's)
//
// Reads tags with `git ls-remote`: no token, no API.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The commit a tag names in a remote repo (peeled, for an annotated tag), or undefined. */
export function tagCommit(repoUrl, tag) {
  const out = execFileSync("git", ["ls-remote", "--tags", repoUrl, `refs/tags/${tag}`, `refs/tags/${tag}^{}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const refs = Object.fromEntries(out.trim().split("\n").filter(Boolean).map((l) => l.split("\t").reverse()));
  return refs[`refs/tags/${tag}^{}`] ?? refs[`refs/tags/${tag}`];
}

export function pinActions({ brandPath = join(ROOT, "brand.json"), repoBase, check = false } = {}) {
  const brand = JSON.parse(readFileSync(brandPath, "utf8"));
  const base = repoBase ?? `https://github.com/${brand.suite.githubOrg}/`;
  const problems = [];
  const lines = [];
  for (const [key, p] of Object.entries(brand.products)) {
    const slug = p.actionRepo.split("/")[1];
    const tag = `v${p.version}`;
    const commit = tagCommit(`${base}${slug}.git`, tag);
    if (!commit) {
      problems.push(`${p.actionRepo} has no tag ${tag}: publish the Action repos first (tools/publish-actions.sh --apply)`);
      continue;
    }
    const want = { version: p.version, commit };
    const have = p.actionPin ?? {};
    if (check) {
      if (have.version !== want.version || have.commit !== want.commit) {
        problems.push(`${key}.actionPin is ${have.version ?? "unset"} ${have.commit ?? ""}, but ${p.actionRepo}@${tag} is ${commit}: run node scripts/pin-actions.mjs, npm run brand:sync`);
      } else lines.push(`${p.actionRepo}@${commit} # ${tag}: pinned`);
    } else {
      p.actionPin = want;
      lines.push(`${p.actionRepo}@${commit} # ${tag}`);
    }
  }
  if (!check && !problems.length) writeFileSync(brandPath, JSON.stringify(brand, null, 2) + "\n");
  return { problems, lines };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const { problems, lines } = pinActions({ check: args.includes("--check"), repoBase: opt("--repo-base"), brandPath: opt("--brand") });
  for (const l of lines) console.log(l);
  for (const p of problems) console.error(`pin-actions: ${p}`);
  if (problems.length) process.exit(1);
  if (!args.includes("--check")) console.log("brand.json updated: now run npm run brand:sync && npm run all");
}
