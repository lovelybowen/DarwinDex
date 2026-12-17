"""Read-only gates for the DarwinDex issue-queue skill. No claims or launches."""
import argparse
from datetime import datetime, timezone
import json
import re
import subprocess
import sys

import acceptance as ac


def candidate(number):
    item = ac.api(f"issues/{number}")
    parent = item.get("parent_issue_url")
    ac.require(parent == f"https://api.github.com/repos/{ac.REPO}/issues/42"
               or (not parent and re.search(r"(?im)^Part of #42\s*$", item.get("body") or "")),
               "Outside the 1.0 engineering specification")
    ac.require(not item["assignees"], "Already assigned, reconcile the existing thread")
    ac.require("ready-for-agent" in {label["name"] for label in item["labels"]}, "Not ready for agent")
    ac.require(ac.eligible(number), "Not an open, unblocked child task")
    pulls = ac.pages("pulls?state=open&per_page=100")
    ac.require(not any(re.search(rf"#{number}\b", pr["title"]) or
                       f"{ac.START} #{number} " in (pr.get("body") or "") for pr in pulls),
               "An open PR already references this task")
    return {"next": number, "title": item["title"]}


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


def verify(number, pr_number, head):
    pr = ac.api(f"pulls/{pr_number}")
    ac.require(pr["merged"] and pr["head"]["sha"] == head, "Not merged at the reviewed head")
    issue, summary = ac.evidence(pr)
    ac.require(issue == str(number), "Wrong issue in PR evidence")
    checks = [ac.verification(pr_number, pr["head"], metadata=flag) for flag in (False, True)]
    item = ac.api(f"issues/{number}")
    ac.require((item["state"], item["state_reason"]) == ("closed", "completed"), "Acceptance pending")
    marker = f"<!-- darwindex-accepted pr={pr_number} -->"
    comments = [body for body in ac.comments(number) if marker in body]
    merge = pr["merge_commit_sha"]
    ac.require(len(comments) == 1 and all(value in comments[0] for value in
               [summary, head, merge, f"({ac.URL}/pull/{pr_number})", *checks]),
               "Missing or inconsistent acceptance comment")
    successors = ac.pages(f"issues/{number}/dependencies/blocking")
    return {"completed": number, "merge": merge, "remaining_blockers": {
        task["number"]: task["issue_dependencies_summary"]["blocked_by"]
        for task in successors if task["state"] == "open"}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True, dest="command")
    plan = commands.add_parser("next")
    plan.add_argument("remaining", nargs="*", type=int)
    plan.add_argument("--active", type=int)
    plan.add_argument("--deadline", type=datetime.fromisoformat)
    plan.add_argument("--stop-after", type=int)
    plan.add_argument("--completed", nargs="+", type=int, default=[])
    check = commands.add_parser("verify")
    check.add_argument("number", metavar="issue", type=int)
    check.add_argument("pr_number", metavar="pr", type=int)
    check.add_argument("head")
    args = vars(parser.parse_args())
    action = advance if args.pop("command") == "next" else verify
    try:
        print(json.dumps(action(**args), ensure_ascii=False))
    except (RuntimeError, subprocess.CalledProcessError, KeyError, ValueError) as exc:
        sys.exit(f"Paused: {exc}")


if __name__ == "__main__":
    main()
