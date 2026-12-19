"""Project only controlled CI data into a fresh public artifact directory."""
import base64
import json
import os
from pathlib import Path
import re
import struct
import sys
import zlib

import inventory

SCREENS = {
    "W101": ("website.spec.ts", "e2e/www/website.spec.ts"),
    "H101": ("sign-in-layout.spec.ts", "e2e/h5/sign-in-layout.spec.ts"),
    "A101": ("admin-session.spec.ts", "e2e/admin/admin-session.spec.ts"),
}
CAPTURE = ("capture.spec.ts", "e2e/h5/capture.spec.ts")
PROFILES = {"www": ["W101"], "h5": ["W101", "H101"], "admin": ["A101"], "application": list(SCREENS)}
GUEST = {"card-en", "card-zh", "capture-en", "capture-zh"}


def entries(profile):
    images = {}
    screens = [] if profile == "camera" else PROFILES["h5" if profile == "player" else profile]
    for screen in screens:
        sizes = ["1440x960-100", "800x420-125"] if screen == "A101" else [
            "390x884-100", "320x568-125", "640x320-125"]
        for lang in ("en", "zh"):
            for size in sizes:
                images[f"{screen}-{lang}-{size}"] = SCREENS[screen]
    return images


def check_png(data):
    # Playwright emits 8-bit, non-interlaced RGB or RGBA. Check the chunk CRCs
    # and bounded scanline stream, not just a plausible width and height.
    if not data.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"):
        raise ValueError("Invalid screenshot")
    width, height, depth, color, compression, filters, interlace = struct.unpack(">IIBBBBB", data[16:29])
    if not (0 < width <= 4096 and 0 < height <= 4096 and depth == 8 and color in (2, 6)
            and compression == filters == interlace == 0):
        raise ValueError("Unsupported screenshot format")
    stride = 1 + width * (3 if color == 2 else 4)
    offset = 8
    compressed = bytearray()
    while offset < len(data):
        length, tag = struct.unpack_from(">I4s", data, offset)
        end = offset + 8 + length
        if struct.unpack_from(">I", data, end)[0] != zlib.crc32(data[offset + 4:end]):
            raise ValueError("Corrupt screenshot chunk")
        if tag == b"IDAT":
            compressed.extend(data[offset + 8:end])
        if tag == b"IEND" and not length and end + 4 == len(data):
            decoder = zlib.decompressobj()
            rows = decoder.decompress(compressed, stride * height + 1)
            if decoder.eof and len(rows) == stride * height and max(rows[::stride]) <= 4:
                return width, height
            break
        offset = end + 4
    raise ValueError("Incomplete screenshot")


def image(attachment, source, allowed, output):
    name = attachment["name"]
    if attachment["contentType"] != "image/png":
        return
    size = None
    if name in allowed and source in allowed[name] and "body" in attachment:
        data = base64.b64decode(attachment["body"], validate=True)
        size = tuple(map(int, name.split("-")[2].split("x")))
        name += ".png"
    elif source in CAPTURE and re.fullmatch(
            r"(card|capture)-(en|zh)-(actual|expected|diff)\.png", name):
        path = Path(attachment["path"]).resolve(strict=True)
        if name.endswith("-expected.png"):
            expected = (Path("tests").absolute() / (source + "-snapshots")) / name.replace("-expected", "-linux")
            if path != expected:
                raise ValueError("Unexpected snapshot path")
        elif not path.is_relative_to(Path("test-results").absolute()) or path.name != name:
            raise ValueError("Unexpected comparison path")
        data = path.read_bytes()
    else:
        return
    actual_size = check_png(data)
    if size and actual_size != size:
        raise ValueError("Incorrect entry screenshot dimensions")
    (output / name).write_bytes(data)
    return name


def browser_results(raw, profile, output):
    allowed = entries(profile)
    locations = {file for file, _ in inventory.expected(profile)
                 if re.fullmatch(r"(?:[\w-]+/)*[\w-]+\.spec\.ts", file)}
    images, comparisons, failures = set(), set(), []
    for _, spec in inventory.specs(raw):
        source = spec["file"]
        for test in spec["tests"]:
            for result in test["results"]:
                if result["status"] not in ("passed", "skipped"):
                    # Never serialize error text, DOM, request URLs, titles, stdout or traces.
                    filename = source if source in locations else "unknown"
                    failures.append(f"{filename}:{int(spec['line'])}")
                if source in CAPTURE:
                    for mark in result["annotations"]:
                        if mark["type"] == "guest-snapshot" and mark.get("description") in GUEST:
                            if mark["description"] in comparisons:
                                failures.append("duplicate guest snapshot")
                            comparisons.add(mark["description"])
                for item in result["attachments"]:
                    try:
                        name = image(item, source, allowed, output)
                    except (ValueError, OSError, struct.error, zlib.error):
                        failures.append("invalid PNG")
                        continue
                    if name:
                        if name in images:
                            failures.append("duplicate screenshot")
                        images.add(name)
    stats = raw["stats"]
    counts = {key: int(stats[key]) for key in ("expected", "unexpected", "flaky", "skipped")}
    return dict(counts, failures=failures, screenshots=sorted(images), guest_matches=sorted(comparisons))


