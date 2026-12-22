"""Mini multi-agent layer: capped parallel work, a separate reviewer,
human approval for risky steps and a tamper-evident log. Models are simulated."""
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "approval-gate-mcp"))
from approvals import ApprovalGate  # noqa: E402

Agent = Callable[[str, str], str]  # (goal, feedback) -> draft


@dataclass(frozen=True)
class Task:
    name: str
    goal: str
    agent: str
    risky: bool = False  # money, outbound messages, production, deletions


@dataclass(frozen=True)
class Limits:
    max_agents: int = 6
    ram_target: float = 80.0  # above this, run one at a time
    ram_stop: float = 90.0
    disk_stop_gb: float = 15.0

    def slots(self, ram_percent: float, disk_free_gb: float) -> int:
        """How many agents may start now. Zero means wait."""
        if ram_percent >= self.ram_stop or disk_free_gb <= self.disk_stop_gb:
            return 0
        return 1 if ram_percent >= self.ram_target else self.max_agents


class Records:
    """Append-only log. Each entry carries the hash of the previous one."""

    def __init__(self):
        self.entries: list[dict] = []

    @staticmethod
    def _hash(previous: str, event: dict) -> str:
        return hashlib.sha256((previous + json.dumps(event, sort_keys=True)).encode()).hexdigest()

    def add(self, **event) -> None:
        previous = self.entries[-1]["hash"] if self.entries else ""
        self.entries.append({"event": event, "hash": self._hash(previous, event)})

    def intact(self) -> bool:
        previous = ""
        for entry in self.entries:
            if entry["hash"] != self._hash(previous, entry["event"]):
                return False
            previous = entry["hash"]
        return True


class Orchestrator:
    def __init__(self, agents: dict[str, Agent], reviewer: Callable[[str], str],
                 gate: ApprovalGate, limits: Limits = Limits(), max_rounds: int = 2):
        self.agents, self.reviewer, self.gate = agents, reviewer, gate
        self.limits, self.max_rounds = limits, max_rounds
        self.records = Records()

    def _work(self, task: Task) -> dict:
        """Write, review, fix. The reviewer sees the draft, never the author's reasoning."""
        feedback = ""
        for round_number in range(1, self.max_rounds + 1):
            draft = self.agents[task.agent](task.goal, feedback)
            feedback = self.reviewer(draft)  # empty string means it passed
            if not feedback:
                return {"draft": draft, "rounds": round_number, "state": "reviewed"}
        return {"draft": draft, "rounds": self.max_rounds, "state": "blocked", "reason": feedback}

    def run(self, tasks: list[Task], ram_percent: float, disk_free_gb: float) -> dict[str, dict]:
        slots = self.limits.slots(ram_percent, disk_free_gb)
        if slots == 0:
            self.records.add(step="waiting", ram=ram_percent, disk=disk_free_gb)
            return {t.name: {"state": "waiting"} for t in tasks}
        with ThreadPoolExecutor(max_workers=slots) as pool:
            results = dict(zip((t.name for t in tasks), pool.map(self._work, tasks)))
        for task in tasks:
            result = results[task.name]
            if result["state"] == "reviewed":
                if task.risky:
                    result["approval"] = self.gate.request(task.name, {"draft": result["draft"]})
                    result["state"] = "needs approval"
                else:
                    result["state"] = "done"
            self.records.add(step=result["state"], task=task.name, agent=task.agent, rounds=result["rounds"])
        return results

    def release(self, task: Task, result: dict) -> bool:
        """Runs a risky step once, and only for the exact draft a person approved."""
        ok = self.gate.consume(result.get("approval", ""), task.name, {"draft": result["draft"]})
        self.records.add(step="released" if ok else "refused", task=task.name)
        return ok
