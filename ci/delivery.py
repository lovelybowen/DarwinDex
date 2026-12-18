"""Read the reviewed PR list from the task independently of the final PR."""
import re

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
        require(all(p["merged"] and p["merged_at"] and re.fullmatch("[0-9a-f]{40}", p["merge_commit_sha"] or "")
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
