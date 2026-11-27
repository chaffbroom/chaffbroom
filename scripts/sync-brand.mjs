// Rewrites every machine-read brand field in the suite from ../brand.json:
//   <product>/src/brand.ts                the GENERATED BRAND block (BRAND object)
//   <product>/action.yml                  name, description, author
//   <product>/examples/workflows/*.yml    `uses: <org>/<repo>/<product>@vN`
//   <product>/package.json                name, version, description, license, author, bin
//   <product>/LICENSE                     a one-line pointer to the root LICENSE (FSL-1.1-ALv2)
// (products and their directories come from brand.json `products`)
// Each product stays standalone (no import outside its own directory): brand.ts carries the
// values, this script keeps them equal to brand.json.
// Prose (README.md, docs/) is not rewritten: grep for the old value after a rename.
//
//   node scripts/sync-brand.mjs           write changes
//   node scripts/sync-brand.mjs --check   exit 1 and list files that drifted (test/brand.test.ts)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const brand = JSON.parse(readFileSync(join(ROOT, "brand.json"), "utf8"));
const S = brand.suite;
const R = brand.products.winnow;
const C = brand.products.tollbook;
const q = (s) => JSON.stringify(s); // a JSON string is a valid TS string and YAML double-quoted scalar

export const BEGIN = "// BEGIN GENERATED BRAND (scripts/sync-brand.mjs from brand.json; edit brand.json, then npm run brand:sync)";
export const END = "// END GENERATED BRAND";

export const docsUrl = (p) => `${S.docsBase}/${p.dir}#readme`;
export const userAgent = (p) => `${S.slug}-${p.cliName}/${p.version} (+${docsUrl(p)})`;

/**
 * Each product's LICENSE: one line pointing at the root LICENSE (FSL-1.1-ALv2, the one licence
 * of the repository), so a product directory copied on its own still says how it is licensed.
 */
export function licensePointer(p) {
  return `${p.productName} is licensed under the Functional Source License, Version 1.1, ALv2 Future License (${p.license}): see ../LICENSE at the root of ${S.githubOrg}/${S.githubRepo}.\n`;
}

function commonFields(p) {
  return [
    "  /** CLI binary and short product name. */",
    `  product: ${q(p.cliName)},`,
    "  /** Product name, shown in report titles, the PR comment and the CLI's help. */",
    `  displayName: ${q(p.productName)},`,
    "  /** Suite name. */",
    `  suite: ${q(S.name)},`,
    "  /** GitHub org of the public repo. */",
    `  org: ${q(S.githubOrg)},`,
    `  repoUrl: ${q(`https://github.com/${S.githubOrg}/${S.githubRepo}`)},`,
    `  docsUrl: ${q(docsUrl(p))},`,
    "  /** What users write in `uses:`; pinned to a commit SHA once the repo exists. */",
    `  actionRef: ${q(p.actionRef)},`,
    "  /** Default config file name, at the repository root. */",
    `  configFile: ${q(p.configFile)},`,
    `  version: ${q(p.version)},`,
    `  userAgent: ${q(userAgent(p))},`,
  ];
}

function winnowBlock() {
  return [BEGIN, "export const BRAND = {", ...commonFields(R), "} as const;", END].join("\n");
}

function tollbookBlock() {
  return [
    BEGIN,
    "export const BRAND = {",
    ...commonFields(C),
    "  /**",
    "   * Hidden HTML comment that starts the sticky PR comment. The comment is ours only when it",
    "   * starts with this AND was written by the identity we post as. Changing it orphans old comments.",
    "   */",
    `  commentMarker: ${q(C.commentMarker)},`,
    "  /** Label put on the weekly summary issue. */",
    `  weeklyIssueLabel: ${q(C.weeklyIssueLabel)},`,
    "} as const;",
    END,
  ].join("\n");
}

function withBlock(s, block, file) {
  const a = s.indexOf(BEGIN);
  const b = s.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${file}: no generated brand block (${BEGIN} … ${END})`);
  return s.slice(0, a) + block + s.slice(b + END.length);
}

function actionYml(p) {
  return (s) => {
    const lines = s.split("\n");
    const out = [];
    let sawAuthor = false;
    for (const line of lines) {
      if (/^name: /.test(line)) out.push(`name: ${q(p.productName)}`);
      else if (/^description: /.test(line)) {
        out.push(`description: ${q(p.description)}`);
        if (!lines.some((l) => /^author: /.test(l))) {
          out.push(`author: ${q(S.author)}`);
          sawAuthor = true;
        }
      } else if (/^author: /.test(line)) {
        if (!sawAuthor) out.push(`author: ${q(S.author)}`);
        sawAuthor = true;
      } else out.push(line);
    }
    return out.join("\n");
  };
}

function exampleYml(p) {
  const re = new RegExp(`uses: [\\w.-]+/[\\w.-]+/${p.dir}@v\\d+`, "g");
  return (s) => s.replace(re, `uses: ${p.actionRef}`);
}

function packageJson(p) {
  return (s) => {
    const pkg = JSON.parse(s);
    Object.assign(pkg, {
      name: p.npmName,
      version: p.version,
      description: `${p.productName}: ${p.description}`,
      license: p.license,
      author: S.author,
      bin: { [p.cliName]: "./dist/cli.js" },
    });
    return JSON.stringify(pkg, null, 2) + "\n";
  };
}

/** Every file the sync owns, with its current and wanted content. */
export function plannedFiles() {
  const files = [];
  const plan = (rel, fn) => {
    const path = join(ROOT, rel);
    const before = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    files.push({ path, before, after: fn(before ?? "", rel) });
  };
  for (const [p, block] of [
    [R, winnowBlock],
    [C, tollbookBlock],
  ]) {
    plan(`${p.dir}/src/brand.ts`, (s, f) => withBlock(s, block(), f));
    plan(`${p.dir}/action.yml`, actionYml(p));
    const ex = join(ROOT, p.dir, "examples", "workflows");
    for (const f of existsSync(ex) ? readdirSync(ex).sort() : []) {
      if (/\.ya?ml$/.test(f)) plan(`${p.dir}/examples/workflows/${f}`, exampleYml(p));
    }
    plan(`${p.dir}/package.json`, packageJson(p));
    plan(`${p.dir}/LICENSE`, () => licensePointer(p));
  }
  return files;
}

export function drifted() {
  return plannedFiles().filter((f) => f.before !== f.after).map((f) => relative(ROOT, f.path));
}

/** Strings that may appear in a product's src/ (.ts) only inside its brand.ts. */
export function brandLiterals() {
  const common = (p) => [S.name, S.githubOrg, p.productName, p.actionRef, p.configFile, docsUrl(p)];
  return {
    [R.dir]: common(R),
    [C.dir]: [...common(C), C.commentMarker],
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes("--check");
  const files = plannedFiles().filter((f) => f.before !== f.after);
  if (check) {
    if (files.length) {
      console.error(`brand drift (run npm run brand:sync):\n${files.map((f) => `  ${relative(ROOT, f.path)}`).join("\n")}`);
      process.exit(1);
    }
    console.log("brand fields in sync");
  } else {
    for (const f of files) writeFileSync(f.path, f.after);
    console.log(files.length ? `updated: ${files.map((f) => relative(ROOT, f.path)).join(", ")}` : "brand fields already in sync");
  }
}
