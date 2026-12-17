"""PR scope and final decision. Inputs come from git and GitHub Actions."""
import json
from pathlib import PurePosixPath
import sys

REQUIRED = {"baseline", "dependencies"}
FRONTENDS = {"www", "h5", "admin"}


def scope(raw):
    # Empty or incomplete diff, shared config and unrecognised paths run everything.
    if not raw.endswith("\0"):
        return ["application"]
    apps = set()
    paths = raw[:-1].split("\0")
    for path in paths:
        if path.startswith("poc/"):
            continue
        name = PurePosixPath(path).name
        if name.endswith((".lock", ".lockb")) or name in {
            "package.json", "package-lock.json", "npm-shrinkwrap.json",
            "pnpm-lock.yaml", "DESIGN.md",
        }:
            return ["application"]
        if path.startswith("docs/") or path in {"AGENTS.md", "GLOSSARY.md", "README.md"}:
            continue
        parts = path.split("/")
        if (len(parts) < 4 or parts[0] != "apps" or parts[1] not in FRONTENDS
                or parts[2] not in {"app", "public"} or not all(parts)):
            return ["application"]
        apps.add(parts[1])
    return sorted(apps) if len(apps) <= 1 else ["application"]


def report(needs):
    expected = REQUIRED | {"application"}
    if needs.keys() != expected:
        sys.exit(f"Missing or unexpected jobs: {sorted(expected ^ needs.keys())}")
    required = REQUIRED.copy()
    if needs["baseline"]["result"] == "success":
        selected = json.loads(needs["baseline"]["outputs"]["scope"])
        if selected != [] and selected not in ([app] for app in FRONTENDS | {"application"}):
            sys.exit("Invalid scope")
        if selected != []:
            required.add("application")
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
