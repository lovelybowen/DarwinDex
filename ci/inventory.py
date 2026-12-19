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
NODE_FILES = {
    "tests/api/collection/save.test.ts",
    "tests/api/collection/discard.test.ts",
    "tests/api/dex/entries.test.ts",
    "tests/api/growth/summary.test.ts",
    "tests/api/profile/profile.test.ts",
    "tests/api/location/discovery.test.ts",
}


def migrated_node():
    files = CASES["node"].copy()
    scans = files.pop(SCAN_FILE)
    moved = {
        "tests/api/admin/admin-contract.test.ts": files.pop("tests/admin-contract.test.ts"),
        "tests/api/admin/admin.test.ts": files.pop("tests/admin.test.ts"),
        "tests/helpers/concurrency.test.ts": files.pop("tests/concurrency.test.ts"),
        "tests/api/player/contracts.test.ts": files.pop("tests/contracts.test.ts"),
        "tests/api/guest/discoveries.test.ts": files.pop("tests/discoveries.test.ts"),
        "tests/api/scans/identification.test.ts": files.pop("tests/identification.test.ts"),
        "tests/api/guest/local.test.ts": files.pop("tests/local.test.ts"),
        "tests/api/player/login.test.ts": files.pop("tests/login.test.ts"),
        "tests/api/guest/observations.test.ts": files.pop("tests/observations.test.ts"),
        "tests/api/storage/storage.test.ts": files.pop("tests/storage.test.ts"),
        "tests/api/scans/acceptance.test.ts": scans[:10] + scans[13:16],
        "tests/api/scans/processing.test.ts": scans[10:13] + scans[16:24],
        "tests/api/scans/recovery.test.ts": scans[24:33],
        "tests/api/collection/save.test.ts": scans[33:43],
        "tests/api/dex/entries.test.ts": scans[43:44] + scans[53:56],
        "tests/api/collection/discard.test.ts": scans[44:49],
        "tests/api/growth/summary.test.ts": scans[49:53],
        "tests/api/profile/profile.test.ts": scans[56:59],
        "tests/api/location/discovery.test.ts": scans[59:],
    }
    return files | moved


def node_expected(part, cases=CASES):
    full = expected("node", cases)
    if part == "all":
        return full
    if SCAN_FILE in cases["node"]:
        titles = cases["node"][SCAN_FILE]
        late = Counter((SCAN_FILE, title) for title in titles[titles.index(BOUNDARY):])
    else:
        late = Counter({case: n for case, n in full.items() if case[0] in NODE_FILES})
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
        if group == "node" and SCAN_FILE not in cases[group]:
            if cases[group] != migrated_node():
                raise ValueError("Unexpected Node migration for #182")
            continue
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
    combined = dict(suites=[], stats=Counter(), errors=False)
    for raw, mocked in [(mock, True), (live, False)]:
        if not raw:
            combined["errors"] = True
            continue
        count = 0
        for _, spec in specs(raw):
            if ("mock" in spec.get("tags", [])) != mocked:
                combined["errors"] = True
            count += len(spec["tests"])
        if not count or raw.get("errors"):
            combined["errors"] = True
        combined["suites"].extend(raw["suites"])
        if not listing:
            stats = raw["stats"]
            if stats["expected"] != count or any(stats[key] for key in ("skipped", "unexpected", "flaky")):
                combined["errors"] = True
            for key in ("expected", "skipped", "unexpected", "flaky"):
                combined["stats"][key] += stats[key]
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
