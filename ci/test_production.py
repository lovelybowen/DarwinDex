import json
import os
from pathlib import Path
import tempfile
from io import BytesIO
from urllib.error import HTTPError
import unittest
from unittest.mock import patch

import production as prod

SHA = "a" * 40
OLD = "b" * 40
TAG = "v1.2.3"


class EventTests(unittest.TestCase):
    def test_master_push_only(self):
        self.assertEqual(prod.validate("website", {"after": SHA}, SHA, "refs/heads/master"), "")
        for ref in ("refs/heads/feature", "refs/tags/v1.2.3"):
            with self.assertRaises(RuntimeError):
                prod.validate("website", {"after": SHA}, SHA, ref)

    def test_only_published_stable_release(self):
        for tag, draft, preview, action in [
            ("v01.2.3", False, False, "published"), ("v1.2.3-rc", False, False, "published"),
            (TAG, True, False, "published"), (TAG, False, True, "published"),
            (TAG, False, False, "edited"), ("v1.2", False, False, "published"),
        ]:
            with self.subTest(tag=tag, draft=draft, preview=preview, action=action):
                event = dict(action=action, release=dict(tag_name=tag, draft=draft, prerelease=preview))
                with self.assertRaises(RuntimeError):
                    prod.validate("validate", event, SHA, "refs/tags/" + tag)

    def test_tag_and_master_must_contain_event_commit(self):
        event = dict(action="published", release=dict(tag_name=TAG, draft=False, prerelease=False))
        for actual, master in [(OLD, SHA), (SHA, OLD)]:
            with patch.object(prod, "git", side_effect=[actual, master]), self.assertRaises(RuntimeError):
                prod.validate("release", event, SHA, "refs/tags/" + TAG)
        with patch.object(prod, "git", side_effect=[SHA, OLD + "\n" + SHA]):
            self.assertEqual(prod.validate("release", event, SHA, "refs/tags/" + TAG), TAG)

    def test_website_uses_whole_diff_from_live_commit(self):
        for path, expected in [("playwright.config.ts", False), ("docs/page.md", False), ("apps/admin/index.ts", False),
                               ("apps/api/index.ts", False), ("supabase/schema.sql", False),
                               ("tools/storybook/stories/admin.stories.tsx", False),
                               ("tools/storybook/.storybook/main.ts", False),
                               ("tools/storybook/package.json\0package-lock.json", True),
                               ("packages/ui/button.tsx", True), ("apps/www/page.ts", True), ("packages/design/tokens.css", True),
                               ("apps/h5/a\0package-lock.json", True), ("unknown", True)]:
            with patch.object(prod, "git", return_value=path + "\0") as git:
                self.assertEqual(prod.website_changed(OLD, SHA), expected)
                self.assertEqual(git.call_args.args[-2:], (OLD, SHA))

    def test_only_registered_queue_docs_skip_website_build(self):
        skill = ".agents/skills/issue-queue/SKILL.md"
        execution = ".agents/skills/issue-queue/references/execution.md"
        for paths, expected in [
            ([skill], False), ([execution], False), ([skill, execution, "docs/README.md"], False),
            ([skill, "apps/www/app/page.tsx"], True), ([execution, "packages/ui/action.module.css"], True),
            ([skill, "package-lock.json"], True), ([execution, "unknown"], True),
            ([".agents/skills/issue-queue/references/other.md"], True),
            ([".agents/skills/issue-queue/run.sh"], True), ([skill + ".bak"], True),
        ]:
            with self.subTest(paths=paths), patch.object(prod, "git", return_value="\0".join(paths) + "\0"):
                self.assertEqual(prod.website_changed(OLD, SHA), expected)
        with patch.object(prod, "git", return_value=skill + "\0"):
            self.assertTrue(prod.website_changed("", SHA))

    def test_archive_contains_only_build_inputs_and_expected_revision(self):
        sha = prod.git("rev-parse", "HEAD")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            prod.bundle(root, "api", sha)
            self.assertEqual(json.loads((root / "apps/api/public/revision.json").read_text()),
                             {"app": "api", "sha": sha})
            self.assertTrue((root / "package-lock.json").is_file())
            for name in (".agents", "ci", ".git", "node_modules", "tests", "supabase", "docs", "tools"):
                self.assertFalse((root / name).exists())

    def test_migration_plan_first_and_no_cloud_tokens_in_child(self):
        with patch.dict(os.environ, SUPABASE_PROJECT_REF="a" * 20, DB_PASSWORD="stub",
                        DB_POOLER="aws-0-ap-southeast-1.pooler.supabase.com",
                        VERCEL_TOKEN="not-for-db"), patch.object(prod.subprocess, "run") as run:
            with patch.object(prod, "report"):
                prod.migrate(True)
            first, second, bootstrap, verify = run.call_args_list
            self.assertEqual(bootstrap.args[0][-1], "ci/first-release.sql")
            self.assertEqual(verify.args[0][-1], "ci/check-internal.sql")
            self.assertIn("--dry-run", first.args[0])
            self.assertNotIn("--dry-run", second.args[0])
            self.assertNotIn("stub", str(second.args))
            self.assertNotIn("VERCEL_TOKEN", second.kwargs["env"])
            self.assertEqual(second.kwargs["env"]["PGPASSWORD"], "stub")


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.active = {a: prod.Deployment("old-" + a, OLD, "v1.0.0" if a != "www" else "")
                       for a in (*prod.BUSINESS, "www")}
        self.events = []

        def stage(app, sha, tag):
            self.events.append("build-" + app)
            return prod.Deployment("new-" + app, sha, tag)

        def promote(app, target):
            self.events.append(target.id)
            self.active[app] = target
            if target.id == getattr(self, "broken", None):
                raise RuntimeError("smoke failed")

        for name, action in dict(check_source=None, already_published=lambda *_: False,
                                 preflight=None, probe=None, live=self.active.get, latest_core=lambda read: "ok",
                                 probe_root=None, migrate=lambda first: self.events.append("migrate"),
                                 stage=stage, promote=promote, report=None,
                                 host=lambda app: app + ".example.test").items():
            self.enterContext(patch.object(prod, name, side_effect=action))

    def test_website_ignores_unrelated_changes_and_never_migrates(self):
        with patch.object(prod, "website_changed", side_effect=[False, True]):
            prod.publish(SHA, "")
            self.assertFalse(self.events)
            prod.publish(SHA, "")
            self.assertEqual(self.events, ["build-www", "new-www"])

    def test_publish_retry_must_recheck_core_before_migration(self):
        prod.latest_core.side_effect = RuntimeError("nightly failure after validation")
        with self.assertRaisesRegex(RuntimeError, "nightly failure"):
            prod.publish(SHA, TAG)
        self.assertFalse(self.events)

    def test_bootstrap_only_when_all_business_targets_are_unversioned(self):
        for app in prod.BUSINESS:
            self.active[app] = prod.Deployment("initial-" + app, "", "")
        prod.publish(SHA, TAG)
        prod.migrate.assert_called_once_with(True)
        self.active["admin"] = prod.Deployment("initial-admin", "", "")
        prod.publish(SHA, TAG)
        prod.migrate.assert_called_with(False)

    def test_failed_internal_check_blocks_staging(self):
        prod.migrate.side_effect = RuntimeError("registration")
        with self.assertRaisesRegex(RuntimeError, "registration"):
            prod.publish(SHA, TAG)
        self.assertFalse(self.events)

    def test_website_redirect_failure_restores_previous_version(self):
        prod.probe_root.side_effect = RuntimeError("redirect")
        with patch.object(prod, "website_changed", return_value=True), self.assertRaises(RuntimeError):
            prod.publish(SHA, "")
        self.assertEqual(self.events[-2:], ["new-www", "old-www"])

    def test_api_before_frontends_and_no_second_release(self):
        prod.publish(SHA, TAG)
        prod.publish(SHA, TAG)
        self.assertEqual(self.events, ["migrate", "build-api", "build-h5", "build-admin",
                                       "new-api", "new-h5", "new-admin"])

    def test_restore_in_reverse_order_after_partial_switch(self):
        self.broken = "new-h5"
        with self.assertRaisesRegex(RuntimeError, "smoke"):
            prod.publish(SHA, TAG)
        self.assertEqual(self.events[-4:], ["new-api", "new-h5", "old-h5", "old-api"])
        self.assertEqual(self.active["admin"].sha, OLD)
        self.assertEqual(self.events.count("migrate"), 1)

    def test_successful_release_not_replayed_after_rollback(self):
        prod.already_published.side_effect = lambda *_: True
        prod.publish(SHA, TAG)
        self.assertFalse(self.events)

    def test_no_writes_on_failed_preflight_or_old_release(self):
        with self.assertRaises(RuntimeError):
            prod.publish(SHA, "v0.9.0")
        prod.preflight.side_effect = RuntimeError("incomplete")
        with self.assertRaisesRegex(RuntimeError, "incomplete"):
            prod.publish(SHA, TAG)
        self.assertFalse(self.events)


