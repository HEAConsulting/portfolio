/**
 * @typedef {Record<string, unknown>} Fields
 * @typedef {{ fields: Fields, suspect: boolean, receivedAt: string }} Lead
 * @typedef {{ ok: true, status: 200, id: string | null, via: "store" | "fallback", suspect: boolean, repeated: boolean }} Saved
 * @typedef {{ ok: false, status: 400 | 429 | 503, reason: "invalid" | "too_many" | "not_saved", fields?: string[] }} NotSaved
 */

const filled = (v) => v !== undefined && v !== null && String(v).trim() !== "";

function withTimeout(work, ms) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms); });
  return Promise.race([Promise.resolve().then(work), late]).finally(() => clearTimeout(timer));
}

/**
 * Builds a submit function for a contact, quote or signup form.
 *
 * @param {object} options
 * @param {(lead: Lead) => Promise<{ id?: string | number, error?: unknown }>} options.save
 *   Stores the lead. It succeeded only if it returns an `id` and no `error`. Many database clients report
 *   failures as a returned `error` instead of throwing, so both are treated as failures.
 * @param {(lead: Lead) => Promise<unknown>} [options.fallback]
 *   Second way to keep the whole lead (an email, a queue) when `save` fails. Return `false` or throw if it failed.
 * @param {(lead: Lead, id: string | null) => Promise<unknown>} [options.notify] Tells your team. Never called for suspects.
 * @param {(fields: Fields) => string[]} [options.validate] Returns the names of the wrong fields.
 * @param {string} [options.trap] Name of the hidden field. Pick one that does not look like real data.
 * @param {{ take(key: string): boolean, giveBack(key: string): void }} [options.limiter]
 * @param {number} [options.repeatWindowMs] Same visitor and same content inside this window counts as one lead.
 * @param {number} [options.timeoutMs]
 * @param {(step: "save" | "fallback" | "notify", error: unknown) => void} [options.onProblem]
 * @param {() => number} [options.now]
 */
export function createIntake({
  save, fallback, notify, validate = () => [], trap, limiter,
  repeatWindowMs = 10 * 60_000, timeoutMs = 8_000, onProblem = () => {}, now = Date.now,
}) {
  if (typeof save !== "function") throw new TypeError("createIntake needs a save function");
  /** @type {Map<string, { at: number, result: Promise<Saved | NotSaved> }>} */
  const recent = new Map();
  const report = (step, error) => { try { onProblem(step, error); } catch { /* a broken logger must not lose a lead */ } };

  /** @returns {Promise<Saved | NotSaved>} */
  async function keep(lead) {
    let id = null, via = "store";
    try {
      const r = await withTimeout(() => save(lead), timeoutMs);
      if (r?.error) throw r.error;
      if (!filled(r?.id)) throw new Error("save returned no id");
      id = String(r.id);
    } catch (error) {
      report("save", error);
      if (!fallback) return { ok: false, status: 503, reason: "not_saved" };
      try {
        if (await withTimeout(() => fallback(lead), timeoutMs) === false) throw new Error("fallback returned false");
        via = "fallback";
      } catch (second) {
        report("fallback", second);
        return { ok: false, status: 503, reason: "not_saved" };
      }
    }
    if (notify && !lead.suspect) {
      // The lead is already safe: a failed notice is a problem for the team, not for the person who wrote.
      try { await withTimeout(() => notify(lead, id), timeoutMs); } catch (error) { report("notify", error); }
    }
    return { ok: true, status: 200, id, via, suspect: lead.suspect, repeated: false };
  }

  /**
   * @param {Fields} body
   * @param {{ visitor?: string }} [context] `visitor` identifies the sender for limits and repeats (an IP, a session).
   * @returns {Promise<Saved | NotSaved>}
   */
  return async function submit(body, { visitor = "" } = {}) {
    const fields = body && typeof body === "object" ? { ...body } : {};
    const suspect = Boolean(trap && filled(fields[trap]));
    if (trap) delete fields[trap];

    const wrong = validate(fields);
    if (wrong.length) return { ok: false, status: 400, reason: "invalid", fields: wrong };

    const t = now();
    for (const [key, old] of recent) if (t - old.at >= repeatWindowMs) recent.delete(key);
    // `suspect` is part of the key: a clean retry after a flagged one is a new lead, not a repeat.
    const key = JSON.stringify([visitor, suspect, Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1))]);
    const before = recent.get(key);
    if (before) {
      const r = await before.result;
      return r.ok ? { ...r, repeated: true } : r;
    }

    if (limiter && !limiter.take(visitor)) return { ok: false, status: 429, reason: "too_many" };
    const result = keep({ fields, suspect, receivedAt: new Date(t).toISOString() });
    recent.set(key, { at: t, result });
    const r = await result;
    if (!r.ok) { recent.delete(key); limiter?.giveBack(visitor); } // a failure must not block the next try
    return r;
  };
}

/** Fixed window limiter for one process. Use a shared store if your app runs on several servers. */
export function memoryLimiter({ max = 5, windowMs = 60 * 60_000, now = Date.now } = {}) {
  const seen = new Map();
  return {
    take(key) {
      const t = now();
      for (const [k, v] of seen) if (t - v.from >= windowMs) seen.delete(k);
      const v = seen.get(key) ?? { from: t, n: 0 };
      if (v.n >= max) return false;
      seen.set(key, { ...v, n: v.n + 1 });
      return true;
    },
    giveBack(key) { const v = seen.get(key); if (v && v.n > 0) seen.set(key, { ...v, n: v.n - 1 }); },
  };
}
