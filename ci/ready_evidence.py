"""Confirm the previous code verification for an unchanged ready_for_review preview."""
import json
import os
from pathlib import Path

from acceptance import REPO, api, require, same_repo
from stack_target import positive, project_target, valid_sha


def succeeded(item):
    return item["status"] == "completed" and item["conclusion"] == "success"


def prior_run(event, env, read):
    number = event["number"]
    base, head, merge = env["BASE_SHA"], env["HEAD_SHA"], env["GITHUB_SHA"]
    require(env["GITHUB_EVENT_NAME"] == "pull_request" and event["action"] == "ready_for_review"
            and event["repository"]["full_name"] == REPO and positive(number)
            and all(valid_sha(sha) for sha in (base, head, merge)), "Unexpected ready event")
    branch = event["pull_request"]["head"]["ref"]
    require(env.get("DARWINDEX_DRAFT_TRIAL_PR") == f"{number}@{base}",
            "No trial approved for this PR and base")
    for pr in (event["pull_request"], read(f"pulls/{number}")):
        require(pr["number"] == number and pr["state"] == "open" and pr["draft"] is False
                and same_repo(pr) and pr.get("stack") is None and project_target(pr)
                and "<!-- darwindex-ready-proof -->" in (pr.get("body") or "")
                and pr["base"]["sha"] == base and pr["head"]["sha"] == head
                and branch and pr["head"]["ref"] == branch and pr["merge_commit_sha"] == merge,
                "Ready PR or merge preview changed")
    require(read("git/ref/heads/master")["object"]["sha"] == base, "Master advanced")

    path = f"actions/workflows/verification.yml/runs?event=pull_request&head_sha={head}&per_page=2"
    runs = read(path)["workflow_runs"]
    require(len(runs) == 2, "Missing previous verification")
    current, previous = runs
    for run in runs:
        require(run["event"] == "pull_request" and run["path"] == ".github/workflows/verification.yml"
                and run["display_title"] == f"Verify PR #{number}" and run["head_repository"]["full_name"] == REPO
                and run["head_sha"] == head and run["head_branch"] == branch
                and [pull["number"] for pull in run["pull_requests"]] == [number],
                "Verification belongs to another PR or branch")
    run_id, attempt = previous["id"], previous["run_attempt"]
    require(current["id"] == int(env["GITHUB_RUN_ID"]) and positive(run_id) and run_id < current["id"]
            and positive(attempt) and succeeded(previous), "No successful preceding verification")

    result = read(f"actions/runs/{run_id}/attempts/{attempt}/jobs?per_page=100")
    jobs = [job for job in result["jobs"] if job["name"] == "verification"]
    require(len(result["jobs"]) == result["total_count"] and len(jobs) == 1, "Missing or ambiguous verification")
    job = jobs[0]
    require(job["run_id"] == run_id and job["run_attempt"] == attempt and job["head_sha"] == head
            and job["head_branch"] == branch and succeeded(job), "Verification did not pass for this head")
    proof = f"Verified {base} {head} {merge}"
    steps = [step for step in job["steps"] if step["name"] == proof]
    require(len(steps) == 1 and steps[0].get("status", "completed") == "completed" and steps[0]["conclusion"] == "success",
            "Missing successful code verification for this preview")
    return run_id


if __name__ == "__main__":
    payload = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    print(prior_run(payload, os.environ, api))
