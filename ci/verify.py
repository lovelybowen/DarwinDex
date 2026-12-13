"""PR scope and final decision. Inputs come from git and GitHub Actions."""
import json
from pathlib import PurePosixPath
import sys

OPTIONAL = {"application", "catalog", "prototype"}


def scope(raw):
    # Empty or incomplete diff, shared config and unrecognised paths run everything.
    if not raw.endswith("\0"):
        return sorted(OPTIONAL)
    paths = raw[:-1].split("\0")
    selected = set()
    for path in paths:
        name = PurePosixPath(path).name
        if name.endswith((".lock", ".lockb")) or name in {
            "package.json", "package-lock.json", "npm-shrinkwrap.json",
            "pnpm-lock.yaml", "DESIGN.md",
        }:
            return sorted(OPTIONAL)
        if path.startswith("catalog/"):
            selected.add("catalog")
        elif path.startswith(("apps/", "packages/", "supabase/", "tests/")):
            selected.add("application")
        elif path.startswith("poc/card-detail/fonts/") or path == "poc/card-detail/art/01D.png":
            selected.update({"application", "prototype"})
        elif path.startswith("poc/"):
            selected.add("prototype")
        elif not (path.startswith("docs/") or path in {"AGENTS.md", "GLOSSARY.md", "README.md"}):
            return sorted(OPTIONAL)
    return sorted(selected)


def report(needs):
    expected = {"baseline"} | OPTIONAL
    if needs.keys() != expected:
        sys.exit(f"Missing or unexpected jobs: {sorted(expected ^ needs.keys())}")
    required = {"baseline"}
    if needs["baseline"]["result"] == "success":
        selected = json.loads(needs["baseline"]["outputs"]["scope"])
        if not isinstance(selected, list) or not set(selected) <= OPTIONAL:
            sys.exit("Invalid scope")
        required.update(selected)
    print("Required:", sorted(required))
    failures = []
    for job, data in needs.items():
        result = data["result"]
        print(f"{job}: {result}")
        if result != "success" and not (result == "skipped" and job not in required):
            failures.append(job)
    if failures:
        sys.exit(f"Verification failed: {', '.join(failures)}")


if __name__ == "__main__":
    if sys.argv[1] == "scope":
        print(json.dumps(scope(sys.stdin.read())))
    elif sys.argv[1] == "report":
        report(json.load(sys.stdin))
    else:
        sys.exit("Expected scope or report")
