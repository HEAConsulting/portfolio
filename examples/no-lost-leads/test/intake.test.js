import assert from "node:assert/strict";
import { test } from "node:test";
import { createIntake, memoryLimiter } from "../src/index.js";

const ana = { name: "Ana Example", email: "ana@example.com", message: "I need a quote" };
function fakes(extra = {}) {
  const saved = [], mailed = [], told = [], problems = [];
  const submit = createIntake({
    save: async (l) => { saved.push(l); return { id: saved.length }; },
    fallback: async (l) => { mailed.push(l); },
    notify: async (l) => { told.push(l); },
    onProblem: (step) => problems.push(step),
    trap: "x_9f2", ...extra,
  });
  return { submit, saved, mailed, told, problems };
}

test("saves, tells the team and says yes", async () => {
  const f = fakes(), r = await f.submit(ana, { visitor: "a" });
  assert.deepEqual([r.ok, r.id, r.via, f.saved.length, f.told.length], [true, "1", "store", 1, 1]);
});

for (const [name, save] of Object.entries({
  "throws": async () => { throw new Error("down"); },
  "throws before returning a promise": () => { throw new Error("down"); },
  "returns an error object": async () => ({ id: 7, error: { message: "denied" } }),
  "returns nothing": async () => undefined,
  "never answers": () => new Promise(() => {}),
})) {
  test(`save ${name}: the whole lead goes to the fallback`, async () => {
    const f = fakes({ save, timeoutMs: 20 }), r = await f.submit(ana);
    assert.deepEqual([r.ok, r.via, f.mailed.length, f.problems], [true, "fallback", 1, ["save"]]);
    assert.deepEqual(f.mailed[0].fields, ana);
  });
  test(`save ${name} and no fallback: it does not say yes`, async () => {
    const r = await fakes({ save, fallback: undefined, timeoutMs: 20 }).submit(ana);
    assert.deepEqual(r, { ok: false, status: 503, reason: "not_saved" });
  });
}

for (const [name, fallback] of Object.entries({ "throws": async () => { throw new Error("down"); }, "returns false": async () => false })) {
  test(`both fail (fallback ${name}): honest error, and the next try is not blocked`, async () => {
    let up = false;
    const f = fakes({ save: async () => (up ? { id: 1 } : { error: "down" }), fallback, limiter: memoryLimiter({ max: 1 }) });
    assert.equal((await f.submit(ana)).status, 503);
    up = true;
    const r = await f.submit(ana);
    assert.deepEqual([r.ok, r.repeated], [true, false]);
  });
}

test("a filled trap is saved and flagged, without waking the team", async () => {
  const f = fakes(), r = await f.submit({ ...ana, x_9f2: "filled by the browser" });
  assert.deepEqual([r.ok, r.suspect, f.saved.length, f.told.length], [true, true, 1, 0]);
  assert.equal("x_9f2" in f.saved[0].fields, false);
});

test("a clean retry after a flagged one is not taken as a repeat", async () => {
  const f = fakes();
  await f.submit({ ...ana, x_9f2: "x" });
  const r = await f.submit(ana);
  assert.deepEqual([r.repeated, f.saved.length, f.told.length], [false, 2, 1]);
});

test("a double click saves once, whatever the field order", async () => {
  const f = fakes();
  const [a, b] = await Promise.all([f.submit(ana), f.submit({ message: ana.message, email: ana.email, name: ana.name })]);
  assert.deepEqual([a.repeated, b.repeated, f.saved.length], [false, true, 1]);
});

test("same words from another visitor, or after the window, are new leads", async () => {
  let t = 0;
  const f = fakes({ now: () => t, repeatWindowMs: 100 });
  await f.submit(ana, { visitor: "a" }); await f.submit(ana, { visitor: "b" });
  t = 100; await f.submit(ana, { visitor: "a" });
  assert.equal(f.saved.length, 3);
});

test("a failed notice or a broken logger does not turn a saved lead into an error", async () => {
  const f = fakes({ notify: async () => { throw new Error("mail down"); }, onProblem: () => { throw new Error("logger down"); } });
  assert.equal((await f.submit(ana)).ok, true);
});

test("wrong fields and too many tries are said clearly, and nothing is saved", async () => {
  const f = fakes({ validate: (x) => (x.email ? [] : ["email"]), limiter: memoryLimiter({ max: 1 }) });
  assert.deepEqual(await f.submit({ name: "Ana" }), { ok: false, status: 400, reason: "invalid", fields: ["email"] });
  assert.equal((await f.submit(ana)).ok, true);
  assert.deepEqual(await f.submit({ ...ana, message: "another" }), { ok: false, status: 429, reason: "too_many" });
  assert.equal(f.saved.length, 1);
});

test("an empty or broken body does not crash", async () => {
  for (const body of [null, undefined, "text"]) assert.equal((await fakes({ validate: (x) => (x.email ? [] : ["email"]) }).submit(body)).status, 400);
});
