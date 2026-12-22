"""Invented company, simulated models. No keys, no network, no cost."""
from orchestra import ApprovalGate, Orchestrator, Task


def builder(goal, feedback):
    # First draft trusts any address that starts with "/". The reviewer catches it.
    return "redirect: resolved same-site path only" if feedback else "redirect: anything starting with /"


def writer(goal, feedback):
    return "Your invoice INV-002 is due on Friday."


def reviewer(draft):
    return "'//other-site.com' also starts with '/'" if "anything" in draft else ""


tasks = [
    Task("fix-login", "Return people to the page they came from", "builder"),
    Task("send-reminder", "Remind the client about INV-002", "writer", risky=True),
]
gate = ApprovalGate()
team = Orchestrator({"builder": builder, "writer": writer}, reviewer, gate)

print("1. Memory is too high:", {k: v["state"] for k, v in team.run(tasks, 93, 60).items()})

results = team.run(tasks, 72, 60)
print("2. Work and review:")
for name, r in results.items():
    print(f"   {name}: {r['state']} after {r['rounds']} round(s)")

reminder = results["send-reminder"]
print("3. Send without approval:", team.release(tasks[1], reminder))
gate.approve(reminder["approval"])  # a person does this, never an agent
print("4. Text changed after approval:", team.release(tasks[1], {**reminder, "draft": "Pay today"}))
print("5. Exact approved text:", team.release(tasks[1], reminder))
print("6. Same approval again:", team.release(tasks[1], reminder))
print("7. Log intact:", team.records.intact())
