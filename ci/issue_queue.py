"""Read-only gates for the DarwinDex issue-queue skill. No claims or launches."""
import argparse
from datetime import datetime, timezone
import json
import os
import re
import subprocess
import sys

import acceptance as ac

BOARD = "<!-- darwindex-integration -->"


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
                       f"{ac.START} #{number} " in (pr.get("body") or "") for pr in pulls),
               "An open PR already references this task")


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


def integration(heads):
    """Inspect committed snapshots in coordinator order, without changing any refs."""
    def git(*args):
        return subprocess.check_output(["git", *args])

    def paths(base, tip):
        raw = git("diff", "--no-renames", "--name-only", "-z", base, tip, "--")
        return {os.fsdecode(path) for path in raw.split(b"\0") if path}

    ac.require(heads and len(set(heads)) == len(heads), "Expected distinct task commits")
    master = git("rev-parse", "--verify", "refs/remotes/origin/master^{commit}").decode().strip()
    queue, owners = [], {}
    for head in heads:
        ac.require(re.fullmatch(r"[0-9a-f]{40}", head), "Expected full task commit SHA")
        ac.require(git("cat-file", "-t", head).strip() == b"commit", "Expected commit")
        bases = git("merge-base", "--all", master, head).decode().splitlines()
        ac.require(len(bases) == 1, f"Ambiguous merge base for {head}")
        base = bases[0]
        changed = paths(base, head)
        ac.require(changed, f"No task changes for {head}")
        behind = base != master
        if behind:
            ac.require(changed & paths(master, head), f"Task paths already match master for {head}")
        for path in sorted(changed):
            owners.setdefault(path, []).append(head)
        overlap = changed & paths(base, master) if behind else set()
        queue.append({"head": head, "behind": behind, "master_overlap": sorted(overlap),
                      "step": "wait" if queue else ("sync" if behind else "review")})
    return {"master": master, "queue": queue,
            "shared_paths": {p: refs for p, refs in owners.items() if len(refs) > 1}}


def turn(number, comment, revision):
    """Check a coordinator's handoff from a worker clone. Never publish or merge."""
    branch = subprocess.check_output(["git", "symbolic-ref", "--short", "HEAD"], text=True).strip()
    ac.require(branch != "master" and not subprocess.check_output(["git", "status", "--porcelain"]),
               "Expected a clean task branch")
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    plan = integration([head])
    master = ac.api("git/ref/heads/master")["object"]["sha"]
    ac.require(plan["master"] == master, "Fetch the latest origin/master")
    boards = [c for c in ac.pages("issues/42/comments?per_page=100")
              if c["user"]["login"] == ac.REPO.split("/")[0] and
              (c.get("body") or "").startswith(BOARD)]
    ac.require(len(boards) == 1 and boards[0]["id"] == comment, "Missing, replaced or duplicate board")
    board = json.loads(boards[0]["body"][len(BOARD):])
    ac.require(isinstance(board, dict) and board.get("revision") == revision
               and type(board["revision"]) is int and revision > 0, "Stale handoff")
    order = board.get("order")
    ac.require(isinstance(order, list) and order and all(type(n) is int and n > 0 for n in order)
               and len(order) == len(set(order)) and order[0] == number, "Not this task's turn")
    expected = {"issue": number, "branch": branch, "head": head, "master": master}
    ac.require(board.get("current") == expected, "Paused or mismatched task, branch, head or master")
    return {**expected, "comment": comment, "revision": revision, "step": plan["queue"][0]["step"]}


def verify(number, pr_number, head):
    pr = ac.api(f"pulls/{pr_number}")
    ac.require(pr["merged"] and pr["head"]["sha"] == head, "Not merged at the reviewed head")
    issue, summary = ac.evidence(pr)
    ac.require(issue == str(number), "Wrong issue in PR evidence")
    item = ac.api(f"issues/{number}")
    ac.require((item["state"], item["state_reason"]) == ("closed", "completed"), "Acceptance pending")
    marker = ac.acceptance_marker(pr_number)
    comments = [body for body in ac.comments(number) if marker in body]
    ac.require(comments == [ac.acceptance_comment(pr, summary)], "Missing or inconsistent acceptance comment")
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
    inspect = commands.add_parser("integration", help="Inspect local task commits in proposed merge order")
    inspect.add_argument("heads", nargs="+", metavar="SHA")
    handoff = commands.add_parser("turn", help="Check this clone against the shared GitHub handoff")
    handoff.add_argument("number", metavar="issue", type=int)
    handoff.add_argument("comment", type=int)
    handoff.add_argument("revision", type=int)
    check = commands.add_parser("verify")
    check.add_argument("number", metavar="issue", type=int)
    check.add_argument("pr_number", metavar="pr", type=int)
    check.add_argument("head")
    args = vars(parser.parse_args())
    action = {"ready": ready, "next": advance, "integration": integration,
              "turn": turn, "verify": verify}[args.pop("command")]
    try:
        print(json.dumps(action(**args), ensure_ascii=False))
    except (RuntimeError, subprocess.CalledProcessError, KeyError, ValueError) as exc:
        sys.exit(f"Paused: {exc}")


if __name__ == "__main__":
    main()
