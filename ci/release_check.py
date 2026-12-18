"""Read-only promotion checks. Never load production credentials in this step."""
import os
import sys

from acceptance import REPO, api, pages, require, verification
from nightly import latest_core
from production import report
import delivery
from stack_target import project_target


def merged_layers(pr):
    return delivery.merged_layers(pr, api, REPO)


def check(sha, *, business):
    pulls = [pr for pr in pages(f"commits/{sha}/pulls")
             if pr["merged_at"] and pr["merge_commit_sha"] == sha and project_target(pr)
             and pr["base"]["repo"]["full_name"] == REPO]
    require(len(pulls) == 1, "Expected one merged master PR for the deployment commit")
    for pr in merged_layers(pulls[0]):
        for metadata in (False, True):
            link = verification(pr["number"], pr["head"], metadata=metadata,
                                expected_repo=pr["head"]["repo"]["full_name"])
            report(f"Verified PR #{pr['number']} for {pr['merge_commit_sha']}: {link}")
    if business:
        report(latest_core(api))


if __name__ == "__main__":
    mode, = sys.argv[1:]
    require(mode in ("website", "business") and os.environ["GITHUB_REPOSITORY"] == REPO,
            "Unexpected repository or release mode")
    check(os.environ["GITHUB_SHA"], business=mode == "business")
