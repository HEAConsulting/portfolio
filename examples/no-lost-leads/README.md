# no-lost-leads

**A form handler that only says "sent" when the request was really saved.**

Contact forms fail quietly. The page says "Thanks!" while the database rejected the row, or a hidden anti-bot field filled by the visitor's own browser sends a real customer to the bin. Nobody finds out, because nobody complains about a reply they are still waiting for.

This small library puts the order of steps in one place. No dependencies.

## What it guarantees

| Situation | What happens |
|---|---|
| `save` throws, returns an error, returns no id or never answers | The whole lead goes to your fallback |
| The fallback fails too | The person gets an error and can try again right away |
| The hidden field arrives filled | The lead is saved and flagged for review. It is never dropped |
| The person tries again without the hidden field | It counts as a new, clean lead |
| Double click | Saved once |
| Your notification fails | The lead is still saved and you get a `notify` problem |

## Who it is for

Teams with a contact, quote or signup form and their own backend. It works with any framework: you pass the functions that save, send and notify.

## Use it

```js
import { createIntake, memoryLimiter } from "no-lost-leads";

const submit = createIntake({
  trap: "x_9f2",                                  // hidden field; choose your own name
  limiter: memoryLimiter({ max: 5 }),
  validate: (f) => (f.email ? [] : ["email"]),
  save: async (lead) => db.insertLead(lead),      // must return { id } or { error }
  fallback: async (lead) => email.sendToTeam(lead),
  notify: async (lead, id) => chat.tellTeam(id),
  onProblem: (step, error) => log.warn(step, error),
});

const result = await submit(body, { visitor: ip });
// { ok: true, id, via: "store" | "fallback", suspect, repeated }
// { ok: false, status: 400 | 429 | 503, reason, fields? }
```

Show "sent" only when `result.ok` is true. Otherwise keep what the person typed and offer another way to reach you.

## Run it

```bash
npm run example   # invented data, nothing is sent
npm test
```

## Limits

- Repeats and `memoryLimiter` live in one process. With several servers, use a shared limiter and a unique key in your database.
- If `save` times out but finishes later, the lead can exist twice: in your database and in the fallback. A duplicate is easier to fix than a lost customer.
- The limiter counts per visitor. The hidden field only stops simple bots.
- Flagged leads do not trigger `notify`. Review them regularly, or a real person keeps waiting.
- Leads contain personal data. Do not print them in `onProblem`.
- Not published to npm. Copy the folder or install it from a local path.

MIT License. See [LICENSE](LICENSE).
