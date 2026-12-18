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

            def run():
                return subprocess.run([sys.executable, "-B", "ci/baseline_tests.py"],
                                      env=dict(os.environ, GITHUB_OUTPUT=str(output)), cwd=root,
                                      text=True, capture_output=True)

            result = run()
            self.assertEqual(result.returncode, 0, result.stderr)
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
