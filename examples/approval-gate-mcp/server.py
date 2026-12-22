"""Demo MCP server: three tiers of action, the risky one waits for a human.

A  read / draft        -> runs immediately
C  send / spend / delete -> runs only with an approval bound to the exact action

All data here is made up. No real customers, no real sending: the 'send' tool
only appends to an in-memory outbox so the pattern can be tested safely.
"""
from mcp.server.fastmcp import FastMCP

from approvals import ApprovalGate

mcp = FastMCP("approval-gate-demo")
gate = ApprovalGate()

INVOICES = [
    {"id": "INV-001", "customer": "Demo Cafe", "amount_mxn": 4200, "status": "paid"},
    {"id": "INV-002", "customer": "Demo Studio", "amount_mxn": 9800, "status": "overdue"},
]
OUTBOX: list[dict] = []
EVENT_LOG: list[dict] = []


def log(event: str, **data) -> None:
    EVENT_LOG.append({"event": event, **data})


@mcp.tool()
def list_invoices(status: str = "") -> list[dict]:
    """Tier A. Read-only. Optionally filter by status (paid, overdue)."""
    log("list_invoices", status=status)
    return [i for i in INVOICES if not status or i["status"] == status]


@mcp.tool()
def draft_reminder(invoice_id: str) -> dict:
    """Tier A. Drafts a payment reminder. Nothing leaves the system."""
    inv = next((i for i in INVOICES if i["id"] == invoice_id), None)
    if not inv:
        return {"error": "invoice not found"}
    text = (f"Hi {inv['customer']}, a friendly reminder that invoice {inv['id']} "
            f"for MXN {inv['amount_mxn']:,} is pending. Thank you!")
    log("draft_reminder", invoice_id=invoice_id)
    return {"invoice_id": invoice_id, "text": text}


@mcp.tool()
def request_send_approval(invoice_id: str, text: str) -> dict:
    """Tier C, step 1. Asks a human to approve sending exactly this text."""
    req_id = gate.request("send_reminder", {"invoice_id": invoice_id, "text": text})
    log("approval_requested", req_id=req_id, invoice_id=invoice_id)
    return {"approval_id": req_id, "status": "waiting for a human"}


@mcp.tool()
def send_reminder(invoice_id: str, text: str, approval_id: str) -> dict:
    """Tier C, step 2. Sends only if the approval matches this exact action."""
    ok = gate.consume(approval_id, "send_reminder", {"invoice_id": invoice_id, "text": text})
    if not ok:
        log("send_blocked", approval_id=approval_id, invoice_id=invoice_id)
        return {"sent": False, "reason": "no valid approval for this exact action"}
    OUTBOX.append({"invoice_id": invoice_id, "text": text})
    log("sent", approval_id=approval_id, invoice_id=invoice_id)
    return {"sent": True}


if __name__ == "__main__":
    mcp.run()
