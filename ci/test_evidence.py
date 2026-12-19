"""Exercise public report boundaries without a browser or live credentials."""
import base64
from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import struct
import tempfile
import unittest
import zlib
from unittest.mock import patch

import evidence
import inventory


def png(width, height):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    pixels = zlib.compress(bytes((1 + 3 * width) * height))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", pixels) + chunk(b"IEND", b"")


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(redirect_stdout(io.StringIO()))
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / "public"
        self.data = self.root / "browser.json"
        self.phases = self.root / "phases.tsv"
        self.phases.write_text("Storybook build\t1\t0\nStorybook examples\t1\t0\nBrowser tests\t4\t0\n")
        self.result = dict(status="passed", stdout=["session=private"], annotations=[],
                           attachments=[dict(name="trace", contentType="application/zip", body="private")])
        self.enterContext(patch.dict(inventory.CASES, www={"e2e/www/website.spec.ts": ["group › private"]}))
        self.spec = dict(file="e2e/www/website.spec.ts", line=23, title="private",
                         tests=[dict(projectName="", expectedStatus="passed", results=[self.result])])
        self.raw = dict(stats=dict(expected=1, unexpected=0, flaky=0, skipped=0),
                        suites=[dict(suites=[dict(title="group", specs=[self.spec])])])
        for name in evidence.entries("www"):
            width, height = map(int, name.split("-")[2].split("x"))
            data = png(width, height)
            self.result["attachments"].append(dict(name=name, contentType="image/png",
                                                   body=base64.b64encode(data).decode()))

    def collect(self, success, status=0):
        self.data.write_text(json.dumps(self.raw))
        with patch.dict(os.environ, {"HEAD_SHA": "a" * 40, "GITHUB_OUTPUT": str(self.root / "outputs")},
                        clear=True):
            self.assertEqual(evidence.collect(self.root, self.out, "www", status), success)
        text = (self.out / "report.json").read_text()
        self.assertNotIn("private", text)
        self.assertNotIn("private", (self.root / "outputs").read_text())
        self.assertEqual(json.loads(text)["passed"], success)
        return json.loads(text)

    def test_missing_case_with_all_screenshots_and_green_stats_blocks_report(self):
        inventory.CASES["www"]["e2e/www/website.spec.ts"].append("missing case")
        self.assertIn("browser inventory", self.collect(False)["missing"])

    def test_website_only_exports_expected_images(self):
        self.result["attachments"].append(dict(name="private", contentType="image/png", body="private"))
        report = self.collect(True)
        self.assertIsNone(report["node"])
        self.assertEqual(len(report["browser"]["screenshots"]), 6)
        self.assertEqual(len(list(self.out.iterdir())), 7)
        self.assertEqual(report["head"], "a" * 40)
        paths = (self.root / "outputs").read_text().split("files<<END\n")[1].split("END")[0]
        self.assertEqual(set(paths.splitlines()), {str(p) for p in self.out.iterdir()})

    def test_truncated_entry_fails_without_uploading_it(self):
        item = self.result["attachments"][-1]
        item["body"] = base64.b64encode(base64.b64decode(item["body"])[:24]).decode()
        self.assertIn(item["name"], self.collect(False)["missing"])
        self.assertFalse((self.out / (item["name"] + ".png")).exists())
        self.assertNotIn(item["name"], (self.root / "outputs").read_text())

    def test_occupied_directory_cannot_authorize_upload(self):
        self.out.mkdir()
        (self.out / "private.png").write_text("private")
        with self.assertRaises(FileExistsError):
            self.collect(False)
        self.assertFalse((self.root / "outputs").exists())

    def test_failed_guest_test_preserves_first_successful_comparison(self):
        self.result.update(status="failed", attachments=[], annotations=[
            {"type": "guest-snapshot", "description": "capture-zh"}])
        self.spec["file"] = "e2e/h5/capture.spec.ts"
        report = evidence.browser_results(self.raw, "application", self.out)
        self.assertEqual(report["guest_matches"], ["capture-zh"])
        self.assertEqual(report["failures"], ["e2e/h5/capture.spec.ts:23"])

    def test_duplicate_attachment_and_guest_marker_fail(self):
        self.result["attachments"].append(self.result["attachments"][-1])
        self.assertIn("duplicate screenshot", self.collect(False)["browser"]["failures"])
        self.spec["file"] = "e2e/h5/capture.spec.ts"
        self.result.update(attachments=[], annotations=[dict(type="guest-snapshot", description="card-en")] * 2)
        self.assertIn("duplicate guest snapshot", evidence.browser_results(self.raw, "h5", self.out)["failures"])

    @patch.dict(os.environ, GITHUB_ACTIONS="true", GITHUB_EVENT_NAME="schedule")
    def test_broken_browser_json_retains_safe_failure(self):
        self.data.write_text('{"private"')
        self.assertFalse(evidence.collect(self.root, self.out, "www", 1))
        report = (self.out / "report.json").read_text()
        self.assertNotIn("private", report)
        self.assertIn("browser inventory", json.loads(report)["missing"])

    def test_absent_attachment_blocks_green_run(self):
        removed = self.result["attachments"].pop()
        self.assertIn(removed["name"], self.collect(False)["missing"])

    def test_failed_test_reports_location_without_error_or_trace(self):
        self.result.update(status="failed", errors=["private"])
        self.raw["stats"].update(expected=0, unexpected=1)
        self.phases.write_text("Browser tests\t2\t17\n")
        report = self.collect(False, 17)
        self.assertEqual(report["exit_code"], 17)
        self.assertEqual(report["browser"]["failures"], ["e2e/www/website.spec.ts:23"])

    def test_partial_camera_reports_retain_safe_failures_but_cannot_pass(self):
        self.spec.update(file="e2e/h5/camera/scan.spec.ts")

        def write(path, mocked, passed):
            self.spec.update(tags=["mock"] if mocked else [])
            self.result.update(status="passed" if passed else "failed", errors=["private"], attachments=[])
            self.raw["stats"].update(expected=int(passed), unexpected=int(not passed))
            path.write_text(json.dumps(self.raw))

        mock = self.root / "mock.json"
        for mode in ("mock failed", "live failed", "missing mock", "corrupt live"):
            with self.subTest(mode=mode):
                write(mock, True, mode == "live failed")
                write(self.data, False, False)
                if mode == "missing mock":
                    mock.unlink()
                elif mode == "mock failed":
                    self.data.unlink()
                elif mode == "corrupt live":
                    self.data.write_text('{"private"')
                out = self.root / mode
                self.assertFalse(evidence.collect(self.root, out, "h5", 0, "camera"))
                text = (out / "report.json").read_text()
                self.assertNotIn("private", text)
                report = json.loads(text)
                self.assertIn("browser inventory", report["missing"])
                self.assertEqual(report["browser"]["unexpected"], 1)
                self.assertEqual(report["browser"]["failures"], ["e2e/h5/camera/scan.spec.ts:23"])

    def test_skipped_tests_block_success(self):
        self.raw["stats"]["skipped"] = 1
        self.assertIn("browser tests", self.collect(False)["missing"])

    def test_early_failure_reports_missing_suites(self):
        self.phases.write_text("Types\t5\t2\n")
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(evidence.collect(self.root, self.out, "application", 2))
        report = json.loads((self.out / "report.json").read_text())
        self.assertIsNone(report["browser"])
        self.assertIn("card-en", report["missing"])
        self.assertIn("Node tests", report["missing"])

    def test_comparison_cannot_read_files_outside_test_results(self):
        private = self.root / "capture-zh-diff.png"
        private.write_bytes(b"private")
        with self.assertRaises(ValueError):
            evidence.image(dict(name=private.name, path=str(private), contentType="image/png"),
                           "e2e/h5/capture.spec.ts", {}, self.out)

    def test_omissions_in_upgrade_checks_and_guest_snapshots_block_full_run(self):
        phases = [dict(name=name, exit_code=0) for name in
                  ("Storybook build", "Queue and cutover", "Migration rehearsals", "Guest API",
                   "Node tests", "Storybook examples", "Browser tests")]
        node = {"tests": 1, "pass": 1, "fail": 0, "skipped": 0}
        browser = dict(expected=1, unexpected=0, skipped=0, flaky=0, failures=[],
                       guest_matches=["capture-en", "capture-zh", "card-en", "card-zh"],
                       screenshots=[name + ".png" for name in evidence.entries("application")])

        def missing(rows):
            return evidence.check_results("application", node, browser, rows)[1]

        self.assertEqual(missing(phases), [])
        for phase in phases:
            self.assertTrue(missing([row for row in phases if row != phase]), phase)
        self.assertTrue(missing(phases[::-1]))
        browser["guest_matches"].remove("card-zh")
        self.assertIn("card-zh", missing(phases))

    def test_nested_evidence_requires_the_exact_owner_path(self):
        self.out.mkdir()
        item = self.result["attachments"][-1]
        for other in ("website.spec.ts", "e2e/admin/website.spec.ts", "e2e/www/other/website.spec.ts", "../website.spec.ts"):
            self.assertIsNone(evidence.image(item, other, evidence.entries("www"), self.out))
        self.assertEqual(evidence.image(item, "e2e/www/website.spec.ts", evidence.entries("www"), self.out),
                         item["name"] + ".png")
        self.result.update(attachments=[], annotations=[dict(type="guest-snapshot", description="card-en")])
        for source, expected in [("capture.spec.ts", []), ("e2e/admin/capture.spec.ts", []),
                                 ("e2e/h5/capture.spec.ts", ["card-en"])]:
            self.spec["file"] = source
            self.assertEqual(evidence.browser_results(self.raw, "h5", self.out)["guest_matches"], expected)

    def test_entry_names_cover_each_language_size_and_profile(self):
        mobile = ["390x884-100", "320x568-125", "640x320-125"]
        desktop = ["1440x960-100", "800x420-125"]
        for profile, screens in [("www", ["W101"]), ("admin", ["A101"]),
                                 ("h5", ["W101", "H101"]), ("application", ["W101", "H101", "A101"])]:
            names = {f"{screen}-{lang}-{size}" for lang in ("zh", "en") for screen in screens
                     for size in (desktop if screen == "A101" else mobile)}
            self.assertEqual(set(evidence.entries(profile)), names)

    def test_missing_node_case_report_blocks_green_tap(self):
        (self.root / "node.tap").write_text("# tests 1\n# pass 1\n# fail 0\n# skipped 0\n")
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(evidence.collect(self.root, self.out, "application", 0))
        self.assertIn("Node inventory", json.loads((self.out / "report.json").read_text())["missing"])

    def test_each_migration_rehearsal_needs_its_own_result(self):
        self.phases.write_text("Migration rehearsals\t1\t0\n")
        for completed in (["clean-install"], ["guest-upgrade"], ["clean-install", "guest-upgrade"]):
            output = self.root / completed[-1] / str(len(completed))
            output.parent.mkdir(exist_ok=True)
            (self.root / "migration.log").write_text("\n".join(["private", *completed]))
            with patch.dict(os.environ, {}, clear=True):
                evidence.collect(self.root, output, "application", 0)
            report = json.loads((output / "report.json").read_text())
            self.assertEqual(report["migrations"], completed)
            self.assertEqual("migration inventory" in report["missing"], len(completed) < 2)

    def test_nested_failure_locations_only_publish_reviewed_paths(self):
        self.result.update(status="failed", attachments=[])
        source = "e2e/admin/website.spec.ts"
        inventory.CASES["admin"] = {source: ["test"]}
        for file, public in [(source, source), ("e2e/admin/private.spec.ts", "unknown")]:
            self.spec["file"] = file
            report = evidence.browser_results(self.raw, "admin", self.out)
            self.assertEqual(report["failures"], [f"{public}:23"])


