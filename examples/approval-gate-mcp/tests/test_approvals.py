import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from approvals import ApprovalGate  # noqa: E402

ACTION = ("send_reminder", {"invoice_id": "INV-002", "text": "Please pay"})


def test_not_approved_is_blocked():
    g = ApprovalGate()
    rid = g.request(*ACTION)
    assert g.consume(rid, *ACTION) is False


def test_approved_exact_action_runs_once():
    g = ApprovalGate()
    rid = g.request(*ACTION)
    g.approve(rid)
    assert g.consume(rid, *ACTION) is True
    assert g.consume(rid, *ACTION) is False  # single use


def test_changed_text_is_blocked():
    g = ApprovalGate()
    rid = g.request(*ACTION)
    g.approve(rid)
    assert g.consume(rid, "send_reminder", {"invoice_id": "INV-002", "text": "Different"}) is False


def test_expired_is_blocked():
    now = [1000.0]
    g = ApprovalGate(ttl=600, clock=lambda: now[0])
    rid = g.request(*ACTION)
    g.approve(rid)
    now[0] += 601
    assert g.consume(rid, *ACTION) is False


def test_unknown_id_is_blocked():
    assert ApprovalGate().consume("nope", *ACTION) is False
