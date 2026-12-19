import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


class BaselineTests(unittest.TestCase):
    def test_discovery_runs_each_offline_case_once_and_preserves_other_failures(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "ci").mkdir()
            for script in ("verify.py", "baseline_tests.py"):
                shutil.copy(Path("ci") / script, root / "ci")
            output = root / "output"
            passing = """import unittest
class Checks(unittest.TestCase):
    def test_first(self):
        self.assertTrue(True)
    def test_second(self):
        self.assertTrue(True)
"""
            for module in ("test_timing", "test_cycle", "test_delivery", "test_issue_queue", "test_other"):
                (root / f"ci/{module}.py").write_text(passing)

            def run(**extra):
                return subprocess.run([sys.executable, "-B", "ci/baseline_tests.py"],
                                      env={**os.environ, "BASE_SHA": "", "GITHUB_OUTPUT": str(output), **extra}, cwd=root,
                                      text=True, capture_output=True)

            (root / "ci/test_other.py").write_text(
                "import os\nassert 'GITHUB_OUTPUT' not in os.environ and 'GITHUB_STEP_SUMMARY' not in os.environ\n"
                + passing)
            result = run(GITHUB_STEP_SUMMARY=str(root / "test-summary"))
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("test_timing (2)", (root / "test-summary").read_text())
            self.assertEqual(output.read_text(), "baseline_tests=10\n")
            path = root / "ci/test_delivery.py"
            for bad in (
                passing.replace("self.assertTrue(True)", 'self.skipTest("disabled")'),
                passing + "\ndef load_tests(loader, tests, pattern): return unittest.TestSuite()",
                passing + """
def load_tests(loader, tests, pattern):
    return unittest.TestSuite([Checks("test_first"), Checks("test_first")])
""",
                passing.replace("test_second", "test_first"),
                "",
            ):
                with self.subTest(bad=bad):
                    path.write_text(bad)
                    self.assertNotEqual(run().returncode, 0)
            path.write_text(passing)
            (root / "ci/test_other.py").write_text(passing.replace("True)", "False)"))
            self.assertNotEqual(run().returncode, 0)
            self.assertEqual(output.read_text(), "baseline_tests=10\n")
            (root / "ci/test_other.py").write_text(passing)
            for args in (["init", "-q"], ["add", "ci"], ["commit", "-qm", "original"]):
                subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                                "-c", "commit.gpgsign=false", *args], cwd=root, check=True)
            path.write_text(passing.split("    def test_second")[0])
            summary = root / "summary"
            result = run(BASE_SHA="HEAD", GITHUB_STEP_SUMMARY=str(summary))
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("test_delivery.Checks.test_second", summary.read_text())
            self.assertNotIn("test_first", summary.read_text())
