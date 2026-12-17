"""Keep one bot-owned incident per nightly job, including recovery evidence."""
import json
import os

from acceptance import REPO, URL, api, gh, pages, require

WORKFLOW = "actions/workflows/nightly.yml/runs?branch=master"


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
    if api(WORKFLOW + "&per_page=1")["workflow_runs"][0]["id"] != run_id:
        print("Superseded nightly run")
        return
    issues = pages("issues?state=open&creator=github-actions%5Bbot%5D&per_page=100")
    results = json.loads(os.environ["RESULTS"])
    for job in ("regression", "browsers"):
        track(job, results[job]["result"], run_id, int(os.environ["GITHUB_RUN_ATTEMPT"]),
              os.environ["GITHUB_SHA"], issues)


if __name__ == "__main__":
    main()
