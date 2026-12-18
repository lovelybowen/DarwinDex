"""Read-only PR verification history. Raw job logs never leave this process."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from math import ceil
import re
from statistics import median
import subprocess

from acceptance import REPO, api
from verify import FRONTENDS


def parse_time(value):
    try:
        date = datetime.fromisoformat(value)
        if date.tzinfo:
            return date.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None


def utc(value):
    if date := parse_time(value):
        return date.isoformat().replace("+00:00", "Z")


def seconds(start, end):
    start, end = parse_time(start), parse_time(end)
    if start and end and start <= end:
        return int((end - start).total_seconds())


def profile(log, head):
    marker = rf"^\S+ Head {re.escape(head)}, base [a-f0-9]{{40}}, merge [a-f0-9]{{40}}, additional checks (\[.*\])$"
    matches = re.findall(marker, log, re.M)
    if len(matches) == 1:
        if matches[0] == "[]":
            return "docs"
        for name in FRONTENDS | {"application"}:
            if matches[0] == json.dumps([name]):
                return name
    return "unknown"


def measure(run, jobs, scope):
    start = utc(run.get("created_at" if run["run_attempt"] == 1 else "run_started_at"))
    end = utc(run.get("updated_at"))
    requested = [j for j in jobs if j["conclusion"] != "skipped"]
    active = [j for j in requested if seconds(j.get("started_at"), j.get("completed_at")) is not None]
    timings = []
    for job in active:
        setup = [seconds(s.get("started_at"), s.get("completed_at")) for s in job["steps"]
                 if s["name"].startswith(("Set up job", "Run actions/checkout@", "Run actions/setup-node@",
                                          "Run npm ci", "Install dependencies"))]
        timings.append(dict(name=job["name"], setup_s=sum(setup) if None not in setup else None,
                            elapsed_s=seconds(job["started_at"], job["completed_at"])))
    # The final gate waits for baseline and dependencies plus every selected application job.
    upstream = [j for j in active if j["name"] != "verification"]
    last = max(upstream, key=lambda j: j["completed_at"], default=None)
    path = []
    if last:
        if last["name"] not in ("baseline", "dependencies") and any(j["name"] == "baseline" for j in active):
            path.append("baseline")
        path.append(last["name"])
    if len(active) > len(upstream):
        path.append("verification")
    title = re.fullmatch(r"Verify PR #([1-9][0-9]*)", run.get("display_title") or "")
    cost = round(sum(t["elapsed_s"] for t in timings) / 60, 2) if len(active) == len(requested) else None
    return dict(run=run["id"], head=run["head_sha"], attempt=run["run_attempt"], scope=scope,
                pr=int(title[1]) if title else None, started_at=start, ended_at=end,
                result=run["conclusion"], elapsed_s=seconds(start, end),
                queue_s=seconds(start, min(j["started_at"] for j in active)) if active else None,
                critical_path=path, runner_min=cost, jobs=timings)


def read_attempt(run):
    path = f"actions/runs/{run['id']}/attempts/{run['run_attempt']}"
    data = api(path + "/jobs?per_page=100")
    jobs = data["jobs"]
    if len(jobs) != data["total_count"]:
        raise ValueError("Incomplete job list")
    scope = "unknown"
    for job in jobs:
        if job["name"] == "baseline" and job["conclusion"] == "success":
            # Never echo terminal escape sequences or untrusted log lines.
            proc = subprocess.run(["gh", "api", f"repos/{REPO}/actions/jobs/{job['id']}/logs",
                                   "--allow-escape-sequences"], stdout=subprocess.PIPE)
            if proc.returncode == 0:
                scope = profile(proc.stdout.decode(errors="replace"), run["head_sha"])
    return measure(run, jobs, scope)


def artifact_bytes(run):
    try:
        data = api(f"actions/runs/{run}/artifacts?per_page=100")
        if data["total_count"] and len(data["artifacts"]) == data["total_count"]:
            return sum(item["size_in_bytes"] for item in data["artifacts"])
    except (subprocess.CalledProcessError, KeyError, TypeError, ValueError):
        return None


def history(run, artifacts=False):
    rows = []
    for number in range(1, run["run_attempt"] + 1):
        attempt = run if number == run["run_attempt"] else api(f"actions/runs/{run['id']}/attempts/{number}")
        rows.append(read_attempt(attempt))
    if artifacts:
        rows[-1]["run_artifact_bytes"] = artifact_bytes(run["id"])
    return rows


def stats(rows):
    outcomes = Counter(r["result"] for r in rows)
    finished = outcomes["success"] + outcomes["failure"]
    times = sorted(r["elapsed_s"] for r in rows if r["attempt"] == 1 and r["result"] == "success"
                   and r["elapsed_s"] is not None)
    return dict(outcomes=outcomes, reruns=sum(r["attempt"] > 1 for r in rows),
                failure_rate=round(outcomes["failure"] / finished, 4) if finished else None,
                samples=len(times), median_s=median(times) if times else None,
                p90_s=times[ceil(len(times) * 0.9) - 1] if times else None)


def report(runs, artifacts=False):
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = [row for attempts in pool.map(lambda run: history(run, artifacts), runs) for row in attempts]
    groups = {key: stats([r for r in rows if r["scope"] == key]) for key in sorted({r["scope"] for r in rows})}
    return dict(total=stats(rows), scopes=groups, attempts=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=15)
    parser.add_argument("--run", type=int, action="append", help="explicit verification run ID, repeatable")
    parser.add_argument("--artifacts", action="store_true", help="include visible artifact bytes once per run")
    args = parser.parse_args()
    if not 1 <= args.limit <= 100:
        parser.error("--limit must be between 1 and 100")
    if args.run:
        runs = [api(f"actions/runs/{number}") for number in dict.fromkeys(args.run)]
    else:
        runs = api("actions/workflows/verification.yml/runs?event=pull_request&status=completed"
                   f"&per_page={args.limit}")["workflow_runs"]
    if not runs or any(r["event"] != "pull_request" or r["status"] != "completed"
                       or r["path"] != ".github/workflows/verification.yml" for r in runs):
        parser.error("Expected completed PR verification runs")
    print(json.dumps(report(runs, args.artifacts), indent=2))
