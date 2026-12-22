# approval-gate-mcp

A small MCP server that shows one idea I use in production: **an AI agent can read and draft on its own, but anything risky waits for a human, and the approval only works for that exact action.**

## The problem

Agents that can send messages, spend money or delete things will eventually do the wrong one. Asking "are you sure?" in the chat is not enough: the agent can approve itself, or approve one thing and run another.

## The pattern

| Tier | What it covers | How it runs |
|------|----------------|-------------|
| A | read, list, draft | immediately |
| C | send, spend, deploy, delete | only with an approval bound to the exact action |

An approval is:

- **Bound to the exact action.** The request is hashed from the action name and its parameters. Change one word of the message and the approval no longer matches.
- **Single use.** Once consumed, it is gone.
- **Short lived.** It expires after 10 minutes.
- **Granted by a human side**, never by the agent.

Every step writes to an event log, so you can see which agent did what and why something was blocked.

## Tools

| Tool | Tier | What it does |
|------|------|--------------|
| `list_invoices` | A | Lists demo invoices, optionally by status |
| `draft_reminder` | A | Drafts a payment reminder; nothing leaves the system |
| `request_send_approval` | C, step 1 | Asks a human to approve sending exactly this text |
| `send_reminder` | C, step 2 | Sends only if the approval matches the exact action |

All data is made up, and "sending" only appends to an in-memory outbox, so the pattern can be tested safely.

## Run it

```bash
pip install -r requirements.txt
python -m pytest -q        # 7 tests
python server.py           # starts the MCP server over stdio
```

## Tests

The tests cover the cases that matter: not approved, approved once, changed text, expired approval, unknown id, and the full flow with a human approving in the middle.

## Where this comes from

I run a small AI and software studio. This is a stripped-down version of the approval rules my own operations platform uses so that agents can work all day without sending, charging or deploying anything on their own.

## License

MIT
