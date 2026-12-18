import unittest

from local_scope import tier
import verify


class LocalScopeTests(unittest.TestCase):
    def test_known_changes_leave_full_integration_to_ci(self):
        for paths, local in [
            (["docs/intro.md", ".agents/skills/issue-queue/references/execution.md"], "baseline"),
            (["ci/timing.py", "ci/test_timing.py"], "baseline"),
            (["ci/test_delivery.py", "README.md"], "baseline"),
            (["apps/www/app/page.tsx", "apps/h5/app/view.tsx"], "static"),
            (["packages/ui/action.module.css", "apps/admin/app/button.css"], "static"),
            (["ci/issue_queue.py", "apps/www/app/nav.css"], "static"),
        ]:
            with self.subTest(paths=paths):
                self.assertEqual(verify.profile_for(paths), "application")
                self.assertEqual(tier(dict.fromkeys(paths)), local)

    def test_gate_and_unknown_changes_keep_full_protection(self):
        for path in ("ci/verify.py", "ci/test-cases.json", "ci/evidence.py", "ci/local_scope.py",
                     ".github/workflows/verification.yml", ".agents/skills/issue-queue/run.sh",
                     "packages/ui/package.json", "apps/api/src/index.ts", "tests/fixtures.ts",
                     "supabase/migrations/a.sql", "DESIGN.md", "docs/package-lock.json"):
            with self.subTest(path=path):
                self.assertEqual(tier({"ci/timing.py": None, path: None}), "full")
        self.assertEqual(tier({}), "full")

    def test_risk_and_irregular_files_override_otherwise_eligible_paths(self):
        for path, mode in [("apps/h5/app/page.tsx", "100644"), ("apps/admin/app/page.tsx", "100644"),
                           ("apps/h5/app/dex-reader.tsx", "100644"), ("docs/x.md", "120000"),
                           ("docs/x.md", "000000"), ("docs/settings.py", "100644")]:
            with self.subTest(path=path):
                status = "D" if mode == "000000" else "M"
                raw = f":100644 {mode} {'a'*40} {'b'*40} {status}\0{path}\0"
                changes = verify.change_set(raw.encode())
                self.assertTrue(changes[path])
                self.assertEqual(tier(changes), "full")
