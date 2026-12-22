"""Approval gate: a risky action only runs with a token that is
bound to the exact action, single use and short lived."""
import hashlib
import json
import secrets
import time

TTL_SECONDS = 600  # 10 minutes


def action_fingerprint(action: str, params: dict) -> str:
    """Stable hash of the exact action. Any change in params changes the hash."""
    canonical = json.dumps({"action": action, "params": params}, sort_keys=True)
    return hashlib.sha256(canonical.encode()).hexdigest()


class ApprovalGate:
    def __init__(self, ttl: int = TTL_SECONDS, clock=time.time):
        self._ttl = ttl
        self._clock = clock
        self._pending: dict[str, dict] = {}

    def request(self, action: str, params: dict) -> str:
        """Create an approval request. Returns the request id a human reviews."""
        req_id = secrets.token_hex(4)
        self._pending[req_id] = {
            "fingerprint": action_fingerprint(action, params),
            "created": self._clock(),
            "approved": False,
        }
        return req_id

    def approve(self, req_id: str) -> bool:
        """Called by the human side (a button, a card, a CLI), never by the agent."""
        item = self._pending.get(req_id)
        if not item:
            return False
        item["approved"] = True
        return True

    def consume(self, req_id: str, action: str, params: dict) -> bool:
        """True only if approved, not expired, not used, and for this exact action."""
        item = self._pending.get(req_id)
        if not item or not item["approved"]:
            return False
        if self._clock() - item["created"] > self._ttl:
            del self._pending[req_id]
            return False
        if item["fingerprint"] != action_fingerprint(action, params):
            return False
        del self._pending[req_id]  # single use
        return True