class PartTests(unittest.TestCase):
    def test_only_website_lint_and_types_can_finish_in_either_order(self):
        def check(profile, order):
            rows = [dict(name=name, exit_code=0) for name in order]
            return evidence.check_results(profile, None, None, rows, "build")

        for profile in evidence.PROFILES:
            order = evidence.required_phases(profile, "build")
            order[1], order[2] = order[2], order[1]
            self.assertEqual(check(profile, order) == ([], []), profile == "www")
            for pair in [(0, 1), (2, 3), (3, 4)]:
                with self.subTest(profile=profile, pair=pair):
                    wrong = order.copy()
                    a, b = pair
                    wrong[a], wrong[b] = wrong[b], wrong[a]
                    self.assertTrue(check(profile, wrong)[1])

    def test_each_phase_required_once_and_terminal_failure_blocks(self):
        for profile in evidence.PROFILES:
            for part in ("build", "data", "node", *inventory.BROWSER_JOBS[profile]):
                if part in ("data", "node") and profile == "www":
                    continue
                with self.subTest(profile=profile, part=part):
                    def check(phases):
                        node = {"tests": 1, "pass": 1, "skipped": 0, "fail": 0} if part in ("data", "node") else None
                        browser = None
                        suite = inventory.BROWSER_JOBS[profile].get(part)
                        if suite:
                            browser = dict(expected=1, unexpected=0, skipped=0, flaky=0, failures=[],
                                           screenshots=[n + ".png" for n in evidence.entries(suite)],
                                           guest_matches=sorted(evidence.GUEST))
                        return evidence.check_results(profile, node, browser, phases, part)

                    rows = [dict(name=n, exit_code=0) for n in evidence.required_phases(profile, part)]
                    if part == "camera":
                        rows.insert(-1, dict(name="Mock camera tests", exit_code=0))
                    self.assertEqual(check(rows), ([], []))
                    for i in range(len(rows)):
                        self.assertTrue(check(rows[:i] + rows[i+1:])[1])
                        self.assertTrue(check(rows + [rows[i]])[1])
                    rows[-1]["exit_code"] = 1
                    self.assertTrue(check(rows)[0])

    def test_partition_has_disjoint_suites(self):
        self.assertEqual(evidence.required_phases("application", "data"), [
            "Supabase and storage startup", "Discovery fixtures", "Browser inventory", "Generated database types",
            "Queue and cutover", "Migration rehearsals", "Guest API", "Node tests"])
        for node, browser in (({}, None), (None, {})):
            self.assertIn("unexpected suite", evidence.check_results("www", node, browser, [], "build")[1])

    def test_receipt_requires_validated_build(self):
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            output = work / "output"
            phases = evidence.required_phases("application", "build")
            event = work / "event"
            event.write_text(json.dumps(dict(pull_request=dict(number=1, base=dict(sha="B")))))
            with patch.dict(os.environ, GITHUB_OUTPUT=str(output), BASE_SHA="B", HEAD_SHA="H",
                            GITHUB_SHA="M", GITHUB_RUN_ID="123", GITHUB_RUN_ATTEMPT="1",
                            GITHUB_REPOSITORY="example/project", GITHUB_EVENT_PATH=str(event)), redirect_stdout(io.StringIO()):
                for expected in (False, True):
                    names = phases if expected else phases[:-1]
                    (work / "phases.tsv").write_text("".join(f"{name}\t1\t0\n" for name in names))
                    self.assertEqual(evidence.collect(work, work / str(expected), "application", 0, "build"), expected)
                    lines = [line for line in output.read_text().splitlines() if line.startswith("receipt=")]
                    self.assertEqual(len(lines), int(expected))
                receipt = json.loads(lines[0].split("=", 1)[1])
                self.assertEqual(receipt, json.loads((work / "True/report.json").read_text())["receipt"])
                self.assertEqual(receipt["inventory"]["phases"], phases)
                self.assertEqual((receipt["pr"], receipt["attempt"], receipt["parent"]), (1, "1", "B"))
