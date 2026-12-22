# agent-orchestra
A small multi-agent layer in plain Python. The models are simulated, so it needs no keys and costs nothing to run.

It shows four ideas from the platform I run my company on, rewritten from scratch with invented data:

1. **Capacity first.** Memory and disk decide how many agents start.
2. **A separate reviewer.** The agent that writes is not the one that approves the draft.
3. **A person for risky steps.** Approval covers the exact text, works once and expires.
4. **A log that shows edits.** Each entry carries the hash of the previous one.

```bash
python demo.py
pip install "pytest>=8"
pytest -q
```

**Limits.** This is a teaching example. Everything lives in memory, the gate does not check who approves, and someone able to rewrite the whole log could rebuild its hashes.
