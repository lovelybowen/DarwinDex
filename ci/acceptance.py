"""Accept only the single task explicitly attested in a merged project PR."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys

REPO = "lovelybowen/DarwinDex"
URL = f"https://github.com/{REPO}"
START = "<!-- darwindex-accept"
END = "<!-- /darwindex-accept -->"
FIELDS = ("环境与输入", "预期与实得", "本地验证", "独立评审", "待验范围")


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def gh(*args, body=None):
    return subprocess.check_output(["gh", *args], text=True, input=body)


def api(path, *options):
    return json.loads(gh("api", f"repos/{REPO}/{path}", *options))


def pages(path):
    return [item for page in api(path, "--paginate", "--slurp") for item in page]


def evidence(pr):
    require(pr["base"]["ref"] == "master" and pr["base"]["repo"]["full_name"] == REPO
            and pr["head"]["repo"]["full_name"] == REPO, "Unexpected PR origin or target")
    body = pr["body"].replace("\r\n", "\n")
    # A native close would run before the acceptance comment, even for a second task.
    require(not re.search(r"\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\b\s*:?\s*"
                          r"(?:(?:[\w.-]+/[\w.-]+)?#|https?://github\.com/[\w.-]+/[\w.-]+/issues/)\d+",
                          pr["title"] + "\n" + body, re.I), "Remove GitHub closing keywords")
    require(body.count(START) == body.count(END) == 1, "Expected a single acceptance block")
    # An example in a code fence or a quote is never an opt-in.
    match = re.match(r"<!-- darwindex-accept #([1-9][0-9]*) ([a-f0-9]{40}) -->\n"
                     r"(.+?)\n<!-- /darwindex-accept -->$", body, re.M | re.S)
    require(match, "Invalid acceptance block")
    issue, sha, summary = match.groups()
    require(sha == pr["head"]["sha"], "Review does not match the PR head")
    require(re.findall(r"#([0-9]+)", pr["title"]) == [issue]
            and re.search(rf"(?:^|[\s(（])#{issue}(?!\w)", pr["title"]),
            "Expected one local task in the PR title")
    lines = summary.splitlines()
    require(len(lines) == len(FIELDS), "Incomplete acceptance summary")
    for name, line in zip(FIELDS, lines):
        prefix = f"- {name}："
        if name in ("本地验证", "独立评审"):
            prefix += "通过，"
        require(line.startswith(prefix) and line[len(prefix):].strip(), f"Missing evidence for {name}")
    return issue, summary


def preflight(pr, *, changes=None):
    require("base" not in (changes or {}),
            "Base branch changed. Close and reopen this PR or push a new commit to verify against master.")
    body = pr.get("body") or ""
    if START not in body and END not in body:
        print("No automatic acceptance requested")
        return
    issue, _ = evidence(pr)
    require(eligible(issue), "Acceptance task already closed")
    print(f"Acceptance evidence checked for #{issue}")


def verification(number, head, *, metadata=False, expected_repo=REPO):
    sha = head["sha"]
    workflow, title, check = (("pr-metadata", "Metadata", "pr-metadata") if metadata
                              else ("verification", "Verify", "verification"))
    runs = api(f"actions/workflows/{workflow}.yml/runs?event=pull_request&head_sha={sha}&per_page=1")
    require(runs["workflow_runs"], f"No {check} run for the reviewed head")
    run = runs["workflow_runs"][0]
    # GitHub can return an empty pull_requests array after deleting the source branch.
    require(run["display_title"] == f"{title} PR #{number}" and run["head_repository"]["full_name"] == expected_repo
            and run["head_sha"] == sha and run["head_branch"] == head["ref"]
            and run["conclusion"] == "success", "Latest PR checks did not pass for this head")
    jobs = api(f"actions/runs/{run['id']}/jobs")["jobs"]
    require([j["conclusion"] for j in jobs if j["name"] == check
             and j["head_sha"] == sha] == ["success"], "Required verification missing or unsuccessful")
    return f"{URL}/actions/runs/{run['id']}"


def eligible(issue):
    return eligible_item(api(f"issues/{issue}"))


def eligible_item(item):
    require("pull_request" not in item and item["sub_issues_summary"]["total"] == 0,
            "Cannot close a PR or parent issue")
    if item["state"] == "closed":
        return False
    require(item["state"] == "open" and item["state_reason"] != "reopened"
            and item["issue_dependencies_summary"]["blocked_by"] == 0
            and not {"needs-info", "needs-triage", "ready-for-human", "wontfix"}.intersection(
                label["name"] for label in item["labels"]), "Issue requires further review")
    # The tracker also allows textual dependencies when native links are unavailable.
    for line in (item.get("body") or "").splitlines():
        fallback = re.search(r"\bBlocked by\s*[:：](.*)", line.replace("*", ""), re.I)
        if fallback:
            refs = fallback[1].strip()
            require(re.fullmatch(r"#[0-9]+(?:[\s,，、]+#[0-9]+)*", refs),
                    "Ambiguous fallback dependency")
            for number in re.findall(r"#([0-9]+)", refs):
                require(api(f"issues/{number}")["state"] == "closed", "Open fallback dependency")
    return True


def comments(issue):
    return [c["body"].replace("\r\n", "\n").strip() for c in pages(f"issues/{issue}/comments")
            if c["user"]["login"] == "github-actions[bot]"]


def acceptance_marker(number):
    return f"<!-- darwindex-accepted pr={number} -->"


def acceptance_comment(pr, summary):
    number = pr["number"]
    marker = acceptance_marker(number)
    checks = verification(number, pr["head"])
    metadata = verification(number, pr["head"], metadata=True)
    return (f"## 交付验收通过\n\n[PR #{number}]({URL}/pull/{number}) 于 {pr['merged_at']} "
               f"合入 master，合并提交 `{pr['merge_commit_sha']}`。"
               f"已核对评审提交 `{pr['head']['sha']}` 的 [verification]({checks}) 和 [pr-metadata]({metadata}) 通过。"
               f"\n\n{summary}\n\n{marker}")


def remaining_blockers(issue):
    return {task["number"]: task["issue_dependencies_summary"]["blocked_by"]
            for task in pages(f"issues/{issue}/dependencies/blocking") if task["state"] == "open"}


def accept(pr):
    if not pr["merged"] or START not in (pr["body"] or ""):
        return
    issue, summary = evidence(pr)
    number = pr["number"]
    current = api(f"pulls/{number}")
    require(current["merged"] and current["merge_commit_sha"] == pr["merge_commit_sha"]
            and current["head"]["sha"] == pr["head"]["sha"] and evidence(current) == (issue, summary),
            "PR or acceptance evidence changed after merge")
    open_task = eligible(issue)
    marker = acceptance_marker(number)
    previous = [c for c in comments(issue) if marker in c]
    if not open_task and not previous:
        print(f"#{issue} closed separately")
        return
    comment = acceptance_comment(pr, summary)
    if not previous:
        gh("issue", "comment", issue, "--repo", REPO, "--body-file", "-", body=comment)
        previous = [c for c in comments(issue) if marker in c]
    require(previous == [comment], "Acceptance comment missing, duplicated or changed")
    if open_task and eligible(issue):
        gh("issue", "close", issue, "--repo", REPO, "--reason", "completed")
    result = api(f"issues/{issue}")
    require((result["state"], result["state_reason"]) == ("closed", "completed"),
            "Failed to confirm completion")
    print(f"Completed #{issue} for PR #{number}")
    for successor, count in remaining_blockers(issue).items():
        print(f"#{successor} remaining blockers: {count}")


if __name__ == "__main__":
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    if sys.argv[1:] == ["preflight"]:
        preflight(event["pull_request"], changes=event.get("changes"))
    else:
        require(len(sys.argv) == 1 and event["action"] == "closed"
                and event["repository"]["full_name"] == REPO, "Expected a closed PR in DarwinDex")
        accept(event["pull_request"])
