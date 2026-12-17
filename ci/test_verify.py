"""Public contract used by the PR workflow. Run from the repository root."""
import json
import subprocess
import sys
import unittest


def verify(*args, stdin=""):
    return subprocess.run([sys.executable, "ci/verify.py", *args],
                          input=stdin, text=True, capture_output=True)


class VerificationTests(unittest.TestCase):
    def test_scope(self):
        for paths, expected in [
            ("docs/README.md\0", []),
            ("README.md\0AGENTS.md\0GLOSSARY.md\0", []),
            ("poc/ai-cards/example.mjs\0poc/card-detail/index.html\0", []),
            ("poc/experiment/package-lock.json\0docs/notes.md\0", []),
            ("poc/card-detail/fonts/file.ttf\0poc/card-detail/art/01D.png\0", []),
            ("poc/example.py\0apps/h5/app/page.tsx\0", ["application"]),
            ("packages/contracts/player.json\0supabase/config.toml\0", ["application"]),
            ("tests/fixtures/01D.png\0", ["application"]),
            ("", ["application"]),
            ("docs/README.md", ["application"]),
            ("docs/README.md\0ci/verify.py\0", ["application"]),
            ("docs/README.md\0package-lock.json\0", ["application"]),
            ("DESIGN.md\0", ["application"]),
            ("apps/www/old.tsx\0docs/new.md\0", ["application"]),
            ("docs/new.md\0supabase/migrations/removed.sql\0", ["application"]),
            (".github/workflows/pr-metadata.yml\0", ["application"]),
            ("unknown\0", ["application"]),
        ]:
            with self.subTest(paths=paths):
                result = verify("scope", stdin=paths)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(json.loads(result.stdout), expected)

    def test_only_unselected_application_can_be_skipped(self):
        needs = {
            "dependencies": {"result": "success"},
            "baseline": {"result": "success", "outputs": {"scope": "[]"}},
            "application": {"result": "skipped"},
        }
        self.assertEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)
        needs["baseline"]["result"] = "skipped"
        self.assertNotEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)

    def test_report_requires_each_selected_result(self):
        needs = {
            "dependencies": {"result": "success"},
            "baseline": {"result": "success", "outputs": {"scope": '["application"]'}},
            "application": {"result": "success"},
        }
        self.assertEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)
        for job in needs:
            for result in ("failure", "cancelled", None, "skipped"):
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
                "dependencies": {"result": "success"},
                "baseline": {"result": "success", "outputs": {"scope": scope}},
                "application": {"result": "skipped"},
            }
            self.assertNotEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)
