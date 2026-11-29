// Rewrites every machine-read brand field in the suite from ../brand.json:
//   <product>/src/brand.ts                the GENERATED BRAND block (BRAND object)
//   <product>/action.yml                  name, description, author
//   <product>/examples/workflows/*.yml    `uses: <actionRepo>@<commit> # v<version>` (actionPin), like cli/templates
//   <product>/package.json                name, version, description, license, author, bin
//   <product>/LICENSE                     a one-line pointer to the root LICENSE (FSL-1.1-ALv2)
//   cli/src/brand.ts                      the GENERATED BRAND block of the npm package (brand.json `cli`)
//   cli/templates/*.yml                   the `uses:` refs of the workflows `chaffbroom init` writes, pinned to actionPin
//   cli/package.json                      name, version, description, license, author, homepage, bin, repository, bugs
//   gitlab/templates/*.yml, bitbucket/*.yml   the npm package version the GitLab and Bitbucket jobs run (`chaffbroom@<cli version>`)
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
const P = brand.cli;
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
    "  /** What users write in `uses:`: the Marketplace repo of this Action. */",
    `  actionRef: ${q(p.actionRef)},`,
    "  /** The same Action from its folder in the source repo; keeps working. */",
    `  sourceActionRef: ${q(p.sourceActionRef)},`,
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

function cliBlock() {
  const product = (p) => [
    `  ${p.dir}: {`,
    `    displayName: ${q(p.productName)},`,
    `    actionRepo: ${q(p.actionRepo)},`,
    "    /** The moving major tag: follows every release. Opt-in; init pins pinnedRef. */",
    `    actionRef: ${q(p.actionRef)},`,
    `    sourceActionRef: ${q(p.sourceActionRef)},`,
    "    /** What init writes: the commit of the Action repo's v<pinnedVersion> tag. */",
    `    pinnedRef: ${q(pinnedRef(p))},`,
    `    pinnedVersion: ${q(p.actionPin.version)},`,
    `    configFile: ${q(p.configFile)},`,
    `    docsUrl: ${q(docsUrl(p))},`,
    "  },",
  ];
  return [
    BEGIN,
    "export const BRAND = {",
    "  /** Suite name, shown in the help. */",
    `  suite: ${q(S.name)},`,
    "  /** The command (the npm bin) and the npm package name. */",
    `  bin: ${q(P.binName)},`,
    `  npmName: ${q(P.npmName)},`,
    `  version: ${q(P.version)},`,
    `  repoUrl: ${q(`https://github.com/${S.githubOrg}/${S.githubRepo}`)},`,
    ...product(R),
    ...product(C),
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

/** `uses: <org>/<product>@vN` or `uses: <org>/<repo>/<product>@vN` becomes the brand actionRef. */
/** `<actionRepo>@<40-hex commit>`: the Action pinned to the commit of its v<version> tag. */
export function pinnedRef(p) {
  if (!/^[0-9a-f]{40}$/.test(p.actionPin?.commit ?? "")) throw new Error(`brand.json: ${p.dir}.actionPin.commit must be a full 40-character commit SHA`);
  if (!/^\d+\.\d+\.\d+$/.test(p.actionPin?.version ?? "")) throw new Error(`brand.json: ${p.dir}.actionPin.version must be x.y.z`);
  return `${p.actionRepo}@${p.actionPin.commit}`;
}

/**
 * The workflows `chaffbroom init` writes: each `uses:` of a product (a tag, a commit, with or
 * without a trailing comment) becomes `uses: <actionRepo>@<commit> # v<version>`, the form
 * Dependabot and Renovate keep up to date.
 */
function templateYml(...products) {
  return (s) =>
    products.reduce(
      (t, p) => t.replace(new RegExp(`uses: [\\w.-]+/(?:[\\w.-]+/)?${p.dir}@[\\w.-]+(?:[ \\t]+#[^\\n]*)?`, "g"), `uses: ${pinnedRef(p)} # v${p.actionPin.version}`),
      s,
    );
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
      bin: { [p.cliName]: "dist/cli.js" },
    });
    return JSON.stringify(pkg, null, 2) + "\n";
  };
}

function cliPackageJson(s) {
  const pkg = JSON.parse(s);
  Object.assign(pkg, {
    name: P.npmName,
    version: P.version,
    description: P.description,
    license: P.license,
    author: S.author,
    homepage: S.website,
    repository: { type: "git", url: `git+https://github.com/${S.githubOrg}/${S.githubRepo}.git`, directory: P.dir },
    bugs: { url: `https://github.com/${S.githubOrg}/${S.githubRepo}/issues` },
    bin: { [P.binName]: "dist/chaffbroom.js" },
  });
  return JSON.stringify(pkg, null, 2) + "\n";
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
      // Examples pin the commit of the last published release, like the workflows init writes;
      // `@v0` (every 0.x release) is the documented opt-in.
      if (/\.ya?ml$/.test(f)) plan(`${p.dir}/examples/workflows/${f}`, templateYml(p));
    }
    plan(`${p.dir}/package.json`, packageJson(p));
    plan(`${p.dir}/LICENSE`, () => licensePointer(p));
  }
  if (existsSync(join(ROOT, P.dir))) {
    plan(`${P.dir}/src/brand.ts`, (s, f) => withBlock(s, cliBlock(), f));
    plan(`${P.dir}/package.json`, cliPackageJson);
    const tpl = join(ROOT, P.dir, "templates");
    for (const f of existsSync(tpl) ? readdirSync(tpl).sort() : []) {
      if (/\.ya?ml$/.test(f)) plan(`${P.dir}/templates/${f}`, templateYml(R, C));
    }
  }
  // The GitLab CI templates and the Bitbucket steps run the npm package at this release's version.
  for (const dir of ["gitlab/templates", "bitbucket"]) {
    const d = join(ROOT, dir);
    for (const f of existsSync(d) ? readdirSync(d).sort() : []) {
      if (/\.ya?ml$/.test(f)) plan(`${dir}/${f}`, npmPin);
    }
  }
  // The coding-agent prompts pin `npx chaffbroom@<version>` too.
  const prompts = join(ROOT, "prompts");
  for (const f of existsSync(prompts) ? readdirSync(prompts).sort() : []) {
    if (/\.md$/.test(f)) plan(`prompts/${f}`, npmPin);
  }
  return files;
}

/** `<npm name>@x.y.z` becomes the npm package at this release's version. */
function npmPin(s) {
  return s.replace(new RegExp(`\\b${P.npmName}@\\d+\\.\\d+\\.\\d+\\b`, "g"), `${P.npmName}@${P.version}`);
}

export function drifted() {
  return plannedFiles().filter((f) => f.before !== f.after).map((f) => relative(ROOT, f.path));
}

/** Strings that may appear in a product's src/ (.ts) only inside its brand.ts. */
export function brandLiterals() {
  const common = (p) => [S.name, S.githubOrg, p.productName, p.actionRef, p.sourceActionRef, p.configFile, docsUrl(p)];
  return {
    [R.dir]: common(R),
    [C.dir]: [...common(C), C.commentMarker],
    [P.dir]: [S.name, P.npmName, R.productName, C.productName, R.actionRef, C.actionRef, R.sourceActionRef, C.sourceActionRef, pinnedRef(R), pinnedRef(C)],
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