def node_counts(path):
    if not path.exists():
        return None
    return {key: int(value) for key, value in re.findall(
        r"^# (tests|pass|fail|skipped) (\d+)$", path.read_text(), re.M)}


def required_phases(profile, part):
    if part == "build":
        phases = ["Contracts and design", "Lint", "Types", "Storybook build"]
        if profile == "application":
            phases.append("Vercel API build")
        return [*phases, "Storybook examples"]
    if part == "node" and profile != "www":
        return ["Supabase and storage startup", "Node tests"]
    if part == "data" and profile != "www":
        phases = ["Supabase and storage startup"]
        if profile == "application":
            phases += ["Discovery fixtures", "Browser inventory"]
        return phases + ["Generated database types", "Queue and cutover", "Migration rehearsals", "Guest API", "Node tests"]
    suite = inventory.BROWSER_JOBS[profile].get(part)
    if suite:
        phases = []
        if suite != "www":
            phases += ["Supabase and storage startup", "API build"]
        if suite in ("www", "player"):
            phases.append("Website build")
        phases.append("Admin build" if suite == "admin" else "H5 build")
        return phases + ["Browser tests"]
    raise ValueError("Invalid job and profile")


def check_results(profile, node, browser, phases, part="all"):
    def positive(count):
        return type(count) is int and count > 0

    missing = []
    if part in ("all", "data", "node") and profile != "www" and (not node or not positive(node.get("tests")) or not positive(node.get("pass"))
                             or node["tests"] != node["pass"] or node.get("fail") != 0 or node.get("skipped") != 0):
        missing.append("Node tests")
    suite = profile if part == "all" else inventory.BROWSER_JOBS[profile].get(part)
    if suite:
        if not browser or not positive(browser["expected"]) or any(browser[k] for k in ("unexpected", "flaky", "skipped", "failures")):
            missing.append("browser tests")
        images = browser["screenshots"] if browser else []
        missing.extend(name for name in entries(suite) if name + ".png" not in images)
        if suite in ("application", "h5", "player"):
            missing.extend(sorted(GUEST.difference(browser["guest_matches"] if browser else [])))
    failed = [row["name"] for row in phases if row["exit_code"]]
    if part != "all":
        if (node is not None and part not in ("data", "node")) or (browser is not None and not suite):
            missing.append("unexpected suite")
        required = required_phases(profile, part)
        if part == "camera":
            # The existing trunk receipt binds both partitions to one browser inventory.
            required.append("Mock camera tests")
        # Startup and app builds overlap. Chromium installation also runs in parallel.
        names = [row["name"] for row in phases if row["name"] != "Chromium"]
        if profile == "www" and part == "build" and names[1:3] == ["Types", "Lint"]:
            names[1:3] = ["Lint", "Types"]
        if sorted(names) != sorted(required) or (not suite and names != required):
            missing.append("test phases or order")
        if suite and names[-1:] != ["Browser tests"]:
            missing.append("browser test order")
        return failed, missing
    data = ["Queue and cutover", "Migration rehearsals", "Guest API", "Node tests"]
    web = ["Storybook examples", "Browser tests"]
    ordered = ["Storybook build", *data, *web]
    required = ["Storybook build", *web] if profile == "www" else ordered
    if [row["name"] for row in phases if row["name"] in ordered] != required:
        missing.append("test phases or order")
    return failed, missing


def read_browser_report(path):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return None


