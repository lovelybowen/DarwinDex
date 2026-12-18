"""Read the reviewed PR list from the task independently of the final PR."""
import re

from stack_target import project_target, stack_layers, valid_sha

PART = "<!-- darwindex-part"
REGISTRY = "<!-- darwindex-delivery"
LIST = "- 交付清单："


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def manifest(line):
    pair = r"#[1-9][0-9]*@[0-9a-f]{40}"
    require(re.fullmatch(f"{LIST}{pair}( {pair})+", line), "Invalid delivery list")
    entries = [(int(number), sha) for number, sha in re.findall(r"#([0-9]+)@([a-f0-9]+)", line)]
    require(len(entries) == len(dict(entries)) == len({sha for _, sha in entries}),
            "Repeated pull request or reviewed commit")
    return entries


def registered(issue, comments, owner):
    records = []
    for comment in comments:
        body = comment.get("body", "").replace("\r\n", "\n").strip()
        if not body.startswith(REGISTRY):
            continue
        if comment.get("author_association") not in {"OWNER", "MEMBER", "COLLABORATOR"}:
            # Public comments cannot register a delivery or block an unrelated single PR.
            require(comment["user"]["login"] != owner, "Cannot verify repository owner")
            continue
        lines = body.splitlines()
        require(len(lines) == 2 and lines[0] == f"{REGISTRY} #{issue} -->", "Invalid delivery record")
        records.append(manifest(lines[1]))
    require(len(records) <= 1, "Conflicting delivery records")
    return records[0] if records else []


def check_chain(pulls, *, merged):
    """Every unmerged predecessor must belong to the final PR's own chain."""
    branches = {}
    for pr in pulls:
        ref = pr["head"]["ref"]
        require(ref not in branches and ref != "master", "Duplicate or invalid branch")
        if pr["base"]["ref"] != "master":
            lower = branches.get(pr["base"]["ref"])
            require(lower and lower["head"]["sha"] == pr["base"]["sha"], "Missing or stale stack parent")
        branches[ref] = pr
    if merged:
        require(all(p["merged"] and p["merged_at"] and valid_sha(p["merge_commit_sha"])
                    for p in pulls) and len({p["merge_commit_sha"] for p in pulls}) == len(pulls),
                "Missing or repeated merge commit")
    else:
        current = pulls[-1]
        ancestors = set()
        while current["base"]["ref"] != "master":
            current = branches[current["base"]["ref"]]
            ancestors.add(current["number"])
        for part in pulls[:-1]:
            require(part["merged"] or (part["number"] in ancestors and part["state"] == "open"),
                    "Independent deliveries must already be merged")


def check_prefix(pr, entries, read):
    """Registered order can interleave independent changes but cannot reorder ancestors."""
    layers = stack_layers(pr, read)
    if layers:
        prefix = [(layer["number"], layer["head"]["sha"]) for layer in layers]
        require([entry for entry in entries if entry in prefix] == prefix,
                "Native stack prefix is missing or reordered")


def check_stacks(pulls, read, repo, *, merged):
    """Check each full native stack against the same task's intermediate and final PRs."""
    groups = {}
    for pr in pulls:
        if pr.get("stack"):
            groups.setdefault(pr["stack"]["number"], []).append(pr)
    for group in groups.values():
        top = group[-1]
        stack = top["stack"]
        require(len(group) == stack["size"] == stack["position"], "Incomplete native stack")
        if merged:
            merged_layers(top, read, repo, group=group)
        else:
            entries = [(p["number"], p["head"]["sha"]) for p in group]
            for position, item in enumerate(group, 1):
                require(item["stack"]["position"] == position and item["stack"]["base"] == stack["base"],
                        "Wrong stack order or trunk")
                check_prefix(item, entries, read)


def require_ancestor(base, head, read):
    require(valid_sha(base) and valid_sha(head) and base != head, "Invalid stack comparison")
    relation = read(f"compare/{base}...{head}?per_page=1")
    require(relation["status"] == "ahead" and relation["merge_base_commit"]["sha"] == base,
            "Stack commit is not descended from its expected base")


def merged_layers(pr, read, repo, *, group=None):
    layers = stack_layers(pr, read)
    if not layers:
        return [pr]
    target = pr["merge_commit_sha"]
    comparison = read(f"compare/{target}...master?per_page=1")
    require(comparison["status"] in {"identical", "ahead"} and comparison["merge_base_commit"]["sha"] == target,
            "Deployment commit is not on master")
    seen = set()
    previous = None
    pulls = []
    for position, layer in enumerate(layers, 1):
        number = layer["number"]
        if group is not None:
            item = group[position - 1]  # Current PRs already fetched for the task.
        else:
            item = pr if number == pr["number"] else read(f"pulls/{number}")
        head = item["head"]
        merge = item["merge_commit_sha"]
        require(item["number"] == number and item["merged_at"] and layer["merged_at"] and valid_sha(merge)
                and project_target(item) and item.get("stack") and item["stack"]["position"] == position
                and all(item["stack"][k] == pr["stack"][k] for k in ("number", "size"))
                and item["stack"].get("id") == pr["stack"].get("id")
                and item["stack"]["base"]["sha"] == pr["stack"]["base"]["sha"]
                and head["repo"]["full_name"] == repo
                and all(head[k] == layer["head"][k] for k in ("ref", "sha")), "Missing or stale merged stack layer")
        require(merge not in seen, "Repeated squash commit")
        seen.add(merge)
        if previous:
            require(all(item["base"][k] == previous["head"][k] for k in ("ref", "sha")),
                    "Wrong stack parent")
        squash = read(f"git/commits/{merge}")
        reviewed = read(f"git/commits/{head['sha']}")
        require(squash["sha"] == merge and reviewed["sha"] == head["sha"] and len(squash["parents"]) == 1
                and squash["parents"][0]["sha"] == (previous["merge_commit_sha"] if previous else item["base"]["sha"])
                and squash["tree"]["sha"] == reviewed["tree"]["sha"],
                "Expected one consecutive squash per reviewed layer")
        require_ancestor(item["base"]["sha"], head["sha"], read)
        previous = item
        pulls.append(item)
    # GitHub can expose the current trunk rather than the pre-merge SHA.
    trunk = pr["stack"]["base"]["sha"]
    if trunk is None:
        # The stack resource itself, the bottom PR, and its squash parent must agree.
        require(layers[0]["base"]["sha"] == pulls[0]["base"]["sha"], "Original stack base changed")
    elif trunk not in (pulls[0]["base"]["sha"], target):
        require_ancestor(target, trunk, read)
        require(read("git/ref/heads/master")["object"]["sha"] == trunk, "Unexpected stack trunk")
    return pulls
