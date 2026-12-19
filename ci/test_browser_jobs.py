"""Check isolated browser jobs against the original complete browser inventory."""
import unittest
from unittest.mock import patch

import evidence
import inventory


class BrowserJobTests(unittest.TestCase):
    def test_partitions_cover_each_case_and_screenshot_once(self):
        for profile, jobs in inventory.BROWSER_JOBS.items():
            cases = inventory.expected(profile)
            screenshots = set(evidence.entries(profile))
            for part, suite in jobs.items():
                with self.subTest(profile=profile, part=part):
                    subset = inventory.expected(suite)
                    self.assertGreater(subset.total(), 0)
                    self.assertTrue(subset <= cases)
                    cases.subtract(subset)
                    images = set(evidence.entries(suite))
                    self.assertTrue(images <= screenshots)
                    screenshots -= images
            self.assertFalse(+cases)
            self.assertFalse(screenshots)

    def test_a_case_cannot_move_between_jobs_or_be_skipped(self):
        for suite in (*inventory.BROWSER_JOBS, "camera", "player"):
            with self.subTest(suite=suite):
                specs = [dict(file=file, title=title, tests=[
                    dict(projectName="", expectedStatus="passed", results=[dict(status="passed")])])
                    for file, title in inventory.expected(suite).elements()]
                raw = dict(suites=[dict(specs=specs)], stats=dict(expected=len(specs)))
                self.assertTrue(inventory.browser_matches(raw, suite))
                specs[-1]["tests"][0]["results"] = [dict(status="skipped")]
                self.assertFalse(inventory.browser_matches(raw, suite))
                specs[-1] = specs[0]
                self.assertFalse(inventory.browser_matches(raw, suite))
                specs.pop()
                self.assertFalse(inventory.browser_matches(raw, suite, listing=True))

    def test_player_still_requires_guest_and_management_still_requires_desktop(self):
        for part in ("browser", "management", "camera"):
            suite = inventory.BROWSER_JOBS["application"][part]
            phases = [dict(name=n, exit_code=0) for n in evidence.required_phases("application", part)]
            if part == "camera":
                phases.insert(-1, dict(name="Mock camera tests", exit_code=0))
            browser = dict(expected=1, unexpected=0, flaky=0, skipped=0, failures=[],
                           screenshots=[n + ".png" for n in evidence.entries(suite)],
                           guest_matches=sorted(evidence.GUEST) if part == "browser" else [])

            def check():
                return evidence.check_results("application", None, browser, phases, part)

            self.assertEqual(check(), ([], []))
            if part == "browser":
                self.assertIn(browser["guest_matches"].pop(), check()[1])
            if part == "management":
                self.assertIn(browser["screenshots"].pop()[:-4], check()[1])
            if part == "camera":
                self.assertEqual(browser["screenshots"], [])
                self.assertTrue(evidence.check_results("application", None, None, phases, part)[1])

    def test_camera_reports_must_be_disjoint_complete_and_successful(self):
        def report(mocked, title):
            test = dict(projectName="", expectedStatus="passed", results=[dict(status="passed")])
            spec = dict(file="e2e/h5/camera/scan.spec.ts", title=title, tags=["mock"] if mocked else [], tests=[test])
            return dict(suites=[dict(specs=[spec])], stats=dict(expected=1, unexpected=0, skipped=0, flaky=0))

        with patch.dict(inventory.CASES, h5={"e2e/h5/camera/scan.spec.ts": ["offline", "integration"]}):
            mock = report(True, "offline")
            live = report(False, "integration")
            self.assertTrue(inventory.browser_matches(inventory.camera_report(mock, live), "camera"))
            duplicate = report(False, "offline")
            self.assertFalse(inventory.browser_matches(inventory.camera_report(mock, duplicate), "camera"))
            for bad in (dict(live, errors=[{}]), dict(live, suites=[]), mock):
                self.assertFalse(inventory.browser_matches(inventory.camera_report(mock, bad), "camera"))
            live["suites"][0]["specs"][0]["tests"][0]["results"][0]["status"] = "skipped"
            self.assertFalse(inventory.browser_matches(inventory.camera_report(mock, live), "camera"))
