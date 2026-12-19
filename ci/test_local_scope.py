import unittest

from local_scope import tier
import verify


class LocalScopeTests(unittest.TestCase):
    def test_known_changes_leave_full_integration_to_ci(self):
        for paths, local in [
            (["docs/intro.md", "ci/issue_queue.py"], "baseline"),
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
                     ".github/workflows/verification.yml", ".agents/skills/example/SKILL.md",
                     "packages/ui/package.json", "apps/api/src/build.config.ts", "tests/fixtures/services.ts", "tests/fixtures/bucket.ts",
                     "supabase/migrations/a.sql", "supabase/config.toml", "DESIGN.md", "docs/package-lock.json"):
            with self.subTest(path=path):
                self.assertEqual(tier({"ci/timing.py": None, path: None}), "full")
        self.assertEqual(tier({}), "full")

    def test_business_risk_requires_remote_full_and_local_static(self):
        for path in ["apps/api/src/login.ts", "apps/h5/app/page.tsx", "apps/admin/app/page.tsx",
                     "apps/h5/app/_features/profile-data/index.ts", "apps/h5/app/_features/profile/profile-client.ts",
                     "apps/h5/app/_features/dex/dex-reader.tsx", "packages/contracts/player.json",
                     "tests/api/scans/recovery.test.ts", "apps/api/src/database.types.ts", "supabase/migrations/20261217006800_growth_summary.sql"]:
            with self.subTest(path=path):
                raw = f":100644 100644 {'a'*40} {'b'*40} M\0{path}\0"
                changes = verify.change_set(raw.encode())
                self.assertEqual(verify.selection(changes, False)["required"], "application")
                self.assertEqual(tier(changes), "static")
                self.assertEqual(tier({**changes, "ci/verify.py": None}), "full")
                self.assertEqual(tier({path: "unmapped risk"}), "full")

    def test_irregular_files_override_otherwise_eligible_paths(self):
        for path, mode in [("apps/h5/app/page.tsx", "120000"), ("apps/api/src/login.ts", "000000"), ("docs/x.md", "120000"),
                           ("docs/settings.py", "000000"), ("docs/settings.py", "100644")]:
            with self.subTest(path=path):
                status = "D" if mode == "000000" else "M"
                raw = f":100644 {mode} {'a'*40} {'b'*40} {status}\0{path}\0"
                changes = verify.change_set(raw.encode())
                self.assertTrue(changes[path])
                self.assertEqual(tier(changes), "full")
