"""Compare private runner reports with the reviewed cases, including multiplicity."""
from collections import Counter
from hashlib import sha256
import json
import os
import subprocess
import sys
from pathlib import Path

CASES = json.loads(Path(__file__).with_name("test-cases.json").read_text())
GROUPS = {"www": ["www"], "h5": ["www", "h5"], "admin": ["admin"],
          "application": ["www", "h5", "admin"], "nightly": ["nightly"], "node": ["node"]}

# Each job retains the original PR profile in its receipt. Only its browser suite varies.
BROWSER_JOBS = {
    "www": {"browser": "www"},
    "admin": {"browser": "admin"},
    "h5": {"browser": "player", "camera": "camera"},
    "application": {"browser": "player", "camera": "camera", "management": "admin"},
}


def expected(profile, cases=CASES):
    if profile in ("camera", "player"):
        return Counter({case: count for case, count in expected("h5", cases).items()
                        if (case[0] == "camera.spec.ts") == (profile == "camera")})
    return Counter((file, title) for group in GROUPS[profile]
                   for file, titles in cases[group].items() for title in titles)


# Temporary split of the long serial integration suite until its file migration (#182).
SCAN_FILE = "tests/scans.test.ts"
BOUNDARY = "discard revokes all access, removes stored content once and preserves quota and billing"


def node_expected(part, cases=CASES):
    full = expected("node", cases)
    if part == "all":
        return full
    titles = cases["node"][SCAN_FILE]
    late = Counter((SCAN_FILE, title) for title in titles[titles.index(BOUNDARY):])
    early = full - late
    if part not in ("data", "node") or not early or not late or early & late or early + late != full:
        raise ValueError("Invalid or overlapping Node partitions")
    return early if part == "data" else late


def digest(value):
    return sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def manifest(profile, part, cases=CASES):
    suite = BROWSER_JOBS[profile].get(part)
    if suite:
        tests = expected(suite, cases)
    elif part in ("data", "node"):
        tests = node_expected(part, cases)
    elif part == "build":
        return {}
    else:
        raise ValueError("Unknown job")
    if not tests:
        raise ValueError("Empty test inventory")
    result = dict(suite=suite or "node", count=tests.total(), cases=digest(sorted(tests.elements())))
    if part == "data":
        result["migrations"] = cases["migration"]
    return result


def reviewed_cases(raw):
    cases = json.loads(raw)
    for group, files in CASES.items():
        if group == "migration":
            if cases[group][:len(files)] != files:
                raise ValueError("Missing migration rehearsal")
            continue
        for name, titles in files.items():
            proposed = cases[group].get(name)
            if not isinstance(proposed, list) or not Counter(titles) <= Counter(proposed):
                raise ValueError(f"Missing reviewed scenario in {group}/{name}")
    return cases


def node_matches(cases, total, part="all"):
    actual = Counter((case["file"], case["title"]) for case in cases if case["passed"])
    return len(cases) == total == actual.total() and actual == node_expected(part)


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


def camera_report(mock, live, *, listing=False):
    combined = dict(suites=[], stats=Counter())
    for raw, mocked in [(mock, True), (live, False)]:
        count = 0
        for _, spec in specs(raw):
            if ("mock" in spec.get("tags", [])) != mocked:
                raise ValueError("Camera case in wrong partition")
            count += len(spec["tests"])
        if not count or raw.get("errors"):
            raise ValueError("Incomplete camera partition")
        if not listing and (raw["stats"]["expected"] != count
                            or any(raw["stats"][key] for key in ("skipped", "unexpected", "flaky"))):
            raise ValueError("Incomplete camera partition")
        combined["suites"].extend(raw["suites"])
        if not listing:
            for key in ("expected", "skipped", "unexpected", "flaky"):
                combined["stats"][key] += raw["stats"][key]
    return combined


def list_browser(profile, cwd=None):
    command = ["node_modules/.bin/playwright", "test", "--list", "--reporter=json"]
    if profile == "nightly":
        command.extend(["-c", "ci/metrics/playwright.config.ts"])
    raw = subprocess.check_output(command, cwd=cwd, env={**os.environ, "DARWINDEX_E2E": profile})
    return json.loads(raw)


def check_discovery():
    split = camera_report(list_browser("camera-mock"), list_browser("camera-live"), listing=True)
    if not browser_matches(split, "camera", listing=True):
        raise SystemExit("Camera partitions differ from the reviewed inventory")
    for profile in ("www", "h5", "admin", "application", "nightly", "camera", "player"):
        if not browser_matches(list_browser(profile), profile, listing=True):
            raise SystemExit(f"Unexpected {profile} discovery. Check ci/test-cases.json")
        print(f"{profile}: {expected(profile).total()} cases discovered")


if __name__ == "__main__":
    if sys.argv[1:] == ["--late-scans"]:
        print(json.dumps([title for _, title in node_expected("node")]))
    elif sys.argv[1:2] == ["--suite"]:
        _, _, profile, part = sys.argv
        if part not in BROWSER_JOBS.get(profile, {}):
            sys.exit("Unexpected browser job or profile")
        print(BROWSER_JOBS[profile][part])
    elif sys.argv[1:] == ["--list"]:
        check_discovery()
    elif not browser_matches(json.loads(Path(sys.argv[1]).read_text()), "nightly"):
        sys.exit("Nightly results differ from ci/test-cases.json")
