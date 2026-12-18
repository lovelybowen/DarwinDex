"""Compare private runner reports with the reviewed cases, including multiplicity."""
from collections import Counter
import json
import os
import subprocess
import sys
from pathlib import Path

CASES = json.loads(Path(__file__).with_name("test-cases.json").read_text())
GROUPS = {"www": ["www"], "h5": ["www", "h5"], "admin": ["admin"],
          "application": ["www", "h5", "admin"], "nightly": ["nightly"], "node": ["node"]}


def expected(profile):
    return Counter((file, title) for group in GROUPS[profile]
                   for file, titles in CASES[group].items() for title in titles)


def node_matches(cases, total):
    actual = Counter((case["file"], case["title"]) for case in cases if case["passed"])
    return len(cases) == total == actual.total() and actual == expected("node")


def specs(suite, parents=None):
    for spec in suite.get("specs", []):
        yield parents or (), spec
    for child in suite.get("suites", []):
        # The outer suite is the file, already represented by spec.file.
        yield from specs(child, () if parents is None else (*parents, child["title"]))


def browser_matches(raw, profile, *, listing=False):
    actual = Counter()
    for parents, spec in specs(raw):
        for test in spec["tests"]:
            if test["expectedStatus"] != "passed":
                return False
            if not listing and [r["status"] for r in test["results"]] != ["passed"]:
                return False
            parts = [test["projectName"], *parents, spec["title"]]
            actual[spec["file"], " › ".join(filter(None, parts))] += 1
    return (not raw.get("errors") and actual == expected(profile)
            and (listing or raw["stats"]["expected"] == actual.total()))


def list_browser(profile, cwd=None):
    command = ["node_modules/.bin/playwright", "test", "--list", "--reporter=json"]
    if profile == "nightly":
        command.extend(["-c", "ci/metrics/playwright.config.ts"])
    raw = subprocess.check_output(command, cwd=cwd, env={**os.environ, "DARWINDEX_E2E": profile})
    return json.loads(raw)


def check_discovery():
    for profile in ("www", "h5", "admin", "application", "nightly"):
        if not browser_matches(list_browser(profile), profile, listing=True):
            raise SystemExit(f"Unexpected {profile} discovery. Check ci/test-cases.json")
        print(f"{profile}: {expected(profile).total()} cases discovered")


if __name__ == "__main__":
    if sys.argv[1:] == ["--list"]:
        check_discovery()
    elif not browser_matches(json.loads(Path(sys.argv[1]).read_text()), "nightly"):
        sys.exit("Nightly results differ from ci/test-cases.json")
