"""Exercise local configuration without a running Docker daemon or credentials."""
import fcntl
import hashlib
import os
import json
import signal
import subprocess
import tempfile
import unittest
from pathlib import Path

LOCAL = Path("tests/local.sh").resolve()


class LocalServicesTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        cli = self.root / "node_modules/.bin/supabase"
        cli.parent.mkdir(parents=True)
        cli.write_text('''#!/usr/bin/env bash
[[ $1 == status ]] || exit 2
echo 'SERVICE_ROLE_KEY="stub"'
echo 'ANON_KEY="stub"'
printf 'API_URL="%s"\\n' "$TEST_URL"
''')
        cli.chmod(0o755)

    def load(self, url):
        return subprocess.run(
            ["bash", "-c", 'source "$0"; echo "$DARWINDEX_TEST_PROJECT $SUPABASE_URL $R2_BUCKET_URL $PLAYER_SMTP_URL"', LOCAL],
            cwd=self.root, env={"TEST_URL": url}, text=True, capture_output=True,
        )

    def test_local_targets(self):
        result = self.load("http://127.0.0.1:56321")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "darwindex-t01 http://127.0.0.1:56321 "
                         "http://127.0.0.1:56323/observations smtp://127.0.0.1:56326")

    def test_reject_foreign_stack(self):
        for url in ("https://example.test", "http://127.0.0.1:56421"):
            result = self.load(url)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(result.stdout, "")


