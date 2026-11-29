// Checks an action.yml the way GitHub reads it, not the way a lenient YAML parser does.
//
// GitHub refused tollbook/action.yml at v0.3.2 and v0.3.3 ("Unexpected value 'rerun waste
// (weekly)'") while the `yaml` package parsed it happily:
//
//   waste-usd: { description: Rerun + cancelled cost in USD (pr), rerun waste (weekly) }
//
// Inside a flow mapping a comma ends a plain scalar, so the line is a mapping with two keys,
// `description` and `rerun waste (weekly)`. GitHub's action schema has no such key. So:
//
//   1. no flow mappings or sequences (`{ ... }`, `[ ... ]`) anywhere: block style only, and a
//      plain scalar a comma split inside one is named as the cause;
//   2. a strict parse (duplicate keys, bad indentation, `: ` in a plain scalar are errors);
//   3. the parsed metadata against GitHub's action metadata schema (SchemaStore's
//      github-action.json, vendored in scripts/schemas/, Apache-2.0), which rejects unknown keys.
//
//   node scripts/check-action-yml.mjs <action.yml>...   exit 1 with the errors on stderr
//
// No network. Used by test/action-yml.test.ts and by the Marketplace repo cut
// (tools/action-repo.mjs check), so a file GitHub cannot load is never published.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { isMap, isPair, isScalar, isSeq, LineCounter, parseDocument, visit } from "yaml";

const here = dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(readFileSync(join(here, "schemas", "github-action.json"), "utf8"));
const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);

/** Errors in one action.yml's text, each `<label>:<line>: <message>`; [] when GitHub would load it. */
export function checkActionYml(text, label = "action.yml") {
  const lc = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lc, strict: true, uniqueKeys: true, prettyErrors: false });
  const at = (node) => (node?.range ? `${label}:${lc.linePos(node.range[0]).line}` : label);
  const errors = [];
  for (const e of [...doc.errors, ...doc.warnings]) {
    errors.push(`${label}:${e.linePos?.[0]?.line ?? "?"}: YAML: ${e.message.split("\n")[0]}`);
  }
  if (doc.errors.length) return errors;

  visit(doc, {
    Map(_, node) {
      if (!node.flow) return;
      errors.push(`${at(node)}: flow mapping { ... }; write it in block style (GitHub ends a plain scalar at a comma inside one)`);
      for (const pair of node.items) {
        if (isPair(pair) && isScalar(pair.key) && pair.key.type === "PLAIN" && pair.value == null) {
          errors.push(`${at(pair.key)}: '${pair.key.value}' became a key of its own: an unquoted comma split a plain scalar; quote the value`);
        }
      }
    },
    Seq(_, node) {
      if (node.flow) errors.push(`${at(node)}: flow sequence [ ... ]; write it in block style (GitHub ends a plain scalar at a comma inside one)`);
    },
  });

  const data = doc.toJS();
  if (!validate(data)) {
    for (const e of (validate.errors ?? []).filter((x) => x.keyword !== "if")) {
      const path = e.instancePath.split("/").slice(1).map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
      const extra = e.params?.additionalProperty;
      const node = extra !== undefined ? findKey(doc.getIn(path, true), extra) : doc.getIn(path, true);
      const where = node ? at(node) : label;
      const what = extra !== undefined ? `unexpected key '${extra}'` : e.message;
      errors.push(`${where}: schema: ${e.instancePath || "/"} ${what}`);
    }
  }
  return [...new Set(errors)];
}

function findKey(node, key) {
  if (!isMap(node) && !isSeq(node)) return node;
  const pair = node.items.find((p) => isPair(p) && isScalar(p.key) && p.key.value === key);
  return pair?.key ?? node;
}

/** checkActionYml on a file. */
export function checkActionYmlFile(path, label = path) {
  return checkActionYml(readFileSync(path, "utf8"), label);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const paths = process.argv.slice(2);
  if (!paths.length) {
    console.error("usage: check-action-yml.mjs <action.yml>...");
    process.exit(2);
  }
  const errors = paths.flatMap((p) => checkActionYmlFile(p));
  for (const e of errors) console.error(e);
  process.exit(errors.length ? 1 : 0);
}
