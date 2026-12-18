"""Validate GitHub's native stack relation, independently of PR title and body."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys


def positive(value):
    return type(value) is int and value > 0


def valid_sha(value):
    return isinstance(value, str) and bool(re.fullmatch("[0-9a-f]{40}", value))


def project_target(pr):
    """Check the server-supplied PR shape. Only the native API can prove membership."""
    stack = pr.get("stack")
    if stack is None:
        return pr["base"]["ref"] == "master"
    if not isinstance(stack, dict) or not isinstance(stack.get("base"), dict):
        return False
    position, size = stack.get("position"), stack.get("size")
    # Merged PR resources may explicitly clear stack.base.sha. Require the
    # native bottom layer and the original squash parent to prove it instead.
    cleared = ("sha" in stack["base"] and stack["base"]["sha"] is None
               and pr.get("state") == "closed" and pr.get("merged_at") and pr.get("merged") is not False)
    return (positive(stack.get("number")) and positive(position) and positive(size)
            and ("id" not in stack or positive(stack["id"]))
            and 1 <= position <= size <= 100 and size >= 2
            and stack["base"].get("ref") == "master" and (valid_sha(stack["base"].get("sha")) or cleared)
            and (position == 1) == (pr["base"]["ref"] == "master")
            and (pr["head"].get("repo") or {}).get("full_name") == pr["base"]["repo"]["full_name"])


def stack_layers(pr, read):
    """Return the ordered native prefix ending at this PR. read is a repository-scoped gh api call."""
    if not project_target(pr):
        raise RuntimeError("Unexpected PR target or missing native stack metadata")
    stack = pr.get("stack")
    if stack is None:
        return []
    if not positive(pr.get("number")):
        raise RuntimeError("Invalid PR number")
    native = read(f"stacks/{stack['number']}")
    layers = native["pull_requests"]
    if (native["number"] != stack["number"] or native["base"]["ref"] != "master"
            or len(layers) != stack["size"] or ("id" in stack and native.get("id") != stack["id"])):
        raise RuntimeError("Stack identity, size or trunk changed")
    for layer in layers:
        head = layer["head"]
        if not (positive(layer["number"]) and head["ref"] and head["ref"] != "master" and valid_sha(head["sha"])):
            raise RuntimeError("Invalid stack entry")
    for values in ([p["number"] for p in layers], [p["head"]["ref"] for p in layers],
                   [p["head"]["sha"] for p in layers]):
        if len(set(values)) != len(layers):
            raise RuntimeError("Repeated stack entry")
    prefix = layers[:stack["position"]]
    if stack["base"]["sha"] is None:
        original = prefix[0].get("base") or {}
        if (original.get("ref") != "master" or not valid_sha(original.get("sha"))
                or any(layer["state"] != "closed" or not layer.get("merged_at") for layer in prefix)
                or (len(prefix) == 1 and pr["base"]["sha"] != original["sha"])):
            raise RuntimeError("Unverified original stack base")
    # After merge the trunk pointer may advance. The release gate checks the
    # original bottom base against the first squash parent and reviewed head.
    parent = prefix[-2]["head"] if len(prefix) > 1 else stack["base"]
    if (prefix[-1]["number"] != pr["number"] or pr["base"]["ref"] != parent["ref"]
            or ((len(prefix) > 1 or not pr.get("merged_at")) and pr["base"]["sha"] != parent["sha"])
            or any(pr["head"][key] != prefix[-1]["head"][key] for key in ("ref", "sha"))):
        raise RuntimeError("Stack head or direct parent changed")
    return prefix


def check_event(pr, read, *, ancestry):
    if pr.get("merged_at") or not project_target(pr):
        raise RuntimeError("Expected an open PR targeting master")
    if not pr.get("stack"):
        return pr["base"]["sha"]
    if not positive(pr.get("number")):
        raise RuntimeError("Invalid PR number")
    current = read(f"pulls/{pr['number']}")
    if (current["number"] != pr["number"] or current["state"] != "open" or not current.get("stack")
            or ("id" in pr["stack"] and current["stack"].get("id") != pr["stack"]["id"])
            or any(current["stack"][key] != pr["stack"][key] for key in ("number", "position", "size"))
            or any(current["stack"]["base"][k] != pr["stack"]["base"][k] for k in ("ref", "sha"))
            or any(current[side][key] != pr[side][key] for side in ("base", "head") for key in ("ref", "sha"))
            or any(current[side]["repo"]["full_name"] != pr[side]["repo"]["full_name"] for side in ("base", "head"))):
        raise RuntimeError("Native PR no longer matches the event")
    layers = stack_layers(current, read)
    trunk = pr["stack"]["base"]["sha"]
    if read("git/ref/heads/master")["object"]["sha"] != trunk or any(p["state"] != "open" for p in layers):
        raise RuntimeError("Stack is no longer open on the current master")
    if ancestry:
        previous = trunk
        for layer in layers:
            head = layer["head"]["sha"]
            if previous == head or subprocess.run(["git", "merge-base", "--is-ancestor", previous, head]).returncode:
                raise RuntimeError("Rebase the stack onto master and refresh the reviewed heads")
            previous = head
    return trunk


if __name__ == "__main__":
    from acceptance import REPO, api

    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    pull = event["pull_request"]
    if event["repository"]["full_name"] != REPO or pull["base"]["repo"]["full_name"] != REPO:
        sys.exit("Unexpected repository")
    base = check_event(pull, api, ancestry=sys.argv[1:] == ["--ancestry"])
    if base != os.environ["BASE_SHA"] or pull["head"]["sha"] != os.environ["HEAD_SHA"]:
        sys.exit("Unexpected verification range")
    print(f"Review base {pull['base']['sha']}, cumulative base {base}")
