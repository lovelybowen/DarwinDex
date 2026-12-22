"""Read-only delivery timeline for one Issue. Repeat --pr for a multi-PR delivery."""
import argparse
from datetime import datetime, timezone
import json
from math import isfinite
from pathlib import Path
import re

import acceptance as ac
from local_event import EVENTS
from stack_target import valid_sha
from timing import FRONTENDS, parse_time, seconds, utc


def local_events(issue, records):
    events = []
    for item in records:
        if item.get("issue") != issue or item.get("event") not in EVENTS:
            continue
        if valid_sha(item.get("head")) and valid_sha(item.get("base")):
            event = dict(event=item["event"], head=item["head"], base=item["base"], at=utc(item.get("at")))
            for key in ("elapsed_ms", "result"):
                if type(item.get(key)) is int and (key == "result" or item[key] >= 0):
                    event[key] = item[key]
            events.append(event)
    return sorted(events, key=lambda e: (e["at"] is None, parse_time(e["at"])))


def pull(issue, number):
    pr = ac.api(f"pulls/{number}")
    ac.require(re.findall(r"#([0-9]+)", pr["title"]) == [str(issue)], "PR title does not match the issue")
    commits = ac.pages(f"pulls/{number}/commits?per_page=100")
    head = pr["head"]["sha"]
    dates = {row["sha"]: utc(row["commit"]["committer"].get("date")) for row in commits}
    complete = len(dates) == pr["commits"] and head in dates
    return dict(pr=number, head=head, created_at=utc(pr.get("created_at")), merged_at=utc(pr.get("merged_at")),
                merge=pr["merge_commit_sha"] if pr["merged"] else None,
                first_commit_at=dates[commits[0]["sha"]] if complete else None,
                final_commit_at=dates.get(head))


def acceptance(prs, comments):
    records = [c for c in comments if (c["user"] or {}).get("login") == "github-actions[bot]"
               and "<!-- darwindex-accepted pr=" in c["body"]]
    if len(records) != 1:
        return None
    record, = records
    body = record["body"].strip()
    checks = re.findall(
        rf"^\[PR #(\d+)\]\({re.escape(ac.URL)}/pull/\1\) 于 (\S+) 合入 master，合并提交 `([0-9a-f]{{40}})`。"
        rf"已核对(?:评审)?提交 `([0-9a-f]{{40}})` 的 \[verification\]\({re.escape(ac.URL)}/actions/runs/(\d+)\)"
        rf" 和 \[pr-metadata\]\({re.escape(ac.URL)}/actions/runs/(\d+)\) 通过。", body, re.M)
    if not checks or len(checks) != len(prs) or not body.endswith(ac.acceptance_marker(checks[-1][0])):
        return None
    by_number = {int(n): (utc(at), merge, head, int(run), int(meta)) for n, at, merge, head, run, meta in checks}
    for pr in prs:
        check = by_number.get(pr["pr"])
        if not check or not check[0] or check[:3] != (pr["merged_at"], pr["merge"], pr["head"]):
            return None
    for pr in prs:
        pr["verification_run"], pr["metadata_run"] = by_number[pr["pr"]][3:]
    return utc(record.get("created_at"))


def metric(value):
    if type(value) in (int, float) and isfinite(value) and value >= 0:
        return value


def checks(prs, rows):
    heads = {p["pr"]: p["head"] for p in prs}
    accepted = {p["verification_run"]: p["pr"] for p in prs if "verification_run" in p}
    attempts = []
    last = {}
    complete = True
    for row in sorted(rows, key=lambda r: (r["run"], r["attempt"])):
        run, attempt, head = row["run"], row["attempt"], row["head"]
        number = row.get("pr") or accepted.get(run)
        if number not in heads or not valid_sha(head) or type(number) is not int:
            continue
        if type(run) is not int or type(attempt) is not int or min(run, attempt) <= 0:
            raise ValueError("Invalid run or attempt")
        if run in accepted and (number != accepted[run] or heads[number] != head):
            continue
        if attempt == last.get(run):
            raise ValueError("Duplicate run attempt")
        if attempt != last.get(run, 0) + 1:
            complete = False
        last[run] = attempt
        scope = row.get("scope")
        result = row["result"]
        attempts.append(dict(pr=number, run=run, attempt=attempt, head=head, final_head=head == heads[number],
                             scope=scope if scope in FRONTENDS | {"docs", "application"} else "unknown",
                             result=result if result in {"success", "failure", "cancelled", "timed_out"} else "unknown",
                             started_at=utc(row.get("started_at")), ended_at=utc(row.get("ended_at")),
                             elapsed_s=metric(row.get("elapsed_s")), queue_s=metric(row.get("queue_s")),
                             runner_min=metric(row.get("runner_min")),
                             run_artifact_bytes=metric(row.get("run_artifact_bytes"))))
    successes = {r["run"] for r in attempts if r["result"] == "success"}
    finals = {r["pr"] for r in attempts if r["final_head"]}
    complete = complete and accepted.keys() <= successes and heads.keys() == finals
    costs = [r["runner_min"] for r in attempts]
    first = [r["result"] for r in attempts if r["attempt"] == 1]
    return dict(attempts=attempts,
                first_failures=first.count("failure") if len(first) == len(last) and first else None,
                reruns=sum(r["attempt"] > 1 for r in attempts) if attempts else None,
                cancelled=sum(r["result"] == "cancelled" for r in attempts) if attempts else None,
                observed_runner_min=round(sum(costs), 2) if complete and None not in costs else None)


def report(issue, numbers, records=(), attempts=()):
    task = ac.api(f"issues/{issue}")
    ac.require("pull_request" not in task, "Expected an issue")
    assigned = [utc(e.get("created_at")) for e in ac.pages(f"issues/{issue}/events?per_page=100")
                if e["event"] == "assigned"]
    prs = [pull(issue, number) for number in dict.fromkeys(numbers)]
    accepted = acceptance(prs, ac.pages(f"issues/{issue}/comments?per_page=100"))
    closed = utc(task.get("closed_at")) if task["state"] == "closed" else None
    now = datetime.now(timezone.utc).isoformat()
    events = local_events(issue, records)
    starts = [e["at"] for e in events if e["event"] == "local_start"]
    ready = starts[0] if starts and None not in starts else None
    first = [p["first_commit_at"] for p in prs]
    final = [p["final_commit_at"] for p in prs]
    assigned = min(assigned, key=parse_time) if assigned and None not in assigned else None
    final = max(final, key=parse_time) if None not in final else None
    return dict(issue=issue, assigned_at=assigned, ready_at=ready, accepted_at=accepted, closed_at=closed,
                first_commit_at=min(first, key=parse_time) if None not in first else None, final_commit_at=final,
                assigned_to_close_s=seconds(assigned, closed), ready_to_close_s=seconds(ready, closed),
                final_commit_to_close_s=seconds(final, closed),
                in_flight_s=seconds(assigned, now) if task["state"] == "open" else None,
                local_full_runs=sum(e["event"] == "full_start" for e in events) if starts else None,
                prs=prs, events=events or None, **checks(prs, attempts))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--issue", type=int, required=True)
    parser.add_argument("--pr", type=int, action="append", required=True)
    parser.add_argument("--events", type=Path, help="local event JSONL for this issue")
    parser.add_argument("--timing", type=Path, help="verification report from ci/timing.py")
    args = parser.parse_args()
    events = [json.loads(line) for line in args.events.read_text().splitlines() if line] if args.events else []
    attempts = json.loads(args.timing.read_text())["attempts"] if args.timing else []
    print(json.dumps(report(args.issue, args.pr, events, attempts), indent=2))
