"""Read-only issue queries and delivery checks. No claims or launches."""
import argparse
from datetime import datetime, timezone
import json
import re
import subprocess
import sys

import acceptance as ac
from delivery import PART, manifest


def parent_number(item):
    url = item.get("parent_issue_url")
    if url:
        match = re.fullmatch(rf"https://api\.github\.com/repos/{ac.REPO}/issues/(\d+)", url)
    else:
        match = re.search(r"(?im)^Part of #(\d+)(?:[ \t]+·.*)?\s*$", item.get("body") or "")
    return int(match[1]) if match else None


def ancestors(item, lookup):
    parents = set()
    while (number := parent_number(item)) is not None:
        ac.require(number not in parents, "Circular parent relationship")
        parents.add(number)
        if number == 42:
            break
        item = lookup(number)
    return parents


def check_task(number, item, pulls):
    ac.require(not item["assignees"], "Already assigned, reconcile the existing thread")
    ac.require("ready-for-agent" in {label["name"] for label in item["labels"]}, "Not ready for agent")
    ac.require(ac.eligible_item(item), "Not an open, unblocked child task")
    ac.require(not any(re.search(rf"#{number}\b", pr["title"]) or
                       any(f"{tag} #{number} " in (pr.get("body") or "") for tag in (ac.START, PART)) for pr in pulls),
               "An open PR already references this task")
    if item.get("comments"):
        ac.require(not ac.registered(number), "Reconcile the existing delivery before starting again")


def open_tasks():
    items = {item["number"]: item for item in ac.pages("issues?state=open&per_page=100")
             if "pull_request" not in item}
    # GitHub's sub_issues_summary cannot see children linked only by "Part of".
    parents = {parent_number(item) for item in items.values()}
    return items, parents


def candidate(number):
    item = ac.api(f"issues/{number}")
    parents = ancestors(item, lambda n: ac.api(f"issues/{n}"))
    ac.require(42 in parents, "Outside the 1.0 engineering specification")
    _, parent_tasks = open_tasks()
    ac.require(number not in parent_tasks, "Cannot assign a parent task")
    check_task(number, item, ac.pages("pulls?state=open&per_page=100"))
    return {"next": number, "title": item["title"]}


def ready(parent=42, priority=()):
    """List the whole frontier. One unavailable task must not hide its siblings."""
    items, parent_tasks = open_tasks()
    pulls = ac.pages("pulls?state=open&per_page=100")

    def lookup(number):
        if number not in items:
            items[number] = ac.api(f"issues/{number}")
        return items[number]

    ac.require(parent == 42 or 42 in ancestors(lookup(parent), lookup), "Outside the 1.0 specification")
    rank = {number: index for index, number in enumerate(priority)}
    available, excluded = [], {}
    for number, item in list(items.items()):
        if number in parent_tasks or item["sub_issues_summary"]["total"]:
            continue
        try:
            if parent not in ancestors(item, lookup):
                continue
            blocked = item["issue_dependencies_summary"]["blocked_by"]
            ac.require(not blocked, f"{blocked} open native dependencies")
            check_task(number, item, pulls)
        except RuntimeError as exc:
            excluded[number] = str(exc)
            continue
        except subprocess.CalledProcessError as exc:
            # A stale textual reference must not mask unrelated ready tasks.
            # Other errors (including rate limits) invalidate the whole query.
            if not re.search(r'"status"\s*:\s*"?404\b', exc.output or ""):
                raise
            excluded[number] = "Unresolved parent or dependency"
            continue
        available.append({"number": number, "title": item["title"], "parent": parent_number(item),
                          "blocking": item["issue_dependencies_summary"]["blocking"]})
    # Direct successors may still have other prerequisites. This is a tie-breaker only.
    available.sort(key=lambda task: (rank.get(task["number"], len(rank)), -task["blocking"], task["number"]))
    return {"ready": available, "excluded": excluded}


