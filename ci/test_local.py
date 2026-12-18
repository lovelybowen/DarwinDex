"""Exercise local configuration without a running Docker daemon or credentials."""
import hashlib
import json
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
        (self.root / "tests").mkdir()
        (self.root / "tests/legacy-tasks.sql").write_text("-- legacy\n")
        (self.root / "tests/guest-cutover.sql").touch()
        for name in ("20261212000100_observation_queue", "20261212000200_discovery",
                     "20261219000100_later", "20261216000400_admin_auth"):
            (migrations / (name + ".sql")).write_text("-- " + name.split("_", 1)[1])
        self.stub("node", "cat")
        result = subprocess.run(["bash", LOCAL.with_name("upgrade.sh")], cwd=self.root,
                                env={"PATH": f"{self.bin}:/usr/bin:/bin"}, check=True,
                                capture_output=True, text=True)
        self.assertEqual([line for line in result.stdout.splitlines() if line.startswith("-- ")], [
            "-- observation_queue", "-- discovery", "-- admin_auth", "-- later",
            "-- observation_queue", "-- discovery", "-- legacy", "-- admin_auth", "-- later",
        ])

    def test_shared_lock_delays_local_checks_until_release(self):
        import fcntl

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

    def test_admin_diff_failure_stops_before_services_and_reaches_summary(self):
        self.stub("npm", "exit 0")
        self.stub("node", "exit 0")
        self.stub("docker", "exit 1")
        self.stub("openapi-diff", 'echo "$2"; if [[ $2 == */admin.json ]]; then exit 17; fi')
        summary = self.root / "summary"
        result = subprocess.run(["bash", Path("ci/application.sh").resolve()], cwd=self.root,
                                env={"BASE_SHA": "a" * 40, "GITHUB_STEP_SUMMARY": str(summary),
                                     "PATH": "/usr/bin:/bin"}, capture_output=True, text=True)
        self.assertEqual(result.returncode, 17, result.stderr)
        self.assertIn("packages/contracts/player.json", result.stdout)
        self.assertRegex(summary.read_text(), r"Contracts and design \| \d+ \| 17 \|")

    def test_parallel_failures_stop_website_before_browser_tests(self):
        self.stub("node", "exit 0")
        self.stub("npm", '''
echo "$*"
if [[ $* == "$FAIL" ]]; then exit 17; fi
if [[ $* == 'run e2e' ]]; then [[ $DARWINDEX_E2E == www ]]; fi''')
        self.stub("python3", '[[ $1 == ci/evidence.py ]]')
        self.stub("playwright", 'if [[ $FAIL == install ]]; then exit 18; fi')
        for failure, code in [("run lint", 17), ("run build:storybook", 17),
                              ("run test:storybook", 17), ("run build -w @darwindex/www", 17),
                              ("run build -w @darwindex/h5", 17), ("install", 18), ("none", 0)]:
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

    def test_browser_jobs_build_only_their_own_apps_and_never_share_services(self):
        self.stub_browser()
        (self.root / "supabase/migrations").mkdir(parents=True)
        (self.root / "supabase/config.toml").touch()
        (self.root / "tests").mkdir()
        (self.root / "tests/local.sh").write_text('echo "$1 $2"\n')
        self.stub("supabase", "exit 0")
        self.stub("docker", "exit 1")
        projects = set()
        for part, suite, apps in [("camera", "camera", ["api", "h5"]),
                                  ("browser", "player", ["api", "www", "h5"]),
                                  ("management", "admin", ["api", "admin"])]:
            result = subprocess.run(["bash", "ci/application.sh", "application", part],
                                    cwd=self.root, text=True, capture_output=True,
                                    env={"PATH": "/usr/bin:/bin"})
            self.assertEqual(result.returncode, 0, result.stderr)
            lines = result.stdout.splitlines()
            self.assertIn("run e2e " + suite, lines)
            builds = [line.split("@darwindex/")[1].strip() for line in lines if "run build -w" in line]
            self.assertCountEqual(builds, apps)
            started, = [line.split()[1] for line in lines if line.startswith("--start ")]
            self.assertIn("--load " + started, lines)
            projects.add(started)
        self.assertEqual(len(projects), 3)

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


class LocalTierTests(unittest.TestCase):
    def test_full_diff_selects_tier_and_manual_escalation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)

            def git(*args):
                subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=ci@example.test",
                                "-c", "commit.gpgsign=false", *args], cwd=root, check=True)

            git("init", "-q")
            (root / "ci").mkdir()
            (root / "ci/verify.py").write_bytes(Path("ci/verify.py").read_bytes())
            (root / "ci/baseline.sh").write_text('echo baseline\n')
            (root / "ci/local_report.py").write_bytes(Path("ci/local_report.py").read_bytes())
            for name in ("evidence.py", "inventory.py", "test-cases.json", "local_event.py"):
                (root / "ci" / name).write_bytes((Path("ci") / name).read_bytes())
            (root / "ci/application.sh").write_text('''echo "full $1"
mkdir "$EVIDENCE_DIR"
PYTHONPATH=ci python3 - <<'PYTHON'
import evidence, inventory, json, os
from pathlib import Path
count = inventory.expected("node").total()
report = dict(profile="application", head=os.environ["HEAD_SHA"], base=os.environ["BASE_SHA"],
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

            def run(*args, issue=""):
                return subprocess.run(["bash", Path("ci/local.sh").resolve(), *args], cwd=root,
                                      env={"PATH": f"{root}:/usr/bin:/bin", "DARWINDEX_ISSUE": issue},
                                      text=True, capture_output=True, check=True).stdout

            for path, expected in [("README.md", "Baseline complete"), ("apps/www/app/x.tsx", "run typecheck"),
                                   ("apps/api/src/x.ts", "full application")]:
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
            cache = root / ".git/darwindex-full.json"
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
