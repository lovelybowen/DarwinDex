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
            ("examples/package-lock.json\0docs/notes.md\0", ["application"]),
            ("examples/example.py\0apps/h5/app/page.tsx\0", ["application"]),
            ("docs/a.md\0apps/www/app/foo.tsx\0apps/www/public/a.png\0", ["www"]),
            ("apps/admin/app/views/x.ts\0", ["admin"]),
            ("apps/h5/public/a.png\0apps/admin/app/x.ts\0", ["application"]),
            ("apps/www/app/old.tsx\0apps/h5/app/new.tsx\0", ["application"]),
            ("apps/www/app/x.ts\0apps/api/src/index.ts\0", ["application"]),
            ("apps/www/app/x.ts\0tests/website.spec.ts\0", ["application"]),
            ("apps/admin/app/x.ts\0packages/design/tokens.css\0", ["application"]),
            ("apps/www/app/x.ts\0apps/www/next.config.mjs\0", ["application"]),
            ("apps/h5/app/FieldPixel.otf\0", ["h5"]),
            ("apps/h5/app/VT323-Regular.ttf\0", ["h5"]),
            ("packages/design/fonts/FieldPixel.otf\0", ["application"]),
            ("packages/design/fonts/VT323-Regular.ttf\0", ["application"]),
            ("apps/admin/app/layout.tsx\0packages/design/fonts/latin.css\0", ["application"]),
            ("apps/www/app/FieldPixel.otf\0", ["www"]),
            ("apps/h5/app/package.json\0", ["application"]),
            ("apps/www/app/example.test.ts\0", ["application"]),
            ("apps/h5/app/login.spec.ts\0", ["application"]),
            ("apps/admin/app/__tests__/example.ts\0", ["application"]),
            ("apps/admin/app/other.config.ts\0", ["application"]),
            ("apps/h5/public/custom.unknown\0", ["application"]),
            ("apps/admin/public/a.png\0package-lock.json\0", ["application"]),
            ("apps/h5/app/a.ts\0apps/h5/app/b.ts", ["application"]),
            ("apps/www/app/foo.ts\0\0", ["application"]),
            ("tools/storybook/.storybook/main.ts\0", ["application"]),
            ("tools/storybook/stories/admin.stories.tsx\0", ["application"]),
            ("packages/ui/button.tsx\0", ["application"]),
            ("ci/architecture-exceptions.json\0", ["application"]),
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

    def test_focused_scopes_require_application_success(self):
        for app in ("www", "h5", "admin"):
            needs = {
                "baseline": {"result": "success", "outputs": {"scope": json.dumps([app])}},
                "dependencies": {"result": "success"},
                "application": {"result": "success"},
            }
            self.assertEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)
            for result in ("skipped", "failure", "cancelled"):
                needs["application"]["result"] = result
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
        for scope in (None, "", "null", "{}", '["unknown"]', '["www","h5"]'):
            needs = {
                "dependencies": {"result": "success"},
                "baseline": {"result": "success", "outputs": {"scope": scope}},
                "application": {"result": "skipped"},
            }
            self.assertNotEqual(verify("report", stdin=json.dumps(needs)).returncode, 0)
