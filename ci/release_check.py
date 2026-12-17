"""Read-only promotion checks. Never load production credentials in this step."""
import os
import sys

from acceptance import REPO, URL, api, pages, require, verification
from nightly import WORKFLOW
from production import report


def check(sha, *, business):
    pulls = [pr for pr in pages(f"commits/{sha}/pulls")
             if pr["merged_at"] and pr["merge_commit_sha"] == sha and pr["base"]["ref"] == "master"
             and pr["base"]["repo"]["full_name"] == REPO]
    require(len(pulls) == 1, "Expected one merged master PR for the deployment commit")
    pr = pulls[0]
    for metadata in (False, True):
        link = verification(pr["number"], pr["head"], metadata=metadata,
                            expected_repo=pr["head"]["repo"]["full_name"])
        report(f"Verified PR #{pr['number']} for {sha}: {link}")
    if business:
        runs = api(WORKFLOW + "&status=completed&per_page=1")["workflow_runs"]
        require(runs, "Run nightly verification on master before a business release")
        run = runs[0]
        jobs = api(f"actions/runs/{run['id']}/jobs")["jobs"]
        require([job["conclusion"] for job in jobs if job["name"] == "regression"
                 and job["head_sha"] == run["head_sha"]] == ["success"],
                "Latest completed nightly core must pass. Verify master again after repair.")
        report(f"Nightly core passed for {run['head_sha']}: {URL}/actions/runs/{run['id']}")


if __name__ == "__main__":
    mode, = sys.argv[1:]
    require(mode in ("website", "business") and os.environ["GITHUB_REPOSITORY"] == REPO,
            "Unexpected repository or release mode")
    check(os.environ["GITHUB_SHA"], business=mode == "business")
