"""Accept only the single task explicitly attested in a merged project PR."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys

import delivery
from delivery import require
from stack_target import project_target

REPO = "lovelybowen/DarwinDex"
URL = f"https://github.com/{REPO}"
START = "<!-- darwindex-accept"
END = "<!-- /darwindex-accept -->"
FIELDS = ("环境与输入", "预期与实得", "本地验证", "开发者自查", "待验范围")


def gh(*args, body=None):
    return subprocess.check_output(["gh", *args], text=True, input=body)


def api(path, *options):
    return json.loads(gh("api", f"repos/{REPO}/{path}", *options))


def pages(path):
    return [item for page in api(path, "--paginate", "--slurp") for item in page]


def same_repo(pr):
    return all((pr[side]["repo"] or {}).get("full_name") == REPO for side in ("base", "head"))


def project_body(pr):
    require(same_repo(pr) and project_target(pr), "Unexpected PR origin or target")
    body = (pr["body"] or "").replace("\r\n", "\n")
    # A native close would run before the acceptance comment, even for a second task.
    require(not re.search(r"\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\b\s*:?\s*"
                          r"(?:(?:[\w.-]+/[\w.-]+)?#|https?://github\.com/[\w.-]+/[\w.-]+/issues/)\d+",
                          pr["title"] + "\n" + body, re.I), "Remove GitHub closing keywords")
    return body


def check_head(pr, issue, sha):
    branch = pr["head"]["ref"]
    if branch.startswith("parallel/"):
        require(branch.startswith(f"parallel/{issue}-"), "Parallel branch must match the declared issue")
    require(sha == pr["head"]["sha"], "Evidence does not match the PR head")
    require(re.findall(r"#([0-9]+)", pr["title"]) == [issue]
            and re.search(rf"(?:^|[\s(（])#{issue}(?!\w)", pr["title"]),
            "Expected one local task in the PR title")


def part_marker(body):
    return re.match(r"<!-- darwindex-part #([1-9][0-9]*) ([a-f0-9]{40}) -->$", body, re.M)


def part_issue(pr):
    body = project_body(pr)
    match = part_marker(body)
    require(match and body.count(delivery.PART) == 1 and START not in body and END not in body,
            "Expected one intermediate PR for this task")
    check_head(pr, *match.groups())
    return match[1]


def evidence(pr, *, legacy=False):
    body = project_body(pr)
    require(delivery.PART not in body, "Intermediate PR cannot close a task")
    require(body.count(START) == body.count(END) == 1, "Expected a single acceptance block")
    # An example in a code fence or a quote is never an opt-in.
    match = re.match(r"<!-- darwindex-accept #([1-9][0-9]*) ([a-f0-9]{40}) -->\n"
                     r"(.+?)\n<!-- /darwindex-accept -->$", body, re.M | re.S)
    require(match, "Invalid acceptance block")
    issue, sha, summary = match.groups()
    check_head(pr, issue, sha)
    lines = summary.splitlines()
    require(body.count(delivery.LIST) == int(len(lines) == len(FIELDS) + 1),
            "Delivery list must occur once inside the acceptance block")
    if len(lines) == len(FIELDS) + 1:
        entries = delivery.manifest(lines.pop())
        require(entries[-1] == (pr["number"], sha), "Final PR must end the delivery list")
        if pr.get("stack"):
            require(pr["stack"]["position"] == pr["stack"]["size"], "Only the stack top may accept a task")
    else:
        require(not pr.get("stack"), "A stack requires a complete delivery list")
    require(len(lines) == len(FIELDS), "Incomplete acceptance summary")
    for name, line in zip(FIELDS, lines):
        label = "独立评审" if legacy and name == "开发者自查" else name
        prefix = f"- {label}："
        if name in ("本地验证", "开发者自查"):
            prefix += "通过，"
        require(line.startswith(prefix) and line[len(prefix):].strip(), f"Missing evidence for {name}")
    return issue, summary


def registered(issue):
    return delivery.registered(issue, pages(f"issues/{issue}/comments"), REPO.split("/")[0])


def task_pulls(issue):
    # PRs are created after the task. Keep ties at GitHub's one-second precision.
    since = api(f"issues/{issue}")["created_at"]
    page = 1
    while True:
        pulls = api(f"pulls?state=all&sort=created&direction=desc&per_page=100&page={page}")
        for pr in pulls:
            if pr["created_at"] < since:
                return
            if pr["state"] == "open" or pr["merged_at"]:
                yield pr
        if len(pulls) < 100:
            return
        page += 1


def unlisted_parts(issue, entries):
    # Both lists might omit the same intermediate PR, even after it merged.
    pending = []
    for pr in task_pulls(issue):
        match = part_marker((pr.get("body") or "").replace("\r\n", "\n"))
        if not match or match[1] != str(issue):
            continue
        if not same_repo(pr):
            continue
        if (pr["number"], match[2]) not in entries[:-1] or pr["head"]["sha"] != match[2]:
            pending.append(pr["number"])
    return pending


def confirmed_list(issue, summary):
    lines = summary.splitlines()
    entries = delivery.manifest(lines[-1]) if len(lines) > len(FIELDS) else []
    require(registered(issue) == entries, "Delivery list differs from the task record")
    require(not unlisted_parts(issue, entries), "Open or merged intermediate PR missing or stale in delivery list")
    return entries


def delivery_pulls(pr, issue, summary, *, merged):
    entries = confirmed_list(issue, summary)
    if not entries:
        return [pr]
    pulls = []
    for number, sha in entries[:-1]:
        part = api(f"pulls/{number}")
        require(part["number"] == number and part["head"]["sha"] == sha and part_issue(part) == issue,
                "Missing, changed or unrelated intermediate PR")
        pulls.append(part)
    pulls.append(pr)
    delivery.check_chain(pulls, merged=merged)
    delivery.check_stacks(pulls, api, REPO, merged=merged)
    if merged:
        for item in pulls:
            if item.get("stack"):
                continue  # Already proved consecutive squashes through the deployable tip.
            commit = item["merge_commit_sha"]
            comparison = api(f"compare/{commit}...master?per_page=1")
            require(comparison["status"] in {"ahead", "identical"}
                    and comparison["merge_base_commit"]["sha"] == commit, "Merge not on master")
    return pulls


def preflight(pr, *, changes=None):
    require("base" not in (changes or {}),
            "Base branch changed. Close and reopen this PR or push a new commit to verify against master.")
    body = pr.get("body") or ""
    if pr["head"]["ref"].startswith("parallel/"):
        body = project_body(pr)
        require(not pr.get("stack") and delivery.PART not in body and delivery.LIST not in body,
                "Parallel branch requires a single PR")
        if START not in body and END not in body:
            checked = re.match(r"<!-- darwindex-checked #([1-9][0-9]*) ([a-f0-9]{40}) -->$", body, re.M)
            require(checked and body.count("<!-- darwindex-checked") == 1,
                    "Missing self-check for this head")
            check_head(pr, *checked.groups())
        else:
            require("<!-- darwindex-checked" not in body, "Keep only the acceptance record")
    if delivery.PART in body:
        issue = part_issue(pr)
        entries = registered(issue)
        delivery.check_prefix(pr, entries, api)
        require((pr["number"], pr["head"]["sha"]) in entries[:-1],
                "Intermediate PR missing from delivery record")
        require(eligible(issue), "Intermediate task already closed")
        print(f"Intermediate PR for #{issue}; no automatic acceptance")
        return
    if START not in body and END not in body:
        print("No automatic acceptance requested")
        return
    issue, summary = evidence(pr)
    delivery_pulls(pr, issue, summary, merged=False)
    require(eligible(issue), "Acceptance task already closed")
    print(f"Acceptance evidence checked for #{issue}")


def verification(number, head, *, metadata=False, expected_repo=REPO):
    sha = head["sha"]
    workflow, title, check = (("pr-metadata", "Metadata", "pr-metadata") if metadata
                              else ("verification", "Verify", "verification"))
    runs = api(f"actions/workflows/{workflow}.yml/runs?event=pull_request&head_sha={sha}&per_page=1")
    require(runs["workflow_runs"], f"No {check} run for the declared head")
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


def acceptance_records(issue):
    return [c for c in comments(issue) if "<!-- darwindex-accepted pr=" in c]


def acceptance_marker(number):
    return f"<!-- darwindex-accepted pr={number} -->"


def checked_pr(pr):
    number = pr["number"]
    checks = verification(number, pr["head"])
    metadata = verification(number, pr["head"], metadata=True)
    return (f"[PR #{number}]({URL}/pull/{number}) 于 {pr['merged_at']} "
            f"合入 master，合并提交 `{pr['merge_commit_sha']}`。"
            f"已核对提交 `{pr['head']['sha']}` 的 [verification]({checks}) 和 [pr-metadata]({metadata}) 通过。")


def acceptance_comment(pr, summary, *, legacy=False):
    issue, current = evidence(pr, legacy=legacy)
    require(summary == current, "Acceptance summary changed")
    pulls = delivery_pulls(pr, issue, summary, merged=True)
    checks = "\n\n".join(checked_pr(item) for item in pulls)
    if legacy:
        checks = checks.replace("已核对提交", "已核对评审提交")
    return f"## 交付验收通过\n\n{checks}\n\n{summary}\n\n{acceptance_marker(pr['number'])}"


def remaining_blockers(issue):
    return {task["number"]: task["issue_dependencies_summary"]["blocked_by"]
            for task in pages(f"issues/{issue}/dependencies/blocking") if task["state"] == "open"}


def accept(pr):
    if not pr["merged"] or START not in (pr["body"] or ""):
        return
    issue, summary = evidence(pr)
    number = pr["number"]
    current = api(f"pulls/{number}")
    require(current["number"] == number and current["merged"]
            and current["merge_commit_sha"] == pr["merge_commit_sha"]
            and current["head"]["sha"] == pr["head"]["sha"] and evidence(current) == (issue, summary),
            "PR or acceptance evidence changed after merge")
    event_stack, live_stack = pr.get("stack") or {}, current.get("stack") or {}
    require(all(event_stack.get(key) == live_stack.get(key) for key in ("number", "position", "size"))
            and ("id" not in event_stack or event_stack["id"] == live_stack.get("id")),
            "Stack membership changed after merge")
    open_task = eligible(issue)
    marker = acceptance_marker(number)
    previous = acceptance_records(issue)
    require(all(c.endswith(marker) for c in previous), "A different PR already recorded acceptance")
    if not open_task and not previous:
        print(f"#{issue} closed separately")
        return
    comment = acceptance_comment(current, summary)
    if not previous:
        gh("issue", "comment", issue, "--repo", REPO, "--body-file", "-", body=comment)
        previous = acceptance_records(issue)
    require(previous == [comment], "Acceptance comment missing, duplicated or changed")
    if open_task and eligible(issue):
        confirmed_list(issue, summary)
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
