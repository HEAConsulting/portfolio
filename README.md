# approval-gate-mcp

**An AI agent can read and draft on its own. Sending, spending or deleting waits for a person, and the approval only works for that exact action.**

By Giancarlo Guagnelli · Solutions & Deployment Engineer · HEA Consulting · Querétaro, Mexico

This is a small, runnable version of the approval rules I use in production, rewritten with invented data. No real customers, no real sending.

## What it does

| Tier | What it covers | How it runs |
|---|---|---|
| A | Read, list, draft | Immediately |
| C | Send, spend, deploy, delete | Only with an approval bound to the exact action |

An approval is tied to the action and its parameters, works once and expires after 10 minutes. Change one word of the message and it no longer matches.

| Folder | What it is |
|---|---|
| [`examples/approval-gate-mcp`](examples/approval-gate-mcp) | The approval gate as an MCP server, in Python |
| [`examples/agent-orchestra`](examples/agent-orchestra) | The same gate inside a small multi-agent loop: limited capacity, a separate reviewer and a log that shows edits. Models are simulated |
| [`examples/no-lost-leads`](examples/no-lost-leads) | A form handler that only says "sent" when the request was really saved. JavaScript, no dependencies |
| [`examples/i18n-gaps`](examples/i18n-gaps) | Finds text that was never translated, in language files and in finished pages. JavaScript, no dependencies |

## Install and run

```bash
cd examples/approval-gate-mcp
pip install -r requirements.txt
python server.py           # starts the MCP server over stdio
```

The multi-agent demo needs only Python, no keys and no network:

```bash
cd examples/agent-orchestra
python demo.py
```

The two JavaScript libraries need only Node 20 or later:

```bash
cd examples/no-lost-leads   # or examples/i18n-gaps
npm run example
```

## Tests

Run `python -m pytest -q` inside each Python folder and `npm test` inside each JavaScript one. For the approval gate they cover what matters: not approved, approved once, changed text, expired approval, unknown id, and the full flow with a person approving in the middle.

## Limits

- This is a teaching example. Everything lives in memory.
- The gate does not check who approves. A real system needs a verified identity there.
- Someone able to rewrite the whole log could rebuild its hashes.

## Contact

[LinkedIn](https://www.linkedin.com/in/giancarlo-guagnelli) · guagnelli@consultinghea.com

MIT License
