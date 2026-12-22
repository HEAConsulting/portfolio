import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from orchestra import ApprovalGate, Limits, Orchestrator, Records, Task  # noqa: E402


def make(agent=lambda goal, feedback: "ok", reviewer=lambda draft: "", **kw):
    return Orchestrator({"a": agent}, reviewer, ApprovalGate(), **kw)


def test_limits_follow_memory_and_disk():
    limits = Limits()
    assert limits.slots(72, 60) == 6
    assert limits.slots(80, 60) == 1
    assert limits.slots(90, 60) == 0
    assert limits.slots(72, 15) == 0


def test_nothing_starts_when_the_machine_is_full():
    calls = []
    team = make(agent=lambda g, f: calls.append(g) or "ok")
    assert team.run([Task("t", "g", "a")], 95, 60)["t"]["state"] == "waiting"
    assert calls == []


def test_never_more_agents_than_slots():
    lock, pair = threading.Lock(), threading.Barrier(2, timeout=5)
    live, peak = [0], [0]

    def agent(goal, feedback):
        with lock:
            live[0] += 1
            peak[0] = max(peak[0], live[0])
        pair.wait()
        with lock:
            live[0] -= 1
        return "ok"

    make(agent=agent, limits=Limits(max_agents=2)).run([Task(str(i), "g", "a") for i in range(6)], 50, 60)
    assert peak[0] == 2


def test_reviewer_sends_work_back():
    team = make(lambda g, feedback: "good" if feedback else "bad", lambda d: "fix it" if d == "bad" else "")
    result = team.run([Task("t", "g", "a")], 50, 60)["t"]
    assert (result["state"], result["rounds"]) == ("done", 2)


def test_failed_review_never_asks_for_approval():
    result = make(reviewer=lambda d: "still wrong").run([Task("t", "g", "a", risky=True)], 50, 60)["t"]
    assert result["state"] == "blocked"
    assert "approval" not in result


def test_risky_step_runs_once_and_only_as_approved():
    team, task = make(), Task("t", "g", "a", risky=True)
    result = team.run([task], 50, 60)["t"]
    assert not team.release(task, result)
    team.gate.approve(result["approval"])
    assert not team.release(task, {**result, "draft": "changed"})
    assert team.release(task, result)
    assert not team.release(task, result)


def test_log_detects_edits():
    log = Records()
    log.add(step="one")
    log.add(step="two")
    assert log.intact()
    log.entries[0]["event"]["step"] = "edited"
    assert not log.intact()