def advance(remaining, active=None, deadline=None, stop_after=None, completed=()):
    if active is not None:
        return {"pause": "resume existing thread", "issue": active}
    if stop_after is not None and stop_after in completed:
        return {"pause": "stop-after reached"}
    if not remaining:
        return {"pause": "queue complete"}
    ac.require(len(set(remaining)) == len(remaining) and not set(remaining).intersection(completed),
               "Duplicate task in checkpoint")
    ac.require(stop_after is None or stop_after in remaining, "Unknown stop-after task")
    if deadline is not None:
        ac.require(deadline.utcoffset() is not None, "Deadline needs an explicit UTC offset")
        if datetime.now(timezone.utc) >= deadline:
            return {"pause": "deadline reached"}
    result = candidate(remaining[0])
    if deadline is not None and datetime.now(timezone.utc) >= deadline:
        return {"pause": "deadline reached"}
    return result


def resume(number):
    """Inspect the whole checkpoint, including PRs not yet ready for acceptance."""
    ac.require(ac.eligible(number), "Delivery closed, use verify")
    entries = ac.registered(number)
    ac.require(entries, "No registered delivery, reconcile the original thread")
    final = entries[-1][0]
    pulls = []
    for pr_number, reviewed in entries:
        pr = ac.api(f"pulls/{pr_number}")
        ac.require(pr["number"] == pr_number, "Unexpected PR in checkpoint")
        pending = []
        if not pr["merged"]:
            pending.append("closed without merge" if pr["state"] == "closed" else "awaiting merge")
        if pr["head"]["sha"] != reviewed:
            pending.append("reviewed head changed")
        try:
            if pr_number == final:
                issue, summary = ac.evidence(pr)
                ac.require(manifest(summary.splitlines()[-1]) == entries, "Delivery list changed")
            else:
                issue = ac.part_issue(pr)
            ac.require(issue == str(number), "Task changed")
        except RuntimeError as error:
            pending.append(str(error))
        pulls.append(dict(number=pr_number, branch=pr["head"]["ref"], head=pr["head"]["sha"],
                          reviewed=reviewed, merged=pr["merged"], pending=pending))
    return {"pause": "resume existing thread", "issue": number, "final": final,
            "pulls": pulls, "unlisted": ac.unlisted_parts(number, entries)}


def verify(number, pr_number, head):
    pr = ac.api(f"pulls/{pr_number}")
    ac.require(pr["number"] == pr_number and pr["merged"] and pr["head"]["sha"] == head,
               "Not merged at the reviewed head")
    # Only read-only replay can use the pre-ADR 0020 format.
    legacy = "\n- 独立评审：" in (pr["body"] or "").partition(ac.END)[0]
    issue, summary = ac.evidence(pr, legacy=legacy)
    ac.require(issue == str(number), "Wrong issue in PR evidence")
    item = ac.api(f"issues/{number}")
    ac.require((item["state"], item["state_reason"]) == ("closed", "completed"), "Acceptance pending")
    comments = ac.acceptance_records(number)
    expected = ac.acceptance_comment(pr, summary, legacy=legacy)
    ac.require(comments == [expected], "Missing or inconsistent acceptance comment")
    return {"completed": number, "merge": pr["merge_commit_sha"],
            "remaining_blockers": ac.remaining_blockers(number)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True, dest="command")
    query = commands.add_parser("ready", help="List eligible tasks without starting work")
    query.add_argument("--parent", type=int, default=42)
    query.add_argument("--priority", nargs="+", type=int, default=[])
    plan = commands.add_parser("next")
    plan.add_argument("remaining", nargs="*", type=int)
    plan.add_argument("--active", type=int)
    plan.add_argument("--deadline", type=datetime.fromisoformat)
    plan.add_argument("--stop-after", type=int)
    plan.add_argument("--completed", nargs="+", type=int, default=[])
    commands.add_parser("resume").add_argument("number", type=int)
    check = commands.add_parser("verify")
    check.add_argument("number", metavar="issue", type=int)
    check.add_argument("pr_number", metavar="pr", type=int)
    check.add_argument("head")
    args = vars(parser.parse_args())
    action = {"ready": ready, "next": advance, "resume": resume, "verify": verify}[args.pop("command")]
    try:
        print(json.dumps(action(**args), ensure_ascii=False))
    except (RuntimeError, subprocess.CalledProcessError, KeyError, ValueError) as exc:
        sys.exit(f"Paused: {exc}")


if __name__ == "__main__":
    main()
