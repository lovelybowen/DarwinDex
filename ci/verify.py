"""PR scope and final decision. Inputs come from git and GitHub Actions."""
import json
from pathlib import Path
import sys

REQUIRED = {"baseline", "dependencies"}
FRONTENDS = {"www", "h5", "admin"}
FOCUSED_FILES = {
    "app": {".ts", ".tsx", ".css", ".otf", ".ttf"},
    "public": {".png", ".svg", ".webp", ".txt"},
}


def browser_owner(file):
    # Direct ownership matters: H5 runs the www tests too, but does not own them.
    from inventory import CASES

    if not file.name.endswith(".spec.ts") or file.is_symlink() or not file.is_file():
        return None
    name = file.relative_to("tests").as_posix()
    owners = [app for app in FRONTENDS if name in CASES[app]]
    if len(owners) != 1 or not CASES[owners[0]][name]:
        return None
    app = owners[0]
    if "/" in name and not name.startswith(f"e2e/{app}/"):
        return None
    return app


def scope(raw):
    # Empty or incomplete diff, shared config and unrecognised paths run everything.
    if not raw.endswith("\0"):
        return ["application"]
    apps = set()
    paths = raw[:-1].split("\0")
    for path in paths:
        file = Path(path)
        if file.as_posix() != path or ".." in file.parts:
            return ["application"]
        name = file.name
        if name.endswith((".lock", ".lockb")) or name in {
            "package.json", "package-lock.json", "npm-shrinkwrap.json",
            "pnpm-lock.yaml", "DESIGN.md",
        }:
            return ["application"]
        if path.startswith("docs/") or path in {"AGENTS.md", "GLOSSARY.md", "README.md"}:
            continue
        if path.startswith("tests/"):
            owner = browser_owner(file)
            if owner is None:
                return ["application"]
            apps.add(owner)
            continue
        parts = path.split("/")
        if (len(parts) < 4 or parts[0] != "apps" or parts[1] not in FRONTENDS
                or file.suffix not in FOCUSED_FILES.get(parts[2], ())):
            return ["application"]
        if ({"test", "tests", "__tests__"}.intersection(parts[3:-1])
                or {"test", "spec", "config"}.intersection(file.stem.split("."))):
            return ["application"]
        apps.add(parts[1])
    return sorted(apps) if len(apps) <= 1 else ["application"]


def report(needs):
    import os
    from evidence import identity
    from inventory import BROWSER_JOBS

    parts = {"build", "data", "node", "browser", "camera", "management"}
    expected = REQUIRED | parts
    if needs.keys() != expected:
        sys.exit(f"Missing or unexpected jobs: {sorted(expected ^ needs.keys())}")
    for name in REQUIRED:
        if needs[name]["result"] != "success":
            sys.exit(f"Required job failed: {name}")
    selected = json.loads(needs["baseline"]["outputs"]["scope"])
    if selected != [] and not any(selected == [p] for p in FRONTENDS | {"application"}):
        sys.exit("Invalid scope")
    selected_parts = set()
    if selected:
        selected_parts.update(BROWSER_JOBS[selected[0]])
        selected_parts.add("build")
        if selected != ["www"]:
            selected_parts.update(("data", "node"))
    links = set()
    for part in sorted(parts):
        job = needs[part]
        print(f"{part}: {job['result']}")
        if part not in selected_parts:
            if job["result"] != "skipped":
                sys.exit(f"Unexpected job: {part}")
            continue
        outputs = job.get("outputs", {})
        artifact = outputs.get("artifact")
        prefix = f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}/artifacts/"
        if (job["result"] != "success" or not artifact or artifact in links
                or not artifact.startswith(prefix) or not artifact[len(prefix):].isdecimal()
                or json.loads(outputs.get("receipt") or "null") != identity(selected[0], part)):
            sys.exit(f"Missing or inconsistent evidence: {part}")
        links.add(artifact)
        print(f"{outputs.get('evidence', '')} · [Report]({artifact})")


if __name__ == "__main__":
    if sys.argv[1] == "scope":
        print(json.dumps(scope(sys.stdin.read())))
    elif sys.argv[1] == "report":
        report(json.load(sys.stdin))
    else:
        sys.exit("Expected scope or report")
