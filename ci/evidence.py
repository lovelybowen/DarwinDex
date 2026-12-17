"""Project only controlled CI data into a fresh public artifact directory."""
import base64
import json
import os
from pathlib import Path
import re
import struct
import sys

SCREENS = {"W101": "website.spec.ts", "H101": "sign-in-layout.spec.ts", "A101": "admin-session.spec.ts"}
PROFILES = {"www": ["W101"], "h5": ["W101", "H101"], "admin": ["A101"], "application": list(SCREENS)}
GUEST = {"card-en", "card-zh", "capture-en", "capture-zh"}


def entries(profile):
    images = {}
    for screen in PROFILES[profile]:
        sizes = ["1440x960-100", "800x420-125"] if screen == "A101" else [
            "390x884-100", "320x568-125", "640x320-125"]
        for lang in ("en", "zh"):
            for size in sizes:
                images[f"{screen}-{lang}-{size}"] = SCREENS[screen]
    return images


def specs(suite):
    yield from suite.get("specs", [])
    for child in suite.get("suites", []):
        yield from specs(child)


def image(attachment, source, allowed, output):
    name = attachment["name"]
    if attachment["contentType"] != "image/png":
        return
    if allowed.get(name) == source and "body" in attachment:
        data = base64.b64decode(attachment["body"], validate=True)
        size = tuple(map(int, name.split("-")[2].split("x")))
        if struct.unpack(">II", data[16:24]) != size:
            raise ValueError("Incorrect entry screenshot dimensions")
        name += ".png"
    elif source == "capture.spec.ts" and re.fullmatch(
            r"(card|capture)-(en|zh)-(actual|expected|diff)\.png", name):
        path = Path(attachment["path"]).resolve(strict=True)
        if name.endswith("-expected.png"):
            expected = Path("tests/capture.spec.ts-snapshots").absolute() / name.replace("-expected", "-linux")
            if path != expected:
                raise ValueError("Unexpected snapshot path")
        elif not path.is_relative_to(Path("test-results").absolute()) or path.name != name:
            raise ValueError("Unexpected comparison path")
        data = path.read_bytes()
    else:
        return
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Invalid screenshot")
    (output / name).write_bytes(data)
    return name


def browser_results(raw, profile, output):
    allowed = entries(profile)
    images, comparisons, failures = set(), set(), []
    for spec in specs(raw):
        source = spec["file"]
        for test in spec["tests"]:
            for result in test["results"]:
                if result["status"] not in ("passed", "skipped"):
                    # Never serialize error text, DOM, request URLs, titles, stdout or traces.
                    filename = source if re.fullmatch(r"[\w-]+\.spec\.ts", source) else "unknown"
                    failures.append(f"{filename}:{int(spec['line'])}")
                if source == "capture.spec.ts" and result["status"] == "passed":
                    for mark in result["annotations"]:
                        if mark["type"] == "guest-snapshot" and mark.get("description") in GUEST:
                            comparisons.add(mark["description"])
                for item in result["attachments"]:
                    name = image(item, source, allowed, output)
                    if name:
                        images.add(name)
    stats = raw["stats"]
    counts = {key: int(stats[key]) for key in ("expected", "unexpected", "flaky", "skipped")}
    return dict(counts, failures=failures, screenshots=sorted(images), guest_matches=sorted(comparisons))


def node_counts(path):
    if not path.exists():
        return None
    return {key: int(value) for key, value in re.findall(
        r"^# (tests|pass|fail|skipped) (\d+)$", path.read_text(), re.M)}


def collect(work, output, profile, status):
    output.mkdir()
    phases = []
    for line in (work / "phases.tsv").read_text().splitlines():
        name, seconds, code = line.split("\t")
        phases.append(dict(name=name, seconds=int(seconds), exit_code=int(code)))
    node = node_counts(work / "node.tap")
    path = work / "browser.json"
    browser = browser_results(json.loads(path.read_text()), profile, output) if path.exists() else None
    missing = []
    if profile != "www" and (not node or not node.get("tests") or node["tests"] != node.get("pass")
                             or node.get("fail") != 0 or node.get("skipped") != 0):
        missing.append("Node tests")
    if not browser or not browser["expected"] or any(browser[k] for k in ("unexpected", "flaky", "skipped", "failures")):
        missing.append("browser tests")
    images = browser["screenshots"] if browser else []
    missing.extend(name for name in entries(profile) if name + ".png" not in images)
    if profile in ("application", "h5"):
        missing.extend(sorted(GUEST.difference(browser["guest_matches"] if browser else [])))
    failed = [row["name"] for row in phases if row["exit_code"]]
    if not any(row["name"] == "Browser tests" for row in phases):
        missing.append("browser phase")
    ok = not status and not failed and not missing
    report = dict(profile=profile, head=os.environ.get("HEAD_SHA"), base=os.environ.get("BASE_SHA"),
                  merge=os.environ.get("GITHUB_SHA"), run=os.environ.get("GITHUB_RUN_ID"),
                  passed=ok, exit_code=status, phases=phases, node=node, browser=browser,
                  missing=missing, manual=["visual review", "new baseline approval", "production UAT"])
    (output / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    summary = [f"### Application evidence · {profile} · {'PASS' if ok else 'FAIL'}",
               f"Node passed: {node.get('pass', 0) if node else 'not run'} · "
               f"Browser expected: {browser['expected'] if browser else 'not run'} · "
               f"PNG files: {len(images)} · Guest snapshots matched: "
               f"{len(browser['guest_matches']) if browser else 0}"]
    for title, items in [("Failed phases", failed), ("Browser failures", browser["failures"] if browser else []),
                         ("Incomplete checks", missing)]:
        if items:
            summary.append(f"**{title}** " + ", ".join(items))
    summary.append("Visual review, approval of new baselines and production UAT remain separate.")
    text = "\n\n".join(summary)
    print(text)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as stream:
            print(f"evidence={summary[1]}", file=stream)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as stream:
            print("\n" + text, file=stream)
    return ok


if __name__ == "__main__":
    sys.exit(0 if collect(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], int(sys.argv[4])) else 1)
