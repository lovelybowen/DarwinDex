"""Read-only promotion checks. Never load production credentials in this step."""
import os
import sys

from acceptance import REPO, api, pages, require, verification
from nightly import latest_core
from production import report
from stack_target import project_target, stack_layers, valid_sha


def merged_layers(pr):
    layers = stack_layers(pr, api)
    if not layers:
        return [pr]
    target = pr["merge_commit_sha"]
    comparison = api(f"compare/{target}...master?per_page=1")
    require(comparison["status"] in {"identical", "ahead"} and comparison["merge_base_commit"]["sha"] == target,
            "Deployment commit is not on master")
    seen = set()
    previous = None
    pulls = []
    for position, layer in enumerate(layers, 1):
        number = layer["number"]
        item = pr if number == pr["number"] else api(f"pulls/{number}")
        head = item["head"]
        merge = item["merge_commit_sha"]
        require(item["number"] == number and item["merged_at"] and layer["merged_at"] and valid_sha(merge)
                and project_target(item) and item.get("stack") and item["stack"]["position"] == position
                and all(item["stack"][k] == pr["stack"][k] for k in ("number", "size"))
                and head["repo"]["full_name"] == REPO
                and all(head[k] == layer["head"][k] for k in ("ref", "sha")), "Missing or stale merged stack layer")
        require(merge not in seen, "Repeated squash commit")
        seen.add(merge)
        if previous:
            require(all(item["base"][k] == previous["head"][k] for k in ("ref", "sha")),
                    "Wrong stack parent")
        squash = api(f"git/commits/{merge}")
        reviewed = api(f"git/commits/{head['sha']}")
        require(squash["sha"] == merge and reviewed["sha"] == head["sha"] and len(squash["parents"]) == 1
                and (not previous or squash["parents"][0]["sha"] == previous["merge_commit_sha"])
                and squash["tree"]["sha"] == reviewed["tree"]["sha"],
                "Expected one consecutive squash per reviewed layer")
        previous = item
        pulls.append(item)
    return pulls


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
