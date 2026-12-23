// Runs with invented data. Nothing is sent anywhere.
import { createIntake, memoryLimiter } from "../src/index.js";

let databaseUp = true;
const database = [], mailbox = [];
const submit = createIntake({
  trap: "x_9f2",
  limiter: memoryLimiter({ max: 5 }),
  validate: (f) => ["name", "email"].filter((k) => !String(f[k] ?? "").trim()),
  save: async (lead) => (databaseUp ? { id: database.push(lead) } : { error: "database down" }),
  fallback: async (lead) => { mailbox.push(lead); },
  notify: async (lead) => console.log(`   team notified: ${lead.fields.name}`),
  onProblem: (step, error) => console.log(`   problem in ${step}: ${error.message ?? error}`),
});

async function show(title, body) {
  console.log(title);
  const r = await submit(body, { visitor: "demo" });
  console.log(`   ${r.ok ? `saved via ${r.via}${r.suspect ? ", flagged for review" : ""}${r.repeated ? ", already had it" : ""}` : `NOT saved: ${r.reason}`}\n`);
}

const ana = { name: "Ana Example", email: "ana@example.com", message: "Quote for a small shop" };
await show("1. A normal request", ana);
await show("2. The same click twice", ana);
await show("3. The browser filled the hidden field", { ...ana, name: "Luis Example", x_9f2: "https://example.com" });
await show("4. The email is missing", { name: "Eva Example" });
databaseUp = false;
await show("5. The database is down", { ...ana, name: "Marta Example" });
console.log(`In the database: ${database.length}. In the backup mailbox: ${mailbox.length}. Lost: 0.`);