class ApplicationChecks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.bin = self.root / "node_modules/.bin"
        self.bin.mkdir(parents=True)
        self.stub("git", 'if [[ $2 == --git-common-dir ]]; then echo .; fi')

    def stub(self, command, script):
        path = self.bin / command
        path.write_text("#!/bin/bash\n" + script + "\n")
        path.chmod(0o755)

    def test_rehearsal_includes_new_migrations_in_both_paths(self):
        migrations = self.root / "supabase/migrations"
        migrations.mkdir(parents=True)
        (self.root / "tests/migration").mkdir(parents=True)
        (self.root / "tests/migration/legacy-tasks.sql").write_text("-- legacy\n")
        (self.root / "tests/migration/guest-cutover.sql").touch()
        for name in ("20261212000100_observation_queue", "20261212000200_discovery",
                     "20261219000100_later", "20261216000400_admin_auth"):
            (migrations / (name + ".sql")).write_text("-- " + name.split("_", 1)[1])
        self.stub("node", "cat")
        result = subprocess.run(["bash", LOCAL.parent / "migration/upgrade.sh"], cwd=self.root,
                                env={"PATH": f"{self.bin}:/usr/bin:/bin"}, check=True,
                                capture_output=True, text=True)
        self.assertEqual([line for line in result.stdout.splitlines() if line.startswith("-- ")], [
            "-- observation_queue", "-- discovery", "-- admin_auth", "-- later",
            "-- observation_queue", "-- discovery", "-- legacy", "-- admin_auth", "-- later",
        ])

    def test_shared_lock_delays_local_checks_until_release(self):
        self.stub("npm", "exit 17")
        self.stub("python3", "exit 0")
        with (self.root / "darwindex-application.lock").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            with subprocess.Popen(["bash", Path("ci/application.sh").resolve(), "www"],
                                  cwd=self.root, env={"PATH": "/usr/bin:/bin"},
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as run:
                try:
                    self.assertIn("Waiting for another", run.stdout.readline())
                    self.assertIsNone(run.poll())
                finally:
                    fcntl.flock(lock, fcntl.LOCK_UN)
                stdout, stderr = run.communicate(timeout=10)
                self.assertIn("Application profile: www", stdout)
                self.assertEqual(run.returncode, 17, stderr)

    def compare_contracts(self, changed=(), fail=""):
        contracts = self.root / "packages/contracts"
        contracts.mkdir(parents=True, exist_ok=True)
        for name in ("player", "admin"):
            (contracts / f"{name}.json").write_bytes(b"{}\n" if name in changed else b"{}")
        self.stub("npm", 'if [[ $2 == generate && $FAIL == generate ]]; then exit 18; fi')
        self.stub("node", "exit 0")
        self.stub("python3", 'if [[ $1 == */contract_paths.py && $FAIL == proof ]]; then exit 22; fi')
        self.stub("git", '''case "$1" in
  rev-parse) echo . ;;
  diff) if [[ $FAIL == diff ]]; then exit 19; fi ;;
  show) printf '{}'; if [[ $FAIL == show ]]; then exit 20; fi ;;
esac''')
        self.stub("openapi-diff", '''echo "compared $2"
[[ $(cat "$1") == '{}' && -s $2 ]] || exit 21
if [[ $2 == "packages/contracts/$FAIL.json" ]]; then exit 17; fi''')
        return subprocess.run(["bash", Path("ci/application.sh").resolve(), "www", "build"],
                              cwd=self.root, env={"PATH": "/usr/bin:/bin", "BASE_SHA": "a" * 40,
                                                  "FAIL": fail}, capture_output=True, text=True)

    def test_byte_identical_contracts_are_checked_independently(self):
        for changed in [(), ("player",), ("admin",), ("player", "admin")]:
            with self.subTest(changed=changed):
                result = self.compare_contracts(changed)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual([line for line in result.stdout.splitlines() if line.startswith("compared ")],
                                 [f"compared packages/contracts/{name}.json" for name in changed])
        for name in ("player", "admin"):
            with self.subTest(fail=name):
                result = self.compare_contracts([name], name)
                self.assertEqual(result.returncode, 17, result.stderr)

    def test_contract_preparation_and_comparison_errors_block_verification(self):
        for failure, code in [("generate", 18), ("diff", 19), ("show", 20), ("cmp", 2), ("proof", 22)]:
            with self.subTest(failure=failure):
                if failure == "cmp":
                    self.stub("cmp", "exit 2")
                result = self.compare_contracts(["admin"], fail=failure)
                (self.bin / "cmp").unlink(missing_ok=True)
                self.assertEqual(result.returncode, code, result.stderr)
                self.assertNotIn("compared ", result.stdout)

    def test_admin_diff_failure_stops_before_services_and_reaches_summary(self):
        contracts = self.root / "packages/contracts"
        contracts.mkdir(parents=True)
        for name in ("player", "admin"):
            (contracts / f"{name}.json").write_text("{}")
        self.stub("npm", "exit 0")
        self.stub("node", "exit 0")
        self.stub("docker", "exit 1")
        self.stub("git", 'if [[ $1 == show ]]; then echo "{}"; elif [[ $2 == --git-common-dir ]]; then echo .; fi')
        self.stub("openapi-diff", 'echo "$2"; if [[ $2 == */admin.json ]]; then exit 17; fi')
        summary = self.root / "summary"
        result = subprocess.run(["bash", Path("ci/application.sh").resolve()], cwd=self.root,
                                env={"BASE_SHA": "a" * 40, "GITHUB_STEP_SUMMARY": str(summary),
                                     "PATH": "/usr/bin:/bin"}, capture_output=True, text=True)
        self.assertEqual(result.returncode, 17, result.stderr)
        self.assertIn("packages/contracts/player.json", result.stdout)
        self.assertRegex(summary.read_text(), r"Contracts and design \| \d+ \| 17 \|")

    def test_changed_operation_reaches_diff_and_failure_blocks_build(self):
        contracts = self.root / "packages/contracts"
        contracts.mkdir(parents=True)
        (contracts / "player.json").write_text("{}")
        original = json.loads(Path("packages/contracts/admin.json").read_text())
        (self.root / "base.json").write_text(json.dumps(original))
        del original["paths"]["/v1/admin/dashboard"]
        (contracts / "admin.json").write_text(json.dumps(original))
        self.stub("npm", "exit 0")
        self.stub("node", "exit 0")
        self.stub("git", '''if [[ $2 == --git-common-dir ]]; then echo .; fi
if [[ $1 == show ]]; then
  if [[ $2 == *admin.json ]]; then cat base.json; else printf '{}'; fi
fi''')
        self.stub("openapi-diff", 'cp "$1" before.json; cp "$2" after.json; exit 17')
        result = subprocess.run(["bash", Path("ci/application.sh").resolve(), "www", "build"],
                                cwd=self.root, env={"BASE_SHA": "a" * 40, "PATH": "/usr/bin:/bin"},
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 17, result.stderr)
        old, new = [json.loads((self.root / name).read_text())["paths"]
                    for name in ("before.json", "after.json")]
        self.assertIn("/v1/admin/dashboard", old)
        self.assertNotIn("/v1/admin/dashboard", new)
        for paths in (old, new):
            self.assertNotIn("/v1/admin/activity", paths)

    def test_parallel_failures_stop_website_before_browser_tests(self):
        self.stub("node", "exit 0")
        self.stub("npm", '''
echo "$*"
if [[ $* == "$FAIL" ]]; then exit 17; fi
if [[ $* == 'run e2e' ]]; then [[ $DARWINDEX_E2E == www ]]; fi''')
        self.stub("python3", '[[ $1 == ci/evidence.py ]]')
        self.stub("playwright", 'if [[ $FAIL == install ]]; then exit 18; fi')
        for failure, code in [("run build:storybook", 17),
                              ("run test:storybook", 17), ("install", 18), ("none", 0)]:
            with self.subTest(failure=failure):
                result = subprocess.run(["bash", Path("ci/application.sh").resolve(), "www"],
                                        cwd=self.root, text=True, capture_output=True,
                                        env={"INSTALL_CHROMIUM": "1", "FAIL": failure,
                                             "PATH": "/usr/bin:/bin"})
                self.assertEqual(result.returncode, code, result.stderr)
                self.assertEqual("run e2e" in result.stdout, code == 0)
                self.assertNotIn("@darwindex/api", result.stdout)
                self.assertNotIn("@darwindex/admin", result.stdout)
                self.assertIn(f"| {code} |", result.stdout)

    def stub_browser(self):
        (self.root / "ci").symlink_to(Path("ci").resolve())
        self.stub("npm", 'echo "$* $DARWINDEX_E2E"')
        self.stub("python3", 'if [[ $1 != ci/evidence.py ]]; then exec /usr/bin/python3 "$@"; fi')

    def stub_browser_services(self):
        self.stub_browser()
        (self.root / "supabase/migrations").mkdir(parents=True)
        (self.root / "supabase/config.toml").touch()
        (self.root / "tests").mkdir()
        (self.root / "tests/local.sh").write_text('echo "$1 $2"\n')
        self.stub("supabase", "exit 0")
        self.stub("docker", "exit 1")

    def test_running_stale_application_stops_its_project_before_recording_failure(self):
        self.stub_browser_services()
        self.stub("git", '''case "$2" in
  --git-common-dir) echo . ;;
  HEAD|origin/master) echo "$2" ;;
esac
if [[ $1 == status && -f dirty ]]; then echo '?? dirty'; fi''')
        self.stub("npm", "touch dirty")
        self.stub("supabase", 'echo "$*"')
        self.stub("python3", '''if [[ $1 == ci/evidence.py ]]; then echo "evidence $5"; else exec /usr/bin/python3 "$@"; fi''')
        with (self.root / "darwindex-application.lock").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            result = subprocess.run(["bash", "ci/application.sh", "application", "browser"],
                                    cwd=self.root, pass_fds=[lock.fileno()], text=True, capture_output=True,
                                    env={"PATH": "/usr/bin:/bin", "HEAD_SHA": "HEAD", "BASE_SHA": "origin/master",
                                         "DARWINDEX_APPLICATION_LOCK": str(lock.fileno())}, timeout=10)
        self.assertNotEqual(result.returncode, 0)
        lines = result.stdout.splitlines()
        project, = [Path(line.split()[1]).name.lower() for line in lines if line.startswith("--start ")]
        self.assertEqual(lines[-2:], [f"stop --project-id {project} --no-backup", "evidence 1"])

    def test_browser_jobs_build_only_their_own_apps_and_never_share_services(self):
        self.stub_browser_services()
        projects = set()
        for part, suite, apps in [("camera", "camera-live", ["api", "h5"]),
                                  ("browser", "player", ["api", "www", "h5"]),
                                  ("management", "admin", ["api", "admin"])]:
            result = subprocess.run(["bash", "ci/application.sh", "application", part],
                                    cwd=self.root, text=True, capture_output=True,
                                    env={"PATH": "/usr/bin:/bin"})
            self.assertEqual(result.returncode, 0, result.stderr)
            lines = result.stdout.splitlines()
            self.assertIn("run e2e " + suite, lines)
            if part == "camera":
                self.assertLess(lines.index("run e2e camera-mock"), lines.index("run e2e camera-live"))
            builds = [line.split("@darwindex/")[1].strip() for line in lines if "run build -w" in line]
            self.assertCountEqual(builds, apps)
            started, = [line.split()[1] for line in lines if line.startswith("--start ")]
            self.assertIn("--load " + started, lines)
            projects.add(started)
        self.assertEqual(len(projects), 3)

    def test_camera_waits_for_services_and_mock_before_live_and_propagates_failures(self):
        self.stub_browser_services()
        (self.root / "tests/local.sh").write_text("""if [[ $1 == --start ]]; then
  read -r _ < rendezvous
  touch ready
  if [[ $FAIL == services ]]; then exit 16; fi
else
  [[ -f ready && -f mocked ]]
fi
""")
        self.stub("npm", """if [[ $DARWINDEX_E2E == camera-mock ]]; then
  echo ok > rendezvous
  if [[ $FAIL == mock ]]; then exit 17; fi
  touch mocked
elif [[ $DARWINDEX_E2E == camera-live ]]; then
  touch live
  if [[ $FAIL == live ]]; then exit 18; fi
fi""")
        os.mkfifo(self.root / "rendezvous")
        for failure, code in [("services", 16), ("mock", 17), ("live", 18), ("none", 0)]:
            for mark in ("ready", "mocked", "live"):
                (self.root / mark).unlink(missing_ok=True)
            result = subprocess.run(["timeout", "5", "bash", "ci/application.sh", "h5", "camera"],
                                    cwd=self.root, text=True, capture_output=True,
                                    env={"PATH": "/usr/bin:/bin", "FAIL": failure})
            self.assertEqual(result.returncode, code, result.stdout + result.stderr)
            self.assertTrue((self.root / "ready").exists())
            self.assertEqual((self.root / "live").exists(), failure in ("live", "none"))

    def test_website_parts_run_only_their_own_commands(self):
        self.stub("node", "exit 0")
        self.stub_browser()
        for part in ("build", "browser", "camera", "management", "data", "bogus"):
            result = subprocess.run(["bash", Path("ci/application.sh").resolve(), "www", part],
                                    cwd=self.root, text=True, capture_output=True, env={"PATH": "/usr/bin:/bin"})
            self.assertEqual(result.returncode == 0, part in ("build", "browser"), result.stderr)
            for name in ("lint", "typecheck", "build:storybook", "test:storybook"):
                self.assertEqual(f"run {name}" in result.stdout, part == "build")
            for name in ("build -w @darwindex/www", "build -w @darwindex/h5", "e2e"):
                self.assertEqual(f"run {name}" in result.stdout, part == "browser")

    def test_website_job_waits_for_both_checks_before_the_next_stage(self):
        self.stub("node", "exit 0")
        self.stub_browser()
        self.stub("npm", '''echo "$*"
if [[ $* == "$FAIL" ]]; then exit 17; fi''')
        for part, commands, next_stage in [
            ("build", ["run lint", "run typecheck"], "run build:storybook"),
            ("browser", ["run build -w @darwindex/www", "run build -w @darwindex/h5"], "run e2e"),
        ]:
            for failure in commands:
                with self.subTest(part=part, failure=failure):
                    result = subprocess.run(["bash", "ci/application.sh", "www", part], cwd=self.root,
                                            env={"PATH": "/usr/bin:/bin", "FAIL": failure},
                                            text=True, capture_output=True, timeout=10)
                    self.assertEqual(result.returncode, 17, result.stderr)
                    for command in commands:
                        self.assertEqual(result.stdout.splitlines().count(command), 1)
                    self.assertNotIn(next_stage, result.stdout)


class LocalTierTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = self.root = Path(tmp.name) / "repo"
        root.mkdir()

        def git(*args):
            subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=ci@example.test",
                            "-c", "commit.gpgsign=false", *args], cwd=root, check=True)

        git("init", "-q")
        (root / "ci").mkdir()
        (root / ".gitignore").write_text("__pycache__/\nnode_modules/\n.env*\n")
        (root / "ci/baseline.sh").write_text('echo baseline\n')
        for name in ("evidence.py", "inventory.py", "test-cases.json", "local_event.py",
                     "verify.py", "local_scope.py", "local_report.py", "application_lock.sh"):
            (root / "ci" / name).write_bytes((Path("ci") / name).read_bytes())
        (root / "ci/application.sh").write_text('''set -euo pipefail
source ci/application_lock.sh
acquire_application_lock
echo "full $1"
if [[ -n ${PAUSE:-} ]]; then read -r; fi
mkdir "$EVIDENCE_DIR"
PYTHONPATH=ci python3 - <<'PYTHON'
import evidence, inventory, json, os
from pathlib import Path
count = inventory.expected("node").total()
report = dict(profile="application", part="all", head=os.environ["HEAD_SHA"], base=os.environ["BASE_SHA"],
              run=None, merge=None, passed=True, exit_code=0, missing=[],
              migrations=inventory.CASES["migration"],
              node=dict(tests=count, **{"pass":count}, fail=0, skipped=0),
              browser=dict(expected=inventory.expected("application").total(), unexpected=0, flaky=0, skipped=0, failures=[],
                           screenshots=[s+".png" for s in evidence.entries("application")],
                           guest_matches=list(evidence.GUEST)),
              phases=[dict(name=n, exit_code=0) for n in (
                  "Storybook build", "Queue and cutover", "Migration rehearsals", "Guest API",
                  "Node tests", "Storybook examples", "Browser tests")])
(Path(os.environ["EVIDENCE_DIR"]) / "report.json").write_text(json.dumps(report))
PYTHON
[[ ! -f .git/fail ]]
''')
        for name in ("npm", "node"):
            binary = root / name
            binary.write_text('#!/bin/bash\necho "$*"\n')
            binary.chmod(0o755)
        git("add", ".")
        git("commit", "-qm", "base")
        git("update-ref", "refs/remotes/origin/master", "HEAD")

        self.git = git
        self.command = ["bash", Path("ci/local.sh").resolve()]
        self.env = {"PATH": f"{root}:/usr/bin:/bin"}
        self.cache = root / ".git/darwindex-full.json"

    def local(self, *args, issue="", **env):
        return subprocess.run([*self.command, *args], cwd=self.root,
                              env={**self.env, "DARWINDEX_ISSUE": issue, **env},
                              text=True, capture_output=True, check=True, timeout=10).stdout

    def test_parallel_issue_tracks_failed_generation_before_push(self):
        self.git("switch", "-qc", "parallel/119-example")
        (self.root / "npm").write_text('#!/bin/bash\nif [[ "$*" == "run generate" ]]; then touch stale; fi\n')
        self.git("commit", "-qam", "generator")
        self.git("update-ref", "refs/remotes/origin/master", "HEAD")
        (self.root / "apps/api/src").mkdir(parents=True)
        (self.root / "apps/api/src/login.ts").write_text("export {}")
        self.git("add", ".")
        self.git("commit", "-qm", "edit login")
        with self.assertRaises(subprocess.CalledProcessError):
            self.local()
        events = self.root / ".git/darwindex-119.jsonl"
        start, end = [json.loads(line) for line in events.read_text().splitlines()]
        self.assertEqual((start["event"], end["event"], end["result"]), ("local_start", "local_end", 1))
        self.assertTrue((self.root / "stale").exists())

    def test_offline_delivery_leaves_integration_to_ci_unless_escalated(self):
        (self.root / "ci/timing.py").touch()
        self.git("add", ".")
        self.git("commit", "-qm", "read-only report")
        output = self.local()
        self.assertIn("Baseline complete", output)
        self.assertNotIn("full application", output)
        self.git("commit", "--allow-empty", "-qm", "Verification-Risk: full")
        self.assertIn("full application", self.local())

    def test_full_diff_selects_tier_and_manual_escalation(self):
        root, git, run = self.root, self.git, self.local
        for path, expected in [("README.md", "Baseline complete"), ("apps/www/app/x.tsx", "run typecheck"),
                               ("apps/api/src/x.ts", "run generate"), ("ci/new-gate.py", "full application")]:
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.touch()
            git("add", ".")
            git("commit", "-qm", "change")
            output = run()
            self.assertIn("baseline", output)
            self.assertIn(expected, output)
            if path.startswith("apps/www"):
                self.assertNotIn("full application", output)
                self.assertIn("full application", run("--full"))
                evidence = root.parent / "evidence"
                self.assertIn("full application", run("--reuse", EVIDENCE_DIR=evidence))
                self.assertTrue((evidence / "report.json").is_file())

        events = root / ".git/darwindex-239.jsonl"
        self.assertFalse(events.exists())
        self.assertIn("Reused full", run("--full", "--reuse", issue="239"))
        start, end = [json.loads(line) for line in events.read_text().splitlines()]
        self.assertEqual((start["issue"], start["event"], end["event"], end["result"]),
                         (239, "local_start", "local_end", 0))
        self.assertEqual(start["head"], end["head"])
        self.assertGreaterEqual(end["elapsed_ms"], 0)
        self.assertIn("Reused full", run("--full", "--reuse", issue="../bad"))

        hit = run("--full", "--reuse")
        self.assertIn("baseline", hit)
        self.assertIn("Reused full", hit)
        self.assertNotIn("full application", hit)
        git("update-ref", "refs/remotes/origin/master", "HEAD^")
        self.assertIn("full application", run("--reuse"))
        git("commit", "--allow-empty", "-qm", "new head")
        self.assertIn("full application", run("--reuse"))
        cache = self.cache
        cache.write_text(cache.read_text() + " ")
        self.assertIn("full application", run("--reuse"))
        for section, invalid in [("browser", {"unexpected": 1}), ("browser", {"expected": -1}),
                                 ("browser", {"expected": 1}), ("node", {"tests": 1, "pass": 1}),
                                 ("node", {"tests": -1, "pass": -1})]:
            broken = json.loads(cache.read_bytes())
            broken[section].update(invalid)
            cache.write_text(json.dumps(broken))
            cache.with_suffix(".sha256").write_text(hashlib.sha256(cache.read_bytes()).hexdigest())
            self.assertIn("full application", run("--reuse"))
        cache.unlink()
        self.assertIn("full application", run("--reuse"))
        fail = root / ".git/fail"
        fail.touch()
        with self.assertRaises(subprocess.CalledProcessError):
            run("--full", issue="239")
        self.assertNotEqual(json.loads(events.read_text().splitlines()[-1])["result"], 0)
        fail.unlink()
        self.assertIn("full application", run("--reuse"))
        self.assertIn("Reused full", run("--reuse"))

        # Direct full run fails at contract setup in this stub checkout.
        direct = subprocess.run(["bash", Path("ci/application.sh").resolve()], cwd=root,
                                env={"PATH": f"{root}:/usr/bin:/bin"}, capture_output=True)
        self.assertNotEqual(direct.returncode, 0)
        self.assertIn("full application", run("--reuse"))

    def test_reuse_tracks_environment_and_installed_inputs_only(self):
        self.local("--full")

        def run(**env):
            return self.local("--full", "--reuse", **env)

        self.assertIn("Reused full", run(UNRELATED="ignored"))
        options = {"NODE_OPTIONS": "--conditions=private-value"}
        self.assertIn("full application", run(**options))
        self.assertNotIn("private-value", self.cache.read_text())
        modules = self.root / "node_modules"
        (modules / ".cache").mkdir(parents=True)
        (modules / ".cache/build").touch()
        self.assertIn("Reused full", run(**options))
        dependency = modules / "dependency.js"
        dependency.write_text("v1")
        self.assertIn("full application", run(**options))
        dependency.write_text("v2")
        self.assertIn("full application", run(**options))
        (self.root / ".env.local").write_text("NEXT_PUBLIC_TEST=1")
        self.assertIn("full application", run(**options))

    def test_stale_waiter_cannot_run_or_invalidate_current_report(self):
        other = self.root.parent / "other"
        self.git("worktree", "add", "-q", "--detach", other, "HEAD")
        common = subprocess.check_output(["git", "rev-parse", "--git-common-dir"], cwd=other, text=True).strip()
        with (other / common / "darwindex-application.lock").open("w") as lock:
            for change in ("head", "base", "dirty"):
                with self.subTest(change=change):
                    fcntl.flock(lock, fcntl.LOCK_EX)
                    with subprocess.Popen([*self.command, "--full", "--reuse"], cwd=self.root, env=self.env,
                                          text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as run:
                        try:
                            self.assertTrue(any("Waiting for another" in line for line in run.stdout))
                            if change == "head":
                                self.git("commit", "--allow-empty", "-qm", "replacement")
                            elif change == "base":
                                self.git("update-ref", "refs/remotes/origin/master", "HEAD")
                            else:
                                (self.root / "dirty").touch()
                            self.cache.write_text("newer report")
                        finally:
                            fcntl.flock(lock, fcntl.LOCK_UN)
                        output, error = run.communicate(timeout=10)
                        self.assertNotEqual(run.returncode, 0, error)
                        self.assertNotIn("full application", output)
                        self.assertEqual(self.cache.read_text(), "newer report")

    def test_direct_report_waiter_cannot_invalidate_a_new_candidate(self):
        head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=self.root, text=True).strip()
        env = dict(self.env, HEAD_SHA=head, BASE_SHA=head, EVIDENCE_DIR=self.root.parent / "report")
        command = ["bash", Path("ci/application.sh").resolve(), "application", "build"]
        with (self.root / ".git/darwindex-application.lock").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            with subprocess.Popen(command, cwd=self.root, env=env, text=True,
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE) as run:
                try:
                    self.assertIn("Waiting for another", run.stdout.readline())
                    self.git("commit", "--allow-empty", "-qm", "new candidate")
                    self.cache.write_text("newer report")
                finally:
                    fcntl.flock(lock, fcntl.LOCK_UN)
                output, error = run.communicate(timeout=10)
                self.assertNotEqual(run.returncode, 0, error)
                self.assertNotIn("Application profile", output)
                self.assertEqual(self.cache.read_text(), "newer report")

    def test_sigterm_during_full_check_records_interruption_and_releases_lock(self):
        scratch = self.root.parent / "scratch"
        scratch.mkdir()
        self.local("--full", TMPDIR=scratch)
        self.assertTrue(self.cache.exists())
        env = dict(self.env, DARWINDEX_ISSUE="281", PAUSE="1", TMPDIR=scratch)
        with subprocess.Popen([*self.command, "--full"], cwd=self.root, env=env, start_new_session=True,
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as run:
            self.assertTrue(any("full application" in line for line in run.stdout))
            os.killpg(run.pid, signal.SIGTERM)
            self.assertIn(run.wait(timeout=10), (-signal.SIGTERM, 143))
            with self.assertRaises(ProcessLookupError):
                os.killpg(run.pid, 0)
        with (self.root / ".git/darwindex-application.lock").open() as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        self.assertFalse(self.cache.exists())
        self.assertEqual(list(scratch.iterdir()), [])
        events = self.root / ".git/darwindex-281.jsonl"
        start, end = [json.loads(line) for line in events.read_text().splitlines()]
        self.assertEqual((start["event"], end["event"], end["result"]), ("local_start", "local_end", 143))

    def test_running_candidate_cannot_publish_after_commit_changes(self):
        with subprocess.Popen([*self.command, "--full"], cwd=self.root, env={**self.env, "PAUSE": "1"},
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as run:
            self.assertTrue(any("full application" in line for line in run.stdout))
            self.git("commit", "--allow-empty", "-qm", "replacement")
            _, error = run.communicate("\n", timeout=10)
            self.assertNotEqual(run.returncode, 0, error)
        self.assertFalse(self.cache.exists())
        self.assertIn("full application", self.local("--full", "--reuse"))
        self.assertIn("Reused full", self.local("--full", "--reuse"))
