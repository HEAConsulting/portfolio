#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { compare, leaks, texts, visibleText } from "./index.js";

const HELP = `i18n-gaps <folder with one JSON per language> --source en [options]

  --pages <folder>    also check saved pages: <folder>/<language>/<page>.html
  --min-words <n>     ignore equal texts shorter than this (default 4)
  --allow <file>      JSON list of texts that may stay the same

Exit code: 0 nothing found, 1 gaps found, 2 wrong use.`;

const stop = (message) => { console.error(message); process.exit(2); };
const json = (file) => { try { return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (e) { return stop(`Cannot read ${file}: ${e.message}`); } };

let args;
try {
  args = parseArgs({ allowPositionals: true, options: { source: { type: "string" }, pages: { type: "string" }, "min-words": { type: "string", default: "4" }, allow: { type: "string" }, help: { type: "boolean" } } });
} catch (e) { stop(`${e.message}\n\n${HELP}`); }
const { values: v, positionals: [folder] } = args;
if (v.help) { console.log(HELP); process.exit(0); }
const minWords = Number(v["min-words"]);
if (!folder || !v.source || !Number.isInteger(minWords) || minWords < 1) stop(HELP);
if (!existsSync(folder)) stop(`Folder not found: ${folder}`);

const languages = readdirSync(folder).filter((f) => f.endsWith(".json")).map((f) => basename(f, ".json")).sort();
if (!languages.includes(v.source)) stop(`${v.source}.json is not in ${folder}`);
const others = languages.filter((l) => l !== v.source);
if (!others.length) stop(`Only ${v.source}.json found: there is nothing to compare`);
const allow = v.allow ? json(v.allow) : [];
if (!Array.isArray(allow) || allow.some((x) => typeof x !== "string")) stop("--allow must be a JSON list of texts");

const source = json(join(folder, `${v.source}.json`));
const short = (s) => (s.length > 70 ? `${s.slice(0, 69)}…` : s);
let total = 0;
for (const l of others) {
  const found = compare(source, json(join(folder, `${l}.json`)), { minWords, allow }).map((g) => `${g.problem.padEnd(12)} ${g.path}${g.source ? `  "${short(g.source)}"` : ""}`);
  if (v.pages) {
    const dir = join(v.pages, l), original = join(v.pages, v.source);
    if (!existsSync(dir)) stop(`Folder not found: ${dir}`);
    const pages = readdirSync(dir).filter((f) => f.endsWith(".html"));
    if (!pages.length) stop(`No pages in ${dir}`);
    for (const p of pages) {
      const twin = join(original, p);
      const known = existsSync(twin) ? texts(source).concat(visibleText(readFileSync(twin, "utf8"))) : texts(source);
      for (const s of leaks(readFileSync(join(dir, p), "utf8"), known, { minWords, allow })) found.push(`${"on page".padEnd(12)} ${p}  "${short(s)}"`);
    }
  }
  console.log(`${l}: ${found.length ? `${found.length} to review` : "complete"}`);
  for (const line of found) console.log(`  ${line}`);
  total += found.length;
}
process.exitCode = total ? 1 : 0;