class SafetyTests(unittest.TestCase):
    def test_production_github_reads_exclude_cloud_secrets(self):
        with patch.dict(os.environ, VERCEL_TOKEN="cloud", DB_PASSWORD="db", GH_TOKEN="github"), \
                patch.object(prod.subprocess, "check_output", return_value="{}") as proc:
            prod.github("actions/runs/1/jobs")
            self.assertEqual(proc.call_args.kwargs["env"], {**prod.BASE_ENV, "GH_TOKEN": "github"})
            self.assertNotIn("VERCEL_TOKEN", proc.call_args.kwargs["env"])
            self.assertNotIn("DB_PASSWORD", proc.call_args.kwargs["env"])

    def test_missing_workspace_cannot_reach_cloud(self):
        # Keep this test valid after www and admin are added.
        cfg = {"ADMIN_PROJECT_ID": "prj_test", "ADMIN_HOST": "admin.example.test"}
        with patch.dict(os.environ, cfg), patch.object(Path, "is_file", return_value=False), \
                patch.object(prod, "vercel") as cloud, self.assertRaisesRegex(RuntimeError, "apps/admin"):
            prod.preflight(("admin",))
        cloud.assert_not_called()

    def test_success_must_match_release_and_production_scope(self):
        with patch.object(prod, "github", side_effect=["2\tv1.0.0\n1\trefs/tags/" + TAG,
                                                     "inactive\nsuccess"]) as api:
            self.assertTrue(prod.already_published(SHA, TAG))
            self.assertIn("environment=production&sha=" + SHA, api.call_args_list[0].args[0])
            self.assertEqual(api.call_args_list[1].args[0], "deployments/1/statuses")
        with patch.object(prod, "github", side_effect=["1\t" + TAG, "failure\nin_progress"]):
            self.assertFalse(prod.already_published(SHA, TAG))

    def test_no_database_or_github_credential_in_vercel_child(self):
        cfg = dict(VERCEL_TEAM_ID="team_test", VERCEL_TOKEN="stub", API_PROJECT_ID="prj_test",
                   DB_PASSWORD="not-for-vercel", GH_TOKEN="not-for-vercel")
        with patch.dict(os.environ, cfg), patch.object(prod, "bundle"), \
                patch.object(prod.subprocess, "check_output", return_value="https://test.vercel.app") as cli, \
                patch.object(prod, "deployment", return_value=prod.Deployment("x", SHA, TAG)), \
                patch.object(prod, "probe"):
            prod.stage("api", SHA, TAG)
            args = cli.call_args.args[0]
            self.assertIn("--prod", args)
            self.assertIn("--skip-domain", args)
            self.assertNotIn("stub", args)
            self.assertNotIn("DB_PASSWORD", cli.call_args.kwargs["env"])
            self.assertNotIn("GH_TOKEN", cli.call_args.kwargs["env"])

    @patch.dict(os.environ, API_HOST="api.example.test", API_BYPASS="test")
    def test_bootstrap_marker_and_candidate_only_bypass(self):
        marker = b'{"app":"api","bootstrap":true}'
        with patch.object(prod.HTTP, "open", side_effect=[BytesIO(marker), BytesIO(marker)]) as req:
            prod.probe("api", "api.example.test", "")
            prod.probe("api", "candidate.vercel.app", "")
            self.assertIsNone(req.call_args_list[0].args[0].get_header("X-vercel-protection-bypass"))
            self.assertEqual(req.call_args.args[0].get_header("X-vercel-protection-bypass"), "test")
        with patch.object(prod.HTTP, "open", return_value=BytesIO(b'{}')), self.assertRaises(RuntimeError):
            prod.probe("api", "api.example.test", "")

    @patch.dict(os.environ, H5_HOST="app.example.test", ADMIN_HOST="admin.example.test",
                API_HOST="live.example.test")
    def test_api_probe_requires_matching_revision_and_both_origins(self):
        def responses():
            yield BytesIO(json.dumps({"app": "api", "sha": SHA}).encode())
            for origin in ("https://app.example.test", "https://admin.example.test"):
                headers = {"Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true"}
                yield HTTPError("", 401, "", headers, BytesIO(b'{"code":"unauthorized"}'))
                yield HTTPError("", 403, "", {}, BytesIO(b'{"code":"forbidden"}'))

        with patch.object(prod.HTTP, "open", side_effect=responses()) as request:
            prod.probe("api", "api.example.test", SHA)
            self.assertEqual([c.args[0].get_header("Origin") for c in request.call_args_list[1:]],
                             ["https://" + sub + ".example.test" for sub in ("app", "admin", "admin", "app")])
        with patch.object(prod.HTTP, "open", side_effect=responses()), self.assertRaisesRegex(RuntimeError, "revision"):
            prod.probe("api", "api.example.test", OLD)
        for index, invalid in [(1, BytesIO()), (2, HTTPError("", 401, "", {}, BytesIO())),
                               (3, HTTPError("", 401, "", {}, BytesIO(b'{"code":"unauthorized"}'))),
                               (4, HTTPError("", 403, "", {"Access-Control-Allow-Origin": "*"},
                                             BytesIO(b'{"code":"forbidden"}')))]:
            results = list(responses())
            results[index].close()
            results[index] = invalid
            with patch.object(prod.HTTP, "open", side_effect=results), self.assertRaises(RuntimeError):
                prod.probe("api", "api.example.test", SHA)
            for result in results:
                result.close()
