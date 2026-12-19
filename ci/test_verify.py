"""Public contract used by the PR workflow. Run from the repository root."""
from contextlib import chdir, redirect_stdout
from copy import deepcopy
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from textwrap import dedent
import unittest
from unittest.mock import patch

import evidence
import inventory
import verify as selector


def verify(*args, stdin="", cwd=None):
    return subprocess.run([sys.executable, "ci/verify.py", *args],
                          input=stdin, cwd=cwd, text=True, capture_output=True)


class VerificationTests(unittest.TestCase):
    def test_scope(self):
        for paths, expected in [
            ("docs/README.md\0", []),
            ("docs/../tests/fixtures.ts\0", ["application"]),
            ("apps/h5/app//page.tsx\0", ["application"]),
            ("README.md\0AGENTS.md\0GLOSSARY.md\0", []),
            ("examples/package-lock.json\0docs/notes.md\0", ["application"]),
            ("examples/example.py\0apps/h5/app/page.tsx\0", ["application"]),
            ("docs/a.md\0apps/www/app/foo.tsx\0apps/www/public/a.png\0", ["www"]),
            ("apps/admin/app/views/x.ts\0", ["admin"]),
            ("apps/h5/public/a.png\0apps/admin/app/x.ts\0", ["application"]),
            ("apps/www/app/old.tsx\0apps/h5/app/new.tsx\0", ["application"]),
            ("apps/www/app/x.ts\0apps/api/src/index.ts\0", ["application"]),
            ("apps/www/app/x.ts\0tests/fixtures.ts\0", ["application"]),
            ("apps/h5/app/x.ts\0tests/login.test.ts\0", ["application"]),
            ("apps/admin/app/x.ts\0tests/unregistered.spec.ts\0", ["application"]),
            ("tests/e2e/admin/unregistered.spec.ts\0", ["application"]),
            ("apps/www/app/x.ts\0ci/test-cases.json\0", ["application"]),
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

    def test_each_reviewed_browser_file_with_its_frontend(self):
        groups = json.loads(Path("ci/test-cases.json").read_text())
        for app in ("www", "h5", "admin"):
            for name in groups[app]:
                with self.subTest(app=app, name=name):
                    result = verify("scope", stdin=f"apps/{app}/app/page.tsx\0tests/{name}\0")
                    self.assertEqual(json.loads(result.stdout), [app])

    def test_browser_scope_requires_unique_owner_and_existing_spec(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "ci").mkdir()
            for script in ("verify.py", "inventory.py"):
                shutil.copy(Path("ci") / script, root / "ci")
            groups = {
                "www": ["website.spec.ts", "e2e/www/admin.spec.ts", "duplicate.spec.ts"],
                "admin": ["admin-session.spec.ts", "e2e/admin/website.spec.ts", "duplicate.spec.ts"],
                "h5": ["login.spec.ts", "e2e/h5/nav/admin.spec.ts", "e2e/www/mismatch.spec.ts"],
            }
            cases = {app: {name: ["case"] for name in names} for app, names in groups.items()}
            (root / "ci/test-cases.json").write_text(json.dumps(cases))
            for names in groups.values():
                for name in names:
                    path = root / "tests" / name
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.touch()

            def check(expected, *paths):
                with self.subTest(paths=paths):
                    result = verify("scope", stdin="\0".join(paths) + "\0", cwd=root)
                    self.assertEqual(json.loads(result.stdout), [expected])

            check("www", "docs/a.md", "tests/website.spec.ts", "apps/www/app/x.ts")
            check("www", "tests/e2e/www/admin.spec.ts")
            check("admin", "tests/admin-session.spec.ts", "tests/e2e/admin/website.spec.ts")
            check("h5", "tests/e2e/h5/nav/admin.spec.ts", "tests/login.spec.ts")
            check("application", "tests/duplicate.spec.ts")
            check("application", "tests/e2e/www/mismatch.spec.ts")
            check("application", "tests/website.spec.ts", "apps/h5/app/x.ts")
            check("application", "tests/website.spec.ts", "tests/login.spec.ts")
            check("application", "tests/website.spec.ts", "ci/test-cases.json")
            check("application", "tests/website.spec.ts", "tests/fixtures.ts")
            (root / "tests/website.spec.ts").unlink()
            check("application", "tests/website.spec.ts")
            check("application", "tests/website.spec.ts", "tests/e2e/www/admin.spec.ts")


class PlanTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.environ.get("GITHUB_EVENT_NAME") in {"schedule", "workflow_dispatch"}:
            cls.legacy = None
            return
        base = os.environ.get("BASE_SHA") or "HEAD"
        blob = subprocess.check_output(["git", "rev-parse", f"{base}:ci/verify.py"], text=True).strip()
        cls.legacy = (subprocess.check_output(["git", "cat-file", "blob", blob], text=True)
                      if blob == "efcb3eab17069d6003f20ea1a311b52869deea13" else None)

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.script = Path("ci/verify.py").resolve()
        self.enterContext(chdir(self.root))
        self.git("init", "-q")
        self.write("ci/test-cases.json", json.dumps(inventory.CASES))
        self.write("apps/www/app/site.css")
        self.write("docs/old.md")
        self.base = self.commit("base")
        self.event = self.root / ".git/event"
        self.output = self.root / ".git/output"
        self.enterContext(patch.dict(os.environ, BASE_SHA=self.base, GITHUB_EVENT_PATH=str(self.event),
                                     GITHUB_SERVER_URL="https://github.com", GITHUB_REPOSITORY="example/project",
                                     GITHUB_RUN_ID="123", GITHUB_RUN_ATTEMPT="1", GITHUB_OUTPUT=str(self.output)))

    def git(self, *args):
        return subprocess.check_output(["git", "-c", "user.name=test", "-c", "user.email=test@example.org",
                                        "-c", "commit.gpgsign=false", *args], text=True).strip()

    def write(self, name, text="test"):
        path = Path(name)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def commit(self, message):
        self.git("add", ".")
        self.git("commit", "--allow-empty", "-qm", message)
        return self.git("rev-parse", "HEAD")

    def preview(self, *paths, message="candidate", parent=None):
        for path in paths:
            self.write(path, message)
        head = self.commit(message)
        parent = parent or self.base
        self.event.write_text(json.dumps(dict(pull_request=dict(number=7, base=dict(sha=parent)))))
        merge = self.git("commit-tree", "HEAD^{tree}", "-p", parent, "-p", head, "-m", "preview")
        os.environ.update(HEAD_SHA=head, GITHUB_SHA=merge)
        return selector.plan(evidence.candidate())

    def test_workflow_loads_only_master_or_the_pinned_full_upgrade(self):
        source = self.script.parents[1]
        workflow = (source / ".github/workflows/verification.yml").read_text()
        shell = dedent(workflow.split("      - &rules", 1)[1].split("        run: |\n", 1)[1]
                       .split("      - name:", 1)[0])
        for script in ("verify", "inventory", "evidence", "stack_target", "acceptance", "delivery"):
            shutil.copy(source / f"ci/{script}.py", "ci")
        master = self.commit("reviewed rules")
        repo = dict(full_name="lovelybowen/DarwinDex")
        self.write("ci/verify.py", 'raise SystemExit("candidate executed")')
        self.write("ci/stack_target.py", 'raise SystemExit("candidate executed")')
        self.write(".github/workflows/verification.yml", "run: true")
        self.base = master
        self.preview()

        def load(base, current):
            head = os.environ["HEAD_SHA"]
            pull = dict(number=7, base=dict(ref="master", sha=base, repo=repo), head=dict(sha=head))
            self.event.write_text(json.dumps(dict(pull_request=pull, repository=repo)))
            with tempfile.TemporaryDirectory() as runner:
                command = 'gh() { echo "$CURRENT"; }\n' + shell + '\npython3 "$rules/verify.py" plan'
                return subprocess.run(["bash", "-eo", "pipefail", "-c", command], text=True, capture_output=True,
                                      env=dict(os.environ, BASE_SHA=base, CURRENT=current, RUNNER_TEMP=runner))

        actual = load(master, master)
        self.assertEqual(actual.returncode, 0, actual.stderr)
        self.assertIn('additional checks ["application"]', actual.stdout)
        self.assertNotEqual(load(master, "a" * 40).returncode, 0)

        # Only the first rollout has a pre-plan base. Later PRs may change the three pinned files.
        if self.legacy:
            self.write("ci/verify.py", self.legacy)
            shutil.copy(source / "ci/stack_target.py", "ci")
            self.base = self.commit("legacy rules")
            self.preview("docs/guide.md")
            self.assertNotEqual(load(self.base, self.base).returncode, 0)
            shutil.copy(self.script, "ci")
            self.preview()
            actual = load(self.base, self.base)
            self.assertEqual(actual.returncode, 0, actual.stderr)
            self.assertIn('additional checks ["application"]', actual.stdout)
            self.preview("ci/verify.py", message="print('[]')")
            self.assertNotEqual(load(self.base, self.base).returncode, 0)

    def test_shadow_cannot_shrink_mixed_or_offline_changes(self):
        plan = self.preview("ci/timing.py", "docs/notes.md")
        self.assertEqual((plan["required"], plan["suggested"]), ("application", "offline"))
        self.assertIn("management", plan["checks"])
        self.assertEqual(plan["suggested_jobs"], [])
        self.assertEqual(plan["baseline_modules"], ["test_cycle", "test_timing"])
        plan = self.preview(".agents/skills/issue-queue/SKILL.md")
        self.assertEqual((plan["required"], plan["suggested"]), ("application", "offline"))
        self.assertEqual(plan["baseline_modules"], ["test_cycle", "test_delivery", "test_issue_queue", "test_timing"])
        plan = self.preview("apps/www/app/site.css")
        self.assertEqual((plan["required"], plan["suggested"]), ("application", "www"))
        self.assertEqual(plan["suggested_jobs"], ["browser", "build"])
        plan = self.preview("ci/verify.py", ".github/workflows/verification.yml", message='print("[]")')
        self.assertEqual((plan["required"], plan["suggested"]), ("application", "application"))

    def test_offline_shadow_is_not_a_skip_receipt(self):
        needs = self.results(None)
        self.result = self.preview("ci/test_delivery.py")
        self.assertEqual(self.result["baseline_modules"], ["test_delivery"])
        self.assertEqual(self.result["suggested_jobs"], [])
        self.assertIn("review previous and new assertions", selector.summary(self.result))
        needs["baseline"]["outputs"]["stamp"] = selector.stamp(self.result)
        self.assertFalse(self.gate(needs))
        with patch.object(selector, "STOP", frozenset({"offline"})):
            self.assertEqual(selector.plan(evidence.candidate())["suggested"], "application")

    def test_offline_mixed_changes_keep_the_larger_scope(self):
        for path, expected in [
            ("ci/test_timing.py", "offline"), ("ci/test_issue_queue.py", "offline"),
            ("ci/test_delivery.py", "offline"), ("apps/www/app/site.css", "www"),
            ("apps/admin/app/layout.tsx", "admin"), ("apps/h5/app/styles.css", "h5"),
            ("apps/h5/app/login.tsx", "application"), ("ci/test_cycle.py", "application"),
            ("ci/new.py", "application"), ("docs/example.sh", "application"),
            (".agents/skills/issue-queue/references/other.md", "application"),
            (".github/workflows/website.yml", "application"), ("ci/production.py", "application"),
            ("ci/acceptance.py", "application"), ("ci/release_check.py", "application"),
            ("ci/delivery.py", "application"), ("ci/verify.py", "application"),
        ]:
            with self.subTest(path=path):
                self.git("restore", "--source", self.base, "--staged", "--worktree", ".")
                plan = self.preview("ci/issue_queue.py", path)
                self.assertEqual((plan["required"], plan["suggested"]), ("application", expected))
                self.assertIn("management", plan["checks"])
                self.assertIn("test_issue_queue", plan["baseline_modules"])

    def test_queue_docs_only_suggest_website_checks_with_website_changes(self):
        plan = self.preview(".agents/skills/issue-queue/references/execution.md", "README.md")
        self.assertEqual((plan["required"], plan["suggested"]), ("application", "docs"))
        self.assertEqual(plan["suggested_jobs"], [])
        self.assertEqual(plan["baseline_modules"], ["test_delivery", "test_issue_queue"])
        self.assertIn("management", plan["checks"])
        plan = self.preview("apps/www/app/site.css")
        self.assertEqual((plan["required"], plan["suggested"]), ("application", "www"))
        self.assertEqual(plan["suggested_jobs"], ["browser", "build"])
        for group in ("www", "queue"):
            with patch.object(selector, "STOP", frozenset({group})):
                self.assertEqual(selector.plan(evidence.candidate())["suggested"], "application")
        self.assertEqual(self.preview("apps/admin/app/layout.tsx")["suggested"], "application")

    def test_website_style_and_player_links_keep_both_builds_and_entry_evidence(self):
        for path in ("apps/www/app/home.module.css", "apps/www/app/page.tsx"):
            with self.subTest(path=path):
                self.git("restore", "--source", self.base, "--staged", "--worktree", ".")
                plan = self.preview(path)
                self.assertEqual(plan["required"], "www")
                self.assertEqual(set(plan["checks"]), {"build", "browser"})
                browser = plan["checks"]["browser"]
                self.assertCountEqual(browser["phases"], ["Website build", "H5 build", "Browser tests"])
                self.assertEqual(browser["count"], 6)
                self.assertEqual(len(browser["screens"]), 6)
                self.assertTrue(all(name.startswith("W101-") for name in browser["screens"]))

    def test_website_with_shared_or_unmapped_inputs_retains_all_consumers(self):
        for path in ("packages/design/fonts/PressStart2P-Regular.ttf", "packages/design/tokens.css",
                     "packages/design/language.ts", "packages/ui/action.module.css",
                     "apps/h5/app/page.tsx", "tests/e2e/www/new.spec.ts"):
            with self.subTest(path=path):
                self.git("restore", "--source", self.base, "--staged", "--worktree", ".")
                plan = self.preview("apps/www/app/home.module.css", path)
                self.assertEqual((plan["required"], plan["suggested"]), ("application", "application"))
                self.assertEqual(plan["checks"], evidence.checks("application"))

    def test_moving_or_deleting_the_website_suite_keeps_the_old_path(self):
        spec = Path("tests/website.spec.ts")
        self.write(spec)
        self.base = os.environ["BASE_SHA"] = self.commit("registered website suite")
        for move in (False, True):
            with self.subTest(move=move):
                self.git("restore", "--source", self.base, "--staged", "--worktree", ".")
                if move:
                    target = Path("tests/e2e/www/website.spec.ts")
                    target.parent.mkdir(parents=True)
                    spec.rename(target)
                else:
                    spec.unlink()
                plan = self.preview()
                self.assertIn([str(spec), "application", "deleted or moved source"], plan["reasons"])
                self.assertEqual(plan["required"], "application")

    def test_deletion_and_move_retain_source(self):
        Path("apps/www/app/site.css").rename("docs/site.md")
        plan = self.preview()
        self.assertEqual(plan["required"], "application")
        self.assertEqual({row[0] for row in plan["reasons"]}, {"docs/site.md", "apps/www/app/site.css"})

    def test_symlink_and_partial_input(self):
        Path("docs/link.md").symlink_to("old.md")
        self.assertEqual(self.preview()["required"], "application")
        diff = selector.git("diff", "--raw", "--no-renames", "--no-abbrev", "-z", self.base, "HEAD")
        self.assertTrue(selector.change_set(diff))
        for raw in (b"", diff[:-1], diff + b"broken\0", diff + diff):
            self.assertFalse(selector.change_set(raw))

    def test_stop_rejects_pending_plan_even_when_the_required_profile_was_full(self):
        needs = self.results("application")
        self.assertTrue(self.gate(needs))
        with patch.object(selector, "STOP", frozenset({"all"})):
            self.result = selector.plan(evidence.candidate())
            self.assertFalse(self.gate(needs))

    def test_group_and_global_stops_and_retry_sampling(self):
        plan = self.preview(".agents/skills/issue-queue/SKILL.md")
        self.assertEqual(plan["suggested"], "docs")
        os.environ["GITHUB_RUN_ATTEMPT"] = "2"
        with patch.object(selector, "STOP", frozenset({"offline"})):
            self.assertEqual(selector.plan(evidence.candidate()), plan)
        for stop in (frozenset({"all"}), frozenset({"queue"}), frozenset({"typo"}), None):
            with patch.object(selector, "STOP", stop):
                current = selector.plan(evidence.candidate())
                self.assertTrue(current["stopped"])
                self.assertEqual(current["suggested"], "application")
                self.assertEqual(current["sampled"], plan["sampled"])

    def test_stack_parent_and_review_escalation(self):
        self.write("apps/www/app/site.css", "lower")
        parent = self.commit("lower")
        plan = self.preview("docs/notes.md", parent=parent)
        self.assertEqual(plan["required"], "www")
        with self.assertRaises(SystemExit):
            selector.plan(dict(plan["candidate"], parent=self.base))
        with patch.object(selector, "STOP", frozenset({"www"})):
            self.assertEqual(selector.plan(evidence.candidate())["required"], "application")
        new = self.preview(message="Verification-Risk: full")
        self.assertEqual(new["required"], "application")
        self.assertNotEqual(plan["id"], new["id"])

    def test_high_risk_path(self):
        for path in ("apps/h5/app/player-session.ts", "apps/h5/app/page.tsx", "apps/admin/app/page.tsx",
                     "apps/h5/app/dex-reader.tsx"):
            with self.subTest(path=path):
                self.git("restore", "--source", self.base, "--staged", "--worktree", ".")
                plan = self.preview(path)
                self.assertEqual((plan["required"], plan["suggested"]), ("application", "application"))
                self.assertIn("management", plan["checks"])

    def test_unknown_test(self):
        self.assertEqual(self.preview("tests/new.spec.ts")["suggested"], "application")

    def test_inventory_removal_with_unchanged_total_blocks_plan(self):
        cases = json.loads(Path("ci/test-cases.json").read_text())
        tests = cases["www"]["website.spec.ts"]
        tests[0] = tests[1]
        self.write("ci/test-cases.json", json.dumps(cases))
        with self.assertRaises(ValueError):
            self.preview()

    def test_nightly_reports_full_profile_and_shadow(self):
        self.preview("ci/issue_queue.py")
        result = selector.nightly_plan()
        self.assertEqual((result["required"], result["suggested"]), ("application", "offline"))
        job = result["checks"]["regression"]
        self.assertEqual(job["node"], inventory.expected("node").total())
        self.assertEqual(job["browser"], inventory.expected("application").total())

    def test_all_scopes_require_exactly_the_selected_jobs(self):
        for profile in ("www", "h5", "admin", "application", None):
            needs = self.results(profile)
            self.assertTrue(self.gate(needs))
            for job in needs:
                for result in ("success", "failure", "skipped", "cancelled", None):
                    with self.subTest(profile=profile, job=job, result=result):
                        if result == needs[job]["result"]:
                            continue
                        changed = needs.copy()
                        if result is None:
                            del changed[job]
                        else:
                            changed[job] = {**changed[job], "result": result}
                        self.assertFalse(self.gate(changed))

    def results(self, profile):
        self.git("restore", "--source", self.base, "--staged", "--worktree", ".")
        path = {None: "docs/notes.md", "application": "ci/verify.py"}.get(profile, f"apps/{profile}/app/style.css")
        self.result = self.preview(path)
        self.assertEqual(self.result["required"], profile or "docs")
        outputs = dict(scope=json.dumps([profile] if profile else []), stamp=selector.stamp(self.result))
        needs = {"baseline": {"result": "success", "outputs": outputs},
                 "dependencies": {"result": "success"}}
        required = {
            None: (),
            "www": ("build", "browser"),
            "h5": ("build", "data", "node", "browser", "camera"),
            "admin": ("build", "data", "node", "browser"),
            "application": ("build", "data", "node", "browser", "camera", "management"),
        }
        for job in required["application"]:
            if job not in required[profile]:
                needs[job] = {"result": "skipped"}
                continue
            receipt = evidence.identity(evidence.execution(evidence.candidate(), profile), job)
            url = f"https://github.com/example/project/actions/runs/123/artifacts/{len(needs)}"
            needs[job] = {"result": "success", "outputs": {"receipt": json.dumps(receipt), "artifact": url}}
        return needs

    def gate(self, needs):
        with redirect_stdout(io.StringIO()):
            try:
                selector.report(needs, self.result)
            except (SystemExit, ValueError, TypeError):
                return False
        return True

    def test_cli_recomputes_and_rejects_stale_receipts(self):
        needs = self.results("application")

        def run(command):
            return subprocess.run([sys.executable, self.script, command], input=json.dumps(needs),
                                  text=True, capture_output=True)

        result = run("plan")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('additional checks ["application"]', result.stdout)
        needs["baseline"]["outputs"] = dict(row.split("=", 1) for row in self.output.read_text().splitlines())
        result = run("report")
        self.assertEqual(result.returncode, 0, result.stderr)
        with patch.dict(os.environ, GITHUB_RUN_ATTEMPT="2"):
            self.assertNotEqual(run("report").returncode, 0)
        forged = deepcopy(needs)
        receipt = json.loads(forged["browser"]["outputs"]["receipt"])
        receipt["inventory"]["count"] -= 1
        forged["browser"]["outputs"]["receipt"] = json.dumps(receipt)
        self.assertFalse(self.gate(forged))
        needs["baseline"]["outputs"]["scope"] = "[]"
        self.assertNotEqual(run("report").returncode, 0)

    def test_gate_rejects_missing_duplicate_or_mismatched_evidence(self):
        valid = self.results("application")
        for key in ("profile", "part", "run", "base", "head", "merge", "repository", "pr", "parent",
                    "attempt", "plan", "inventory"):
            needs = deepcopy(valid)
            outputs = needs["data"]["outputs"]
            receipt = json.loads(outputs["receipt"])
            receipt[key] = "unexpected"
            outputs["receipt"] = json.dumps(receipt)
            self.assertFalse(self.gate(needs))
        duplicate = valid["build"]["outputs"]["artifact"]
        for outputs in ({}, {"artifact": duplicate}, {"artifact": duplicate.replace("/123/", "/999/")},
                        {"artifact": ""}, {"receipt": ""}):
            needs = deepcopy(valid)
            if not outputs:
                del needs["data"]["outputs"]
            else:
                needs["data"]["outputs"].update(outputs)
            self.assertFalse(self.gate(needs))
        needs = deepcopy(valid)
        needs["extra"] = needs["data"]
        self.assertFalse(self.gate(needs))

    def test_invalid_scope_cannot_authorize_skips(self):
        needs = self.results(None)
        for scope in (None, "", "null", "{}", '["unknown"]', '["www","h5"]'):
            needs["baseline"]["outputs"]["scope"] = scope
            self.assertFalse(self.gate(needs))
