"""PR scope and final decision. Inputs come from git and GitHub Actions."""
import json
from pathlib import PurePosixPath
import sys

REQUIRED = {"baseline", "dependencies"}
OPTIONAL = {"application"}


def scope(raw):
    # Empty or incomplete diff, shared config and unrecognised paths run everything.
    if not raw.endswith("\0"):
        return sorted(OPTIONAL)
    paths = raw[:-1].split("\0")
    for path in paths:
        if path.startswith("poc/"):
            continue
        name = PurePosixPath(path).name
        if name.endswith((".lock", ".lockb")) or name in {
            "package.json", "package-lock.json", "npm-shrinkwrap.json",
            "pnpm-lock.yaml", "DESIGN.md",
        }:
            return sorted(OPTIONAL)
        if not (path.startswith("docs/") or path in {"AGENTS.md", "GLOSSARY.md", "README.md"}):
            return sorted(OPTIONAL)
    return []


def report(needs):
    expected = REQUIRED | OPTIONAL
    if needs.keys() != expected:
        sys.exit(f"Missing or unexpected jobs: {sorted(expected ^ needs.keys())}")
    required = REQUIRED.copy()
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
