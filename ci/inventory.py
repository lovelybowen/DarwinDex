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
                        if (case[0] == "camera.spec.ts" or case[0].startswith("e2e/h5/camera/"))
                        == (profile == "camera")})
    return Counter((file, title) for group in GROUPS[profile]
                   for file, titles in cases[group].items() for title in titles)


NODE_FILES = {
    "tests/api/collection/save.test.ts",
    "tests/api/collection/discard.test.ts",
    "tests/api/dex/entries.test.ts",
    "tests/api/growth/summary.test.ts",
    "tests/api/profile/profile.test.ts",
    "tests/api/location/discovery.test.ts",
}


def node_expected(part, cases=CASES):
    full = expected("node", cases)
    if part == "all":
        return full
    if not NODE_FILES <= cases["node"].keys():
        raise ValueError("Missing Node partition file")
    node = Counter({case: n for case, n in full.items() if case[0] in NODE_FILES})
    data = full - node
    if part not in ("data", "node") or not data or not node:
        raise ValueError("Invalid Node partition")
    return data if part == "data" else node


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


def migrated_browser():
    moved = {app: {f"e2e/{app}/{name}": titles for name, titles in CASES[app].items()}
             for app in ("www", "h5", "admin")}
    camera = moved["h5"].pop("e2e/h5/camera.spec.ts")
    moved["h5"].update({
        "e2e/h5/camera/viewfinder.spec.ts": camera[:8],
        "e2e/h5/camera/scan.spec.ts": camera[8:10],
        "e2e/h5/camera/session.spec.ts": camera[10:13],
        "e2e/h5/camera/guide.spec.ts": camera[13:15],
        "e2e/h5/camera/quota.spec.ts": camera[15:22],
        "e2e/h5/camera/results.spec.ts": camera[22:31],
        "e2e/h5/camera/recovery.spec.ts": camera[31:37],
        "e2e/h5/camera/discard.spec.ts": camera[37:43],
        "e2e/h5/camera/card.spec.ts": camera[43:49],
        "e2e/h5/camera/location.spec.ts": camera[49:],
    })
    moved["nightly"] = {"e2e/nightly.ts": CASES["nightly"]["nightly.ts"]}
    return moved


def reviewed_cases(raw):
    cases = json.loads(raw)
    moved = migrated_browser() if "camera.spec.ts" not in cases["h5"] else {}
    for group, files in CASES.items():
        if group in moved:
            if cases[group] != moved[group]:
                raise ValueError(f"Unexpected #183 migration in {group}")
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
    if sys.argv[1:] == ["--node-files"]:
        print(json.dumps(sorted(NODE_FILES)))
    elif sys.argv[1:2] == ["--suite"]:
        _, _, profile, part = sys.argv
        if part not in BROWSER_JOBS.get(profile, {}):
            sys.exit("Unexpected browser job or profile")
        print(BROWSER_JOBS[profile][part])
    elif sys.argv[1:] == ["--list"]:
        check_discovery()
    elif not browser_matches(json.loads(Path(sys.argv[1]).read_text()), "nightly"):
        sys.exit("Nightly results differ from ci/test-cases.json")