def collect(work, output, profile, status, part="all"):
    output.mkdir()
    phases = []
    for line in (work / "phases.tsv").read_text().splitlines():
        name, seconds, code = line.split("\t")
        phases.append(dict(name=name, seconds=int(seconds), exit_code=int(code)))
    node = node_counts(work / "node.tap")
    path = work / "browser.json"
    try:
        suite = inventory.BROWSER_JOBS[profile].get(part, profile)
        if part == "camera":
            raw = inventory.camera_report(read_browser_report(work / "mock.json"), read_browser_report(path))
            if not raw["suites"]:
                raw = None
        else:
            raw = read_browser_report(path)
        browser = browser_results(raw, suite, output) if raw else None
        browser_valid = (part != "camera" and not path.exists()) or bool(raw and inventory.browser_matches(raw, suite))
    except (ValueError, TypeError, AttributeError, KeyError, OSError):
        browser, browser_valid = None, False
    failed, missing = check_results(profile, node, browser, phases, part)
    log = work / "migration.log"
    required = inventory.CASES["migration"] if profile != "www" and part in ("all", "data") else []
    migrations = [line for line in log.read_text().splitlines() if line in required] if log.exists() else []
    if migrations != required:
        missing.append("migration inventory")
    if not browser_valid:
        missing.append("browser inventory")
    if node:
        cases = work / "node.jsonl"
        try:
            rows = [json.loads(line) for line in cases.read_text().splitlines()] if cases.exists() else []
            valid = inventory.node_matches(rows, node.get("tests"), part) if part in ("all", "data", "node") else False
        except (ValueError, TypeError, KeyError, OSError):
            valid = False
        if not valid:
            missing.append("Node inventory")
    nightly = (profile == "application" and part == "all" and os.environ.get("GITHUB_ACTIONS") and
               os.environ.get("GITHUB_EVENT_NAME") in {"schedule", "workflow_dispatch"})
    if nightly:
        import verify
        plan = verify.nightly_plan()
        expected = plan["checks"]["regression"]
        actual = sorted(row["name"] for row in phases if row["name"] != "Chromium")
        if (actual != expected["phases"] or not node or not browser or
                node.get("pass") != expected["node"] or browser["expected"] != expected["browser"]):
            missing.append("nightly inventory")
    ok = not status and not failed and not missing
    report = dict(profile=profile, part=part, head=os.environ.get("HEAD_SHA"), base=os.environ.get("BASE_SHA"),
                  merge=os.environ.get("GITHUB_SHA"), run=os.environ.get("GITHUB_RUN_ID"),
                  passed=ok, exit_code=status, phases=phases, node=node, browser=browser,
                  missing=missing, migrations=migrations, manual=["visual review", "new baseline approval", "production UAT"])
    if part != "all" and ok and os.environ.get("GITHUB_OUTPUT"):
        report["receipt"] = identity(execution(candidate(), profile), part)
    if nightly:
        report["verification"] = plan
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as stream:
            print(verify.summary(plan), file=stream)
    (output / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    publish(report, output, failed)
    return ok


def candidate():
    pull = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())["pull_request"]
    if type(pull["number"]) is not int or pull["number"] < 1:
        raise ValueError("Missing PR identity")
    return dict(repository=os.environ["GITHUB_REPOSITORY"], pr=pull["number"],
                parent=pull["base"]["sha"], head=os.environ["HEAD_SHA"], base=os.environ["BASE_SHA"],
                merge=os.environ["GITHUB_SHA"])


def checks(profile, cases=inventory.CASES):
    if profile in ("docs", "offline"):
        return {}
    parts = ["build", *inventory.BROWSER_JOBS[profile]]
    if profile != "www":
        parts.extend(("data", "node"))
    jobs = {}
    for part in parts:
        job = inventory.manifest(profile, part, cases)
        job["phases"] = required_phases(profile, part)
        if part in inventory.BROWSER_JOBS[profile]:
            suite = job["suite"]
            job["screens"] = sorted(entries(suite))
            job["guest"] = sorted(GUEST) if suite == "player" else []
        jobs[part] = job
    return jobs


def execution(target, profile, cases=inventory.CASES, *, nightly=False):
    jobs = checks(profile, cases)
    if nightly:
        jobs = {"regression": dict(
            phases=sorted({phase for job in jobs.values() for phase in job["phases"]}),
            node=inventory.expected("node", cases).total(),
            browser=inventory.expected(profile, cases).total(),
            screens=sorted(entries(profile)), migrations=cases["migration"],
            cases=inventory.digest(cases),
        )}
    plan = dict(version=2, candidate=target, required=profile, checks=jobs)
    return dict(plan, id=inventory.digest(plan))


def identity(plan, part):
    return dict(**plan["candidate"], profile=plan["required"], part=part, plan=plan["id"],
                run=os.environ["GITHUB_RUN_ID"], attempt=os.environ["GITHUB_RUN_ATTEMPT"],
                inventory=plan["checks"][part])


def publish(report, output, failed):
    node, browser = report["node"], report["browser"]
    summary = [f"### Application evidence · {report['profile']} · {'PASS' if report['passed'] else 'FAIL'}",
               f"Node passed: {node.get('pass', 0) if node else 'not run'} · "
               f"Browser expected: {browser['expected'] if browser else 'not run'} · "
               f"PNG files: {len(browser['screenshots']) if browser else 0} · Guest snapshots matched: "
               f"{len(browser['guest_matches']) if browser else 0}"]
    for title, items in [("Failed phases", failed), ("Browser failures", browser["failures"] if browser else []),
                         ("Incomplete checks", report["missing"])]:
        if items:
            summary.append(f"**{title}** " + ", ".join(items))
    summary.append("Visual review, approval of new baselines and production UAT remain separate.")
    text = "\n\n".join(summary)
    print(text)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as stream:
            print("\n" + text, file=stream)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as stream:
            if report["passed"] and report["part"] != "all":
                print("receipt=" + json.dumps(report["receipt"]), file=stream)
            print(f"evidence={summary[1]}", file=stream)
            print("files<<END", output / "report.json", sep="\n", file=stream)
            for name in browser["screenshots"] if browser else []:
                print(output / name, file=stream)
            print("END", file=stream)


if __name__ == "__main__":
    sys.exit(0 if collect(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], int(sys.argv[4]), *sys.argv[5:]) else 1)
