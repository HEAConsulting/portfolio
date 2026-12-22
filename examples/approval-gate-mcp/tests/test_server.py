import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import server  # noqa: E402


def test_send_without_approval_is_blocked():
    r = server.send_reminder("INV-002", "hello", "bad-id")
    assert r["sent"] is False
    assert server.OUTBOX == []


def test_full_flow_with_human_approval():
    d = server.draft_reminder("INV-002")
    req = server.request_send_approval("INV-002", d["text"])
    server.gate.approve(req["approval_id"])  # the human side
    r = server.send_reminder("INV-002", d["text"], req["approval_id"])
    assert r["sent"] is True
    assert len(server.OUTBOX) == 1
    assert any(e["event"] == "sent" for e in server.EVENT_LOG)
