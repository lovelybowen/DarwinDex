"""Keep one bot-owned incident per nightly job, including recovery evidence."""
import json
import os

from acceptance import REPO, URL, api, gh, pages, require

WORKFLOW = "actions/workflows/nightly.yml/runs?branch=master"


def latest_completed(read):
    runs = read(WORKFLOW + "&status=completed&per_page=1")["workflow_runs"]
    return runs[0] if runs else None


def latest_core(read):
    run = latest_completed(read)
    require(run, "Run nightly verification on master before a business release")
    jobs = read(f"actions/runs/{run['id']}/jobs")["jobs"]
    require([job["conclusion"] for job in jobs if job["name"] == "regression"
             and job["head_sha"] == run["head_sha"]] == ["success"],
            "Latest completed nightly core must pass. Verify master again after repair.")
    return f"Nightly core passed for {run['head_sha']}: {URL}/actions/runs/{run['id']}"


def track(job, result, run_id, attempt, sha, issues):
    marker = f"<!-- darwindex-nightly:{job} -->"
    matches = [item for item in issues if item["user"]["login"] == "github-actions[bot]"
               and not item.get("pull_request") and (item.get("body") or "").startswith(marker)]
    require(len(matches) <= 1, "Duplicate nightly incidents")
    recovered = result == "success"
    if recovered and not matches:
        return
    link = f"{URL}/actions/runs/{run_id}/attempts/{attempt}"
    note = f"夜间检查 `{job}` · [运行记录]({link}) · master `{sha}` · {result}"
    if not matches:
        gh("issue", "create", "--repo", REPO, "--title", f"夜间检查失败 · {job}",
           "--body-file", "-", body=f"{marker}\n{note}\n\n核对失败阶段及脱敏证据。后续同项检查成功时自动记录恢复。")
        return
    number = str(matches[0]["number"])
    gh("issue", "comment", number, "--repo", REPO, "--body-file", "-", body=note)
    if recovered:
        gh("issue", "close", number, "--repo", REPO, "--reason", "completed")


def main():
    require(os.environ["GITHUB_REPOSITORY"] == REPO and os.environ["GITHUB_REF"] == "refs/heads/master"
            and os.environ["GITHUB_EVENT_NAME"] in {"schedule", "workflow_dispatch"}, "Unexpected event")
    run_id = int(os.environ["GITHUB_RUN_ID"])
    # Concurrent runs are serialized. A newer queued run may be cancelled
    # before we finish, so only a retry can supersede a recorded outcome.
    attempt = int(os.environ["GITHUB_RUN_ATTEMPT"])
    previous = latest_completed(api) if attempt > 1 else None
    if previous and previous["run_number"] > int(os.environ["GITHUB_RUN_NUMBER"]):
        print("Superseded nightly run")
        return
    issues = pages("issues?state=open&creator=github-actions%5Bbot%5D&per_page=100")
    results = json.loads(os.environ["RESULTS"])
    for job in ("regression", "browsers"):
        track(job, results[job]["result"], run_id, attempt,
              os.environ["GITHUB_SHA"], issues)


if __name__ == "__main__":
    main()
