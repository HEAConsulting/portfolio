/**
 * @typedef {"missing" | "extra" | "type" | "empty" | "same" | "placeholders"} Problem
 * @typedef {{ path: string, problem: Problem, source?: string, target?: string }} Gap
 */

const kind = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
export const words = (s) => (s.match(/\p{L}[\p{L}\p{M}'’-]*/gu) ?? []).length;
export const normalize = (s) => s.replace(/[\s\u00a0\u202f]+/g, " ").trim();

/** Placeholders such as {name}, {{name}}, ${name}, %s and %1$s. Order does not matter, because languages reorder them. */
export const placeholders = (s) => (s.match(/\$?\{\{?\s*[\w.]+\s*\}?\}|%(?:\d+\$)?[sd]/g) ?? []).map((p) => p.replace(/\s/g, "")).sort();

/**
 * Compares one language with the source language.
 *
 * @param {unknown} source
 * @param {unknown} target
 * @param {{ minWords?: number, allow?: string[] }} [options]
 *   `minWords`: shorter texts may be equal in both languages (names, "Menu", "Blog"). `allow`: exact texts that may stay the same.
 * @returns {Gap[]}
 */
export function compare(source, target, { minWords = 4, allow = [] } = {}) {
  const ok = new Set(allow.map(normalize));
  /** @type {Gap[]} */
  const gaps = [];
  const walk = (a, b, path) => {
    if (b === undefined) return void gaps.push({ path, problem: "missing", ...(typeof a === "string" ? { source: a } : {}) });
    if (kind(a) !== kind(b)) return void gaps.push({ path, problem: "type" });
    if (typeof a === "string") {
      if (normalize(a) && !normalize(b)) gaps.push({ path, problem: "empty", source: a });
      else if (words(a) >= minWords && normalize(a) === normalize(b) && !ok.has(normalize(a))) gaps.push({ path, problem: "same", source: a, target: b });
      else if (placeholders(a).join() !== placeholders(b).join()) gaps.push({ path, problem: "placeholders", source: a, target: b });
    } else if (a && typeof a === "object") {
      const at = (k) => (Array.isArray(a) ? `${path}[${k}]` : path ? `${path}.${k}` : k);
      for (const k of Object.keys(a)) walk(a[k], Object.hasOwn(b, k) ? b[k] : undefined, at(k));
      for (const k of Object.keys(b)) if (!Object.hasOwn(a, k)) gaps.push({ path: at(k), problem: "extra" });
    }
  };
  walk(source, target, "");
  return gaps;
}

/** All the texts of a language file. @returns {string[]} */
export const texts = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(texts) : []);

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", mdash: "—", ndash: "–" };
const point = (n, raw) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : raw);
const decode = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => (hex ? point(parseInt(hex, 16), all) : dec ? point(Number(dec), all) : NAMED[name.toLowerCase()] ?? all));
const INLINE = "a|abbr|b|bdi|cite|code|em|i|mark|q|s|small|span|strong|sub|sup|time|u|wbr";

/**
 * Text a visitor can read or hear in a page: blocks of text plus alt, title, placeholder, aria-label and meta descriptions.
 * It is a light reader for checks, not a full HTML parser.
 * @param {string} html @returns {string[]}
 */
export function visibleText(html) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, "\n");
  const out = [];
  for (const [tag] of clean.matchAll(/<[a-z][^>]*>/gi)) {
    for (const m of tag.matchAll(/\s(?:alt|title|placeholder|aria-label)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) out.push(m[1] ?? m[2]);
    if (/^<meta\b/i.test(tag) && /\b(?:name|property)\s*=\s*["'](?:og:|twitter:)?(?:title|description)["']/i.test(tag)) out.push(tag.match(/\scontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find((x) => x !== undefined) ?? "");
  }
  out.push(...clean.replace(new RegExp(`</?(?:${INLINE})\\b[^>]*>`, "gi"), "").replace(/<[^>]+>/g, "\n").split("\n\n").flatMap((b) => b.split("\n")));
  return [...new Set(out.map((s) => normalize(decode(s))).filter(Boolean))];
}

/**
 * Source language sentences that still show up in a page of another language.
 * It finds text written straight in the code, which comparing language files cannot see, as long as you know the source sentence:
 * pass the texts of your language file or, better, `visibleText()` of the same page in the source language.
 *
 * @param {string} html @param {string[]} sourceTexts @param {{ minWords?: number, allow?: string[] }} [options]
 * @returns {string[]}
 */
export function leaks(html, sourceTexts, { minWords = 4, allow = [] } = {}) {
  const ok = new Set(allow.map(normalize));
  const source = new Set(sourceTexts.map(normalize).filter((s) => words(s) >= minWords && !ok.has(s)));
  return visibleText(html).filter((s) => source.has(s));
}
