"""Public contract used by the PR workflow. Run from the repository root."""
import json
import subprocess
import sys
import unittest


def verify(*args, stdin=""):
    return subprocess.run([sys.executable, "ci/verify.py", *args],
                          input=stdin, text=True, capture_output=True)


class VerificationTests(unittest.TestCase):
    def test_scope_union(self):
        result = verify("scope", stdin="catalog/cat.json\0poc/card-detail/index.html\0")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), ["catalog", "prototype"])

    def test_docs_and_fallback(self):
        for paths, expected in [
            ("docs/README.md\0", []),
            ("docs/clock.md\0", []),
            ("poc/npm-shrinkwrap.json\0", ["application", "catalog", "prototype"]),
            ("apps/h5/app/page.tsx\0", ["application"]),
            ("packages/contracts/player.json\0supabase/config.toml\0", ["application"]),
            ("poc/card-detail/fonts/FieldPixel.otf\0", ["application", "prototype"]),
            ("catalog/cat.json\0", ["catalog"]),
            ("poc/card-detail/art/01D.png\0", ["application", "prototype"]),
            ("", ["application", "catalog", "prototype"]),
            ("docs/README.md", ["application", "catalog", "prototype"]),
            ("docs/README.md\0ci/verify.py\0", ["application", "catalog", "prototype"]),
            ("docs/README.md\0pnpm-lock.yaml\0", ["application", "catalog", "prototype"]),
            ("DESIGN.md\0", ["application", "catalog", "prototype"]),
            ("unknown\0", ["application", "catalog", "prototype"]),
        ]:
            with self.subTest(paths=paths):
                self.assertEqual(json.loads(verify("scope", stdin=paths).stdout), expected)

    def test_report_requires_each_selected_result(self):
        needs = {
            "baseline": {"result": "success", "outputs": {"scope": '["application", "catalog"]'}},
            "application": {"result": "success"},
            "catalog": {"result": "success"},
            "prototype": {"result": "skipped"},
        }
        self.assertEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)
        for job in needs:
            for result in ("failure", "cancelled", None, "skipped"):
                if job == "prototype" and result == "skipped":
                    continue
                with self.subTest(job=job, result=result):
                    changed = needs.copy()
                    if result is None:
                        del changed[job]
                    else:
                        changed[job] = {**changed[job], "result": result}
                    check = verify("report", stdin=json.dumps(changed))
                    self.assertNotEqual(check.returncode, 0)
                    self.assertIn(job, check.stdout + check.stderr)

    def test_invalid_scope_cannot_authorize_skips(self):
        for scope in (None, "", "null", "{}", '["unknown"]'):
            needs = {
                "baseline": {"result": "success", "outputs": {"scope": scope}},
                "application": {"result": "skipped"},
                "catalog": {"result": "skipped"},
                "prototype": {"result": "skipped"},
            }
            self.assertNotEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)
