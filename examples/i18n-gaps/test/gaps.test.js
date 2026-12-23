import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { compare, leaks, placeholders, texts, visibleText } from "../src/index.js";

const problems = (a, b, o) => compare(a, b, o).map((g) => `${g.problem} ${g.path}`);

test("a complete translation has no gaps", () => {
  assert.deepEqual(compare({ a: "Book your first visit today", b: ["One", { c: "Two" }] }, { a: "Prenota oggi la tua prima visita", b: ["Uno", { c: "Due" }] }), []);
});

test("finds missing, extra, empty and wrong type, with the exact place", () => {
  const en = { a: "Hello", b: { c: ["x", "y"] }, d: "Text", e: { f: "x" } };
  assert.deepEqual(problems(en, { a: "", b: { c: ["x"] }, d: ["Text"], z: "?" }).sort(), ["empty a", "extra z", "missing b.c[1]", "missing e", "type d"]);
});

test("a sentence left in the source language is a gap; names and short words are not", () => {
  const en = { a: "We reply as soon as we can", b: "Blog", c: "Acme Tools and Parts Company" };
  assert.deepEqual(problems(en, { ...en }, { allow: ["Acme Tools and Parts Company"] }), ["same a"]);
  assert.deepEqual(problems(en, { ...en }, { minWords: 1 }), ["same a", "same b", "same c"]);
});

test("odd spaces do not hide an untranslated sentence", () => {
  assert.deepEqual(problems({ a: "We reply as soon as we can" }, { a: "We reply as  soon\u00a0as we can " }), ["same a"]);
});

test("placeholders must survive, in any order", () => {
  assert.deepEqual(placeholders("{a} {{ b }} ${c} %s %2$d 50%"), ["${c}", "%2$d", "%s", "{a}", "{{b}}"].sort());
  assert.deepEqual(compare({ a: "{n} of {total} done" }, { a: "{total}: {n} fatti" }), []);
  assert.deepEqual(problems({ a: "You have {n} items" }, { a: "Hai {num} articoli" }), ["placeholders a"]);
});

test("keys inherited from Object do not count as translated", () => {
  assert.deepEqual(problems({ toString: "Text" }, {}), ["missing toString"]);
});

test("reads what a visitor reads: joined inline text, attributes and entities, no scripts", () => {
  const seen = visibleText(`<title>Hi</title><meta name="description" content="About us"><p>We <b>never</b> stop&nbsp;&amp; rest</p><img alt='A dog'><input placeholder="Your name"><script>var a="secret text"</script><!-- note --><p>it&#8217;s</p>`);
  for (const s of ["Hi", "About us", "We never stop & rest", "A dog", "Your name", "it’s"]) assert.ok(seen.includes(s), s);
  assert.equal(seen.some((s) => /secret|note/.test(s)), false);
});

test("a broken entity does not crash the reader", () => {
  assert.deepEqual(visibleText("<p>a &#99999999; b &foo; c</p>"), ["a &#99999999; b &foo; c"]);
});

test("finds a sentence written straight in the code", () => {
  const en = "<p>We <b>never</b> bake for two days.</p><p>Menu</p>", fr = "<p>We never bake for two days.</p><p>Menu</p><p>Bonjour à toutes et à tous</p>";
  assert.deepEqual(leaks(fr, visibleText(en)), ["We never bake for two days."]);
  assert.deepEqual(leaks(fr, visibleText(en), { allow: ["We never bake for two days."] }), []);
});

test("texts() lists every text of a file", () => assert.deepEqual(texts({ a: "1", b: ["2", { c: "3", d: 4, e: null }] }), ["1", "2", "3"]));

const root = fileURLToPath(new URL("..", import.meta.url));
const cli = (...a) => spawnSync(process.execPath, ["src/cli.js", ...a], { cwd: root, encoding: "utf8" });

test("the command reports the planted gaps and exits with 1", () => {
  const r = cli("examples/locales", "--source", "en", "--pages", "examples/pages");
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /fr: 5 to review/);
  assert.match(r.stdout, /it: 1 to review\n {2}on page +index\.html {2}"A loaf on a wooden table"/);
  for (const s of [/same +hero\.title/, /placeholders +cart\.count/, /missing +cart\.empty/, /missing +steps\[2\]/, /on page +index\.html {2}"We never bake/]) assert.match(r.stdout, s);
});

test("wrong use exits with 2, never with a false 'complete'", () => {
  for (const a of [[], ["examples/locales"], ["nope", "--source", "en"], ["examples/locales", "--source", "de"], ["examples/locales", "--source", "en", "--pages", "nope"], ["examples/locales", "--source", "en", "--min-words", "x"], ["examples/locales", "--bad"]]) {
    const r = cli(...a);
    assert.equal(r.status, 2, a.join(" ")); assert.equal(r.stdout, "", a.join(" "));
  }
});
