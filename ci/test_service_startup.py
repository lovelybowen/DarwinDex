import os
from pathlib import Path
import subprocess
import tempfile
import unittest


class ServiceStartupTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.stack = self.root / "darwindex-ci-0123456789"
        (self.stack / "supabase").mkdir(parents=True)
        (self.stack / "supabase/config.toml").write_text(f'project_id = "{self.stack.name}"\n')
        (self.root / "tests").symlink_to(Path("tests").resolve())
        self.bin = self.root / "node_modules/.bin"
        self.bin.mkdir(parents=True)
        self.stub("supabase", r"""
if [[ $1 == start ]]; then
  if [[ -p ready ]]; then read -r _ < ready; fi
  touch database
  exit "$DB_EXIT"
fi
[[ $1 == status ]]
echo 'SERVICE_ROLE_KEY="stub"'
echo 'ANON_KEY="stub"'
printf 'API_URL="%s"\n' "$TEST_URL"
""")
        self.stub("docker", """
[[ $1 == run && $* == *"$DARWINDEX_TEST_PROJECT-storage"* && $* == *@sha256:* ]]
if [[ -p ready ]]; then echo started > ready; else [[ -f database ]]; fi
""")
        self.stub("curl", """
[[ ${!#} == "$TEST_STORAGE/health" ]]
touch storage
exit "$STORAGE_EXIT"
""")
        self.stub("node", """
[[ -f database && -f storage && $R2_BUCKET_URL == "$TEST_STORAGE/observations" ]]
touch seeded
""")

    def stub(self, name, body):
        path = self.bin / name
        path.write_text("#!/bin/bash\nset -eu\n" + body)
        path.chmod(0o755)

    def start(self, *, isolated=True, db=0, storage=0):
        args = ["bash", "tests/local.sh", "--start"]
        if isolated:
            os.mkfifo(self.root / "ready")
            args.append(str(self.stack))
        base = "http://127.0.0.1:" + ("5642" if isolated else "5632")
        # Check both services at command exit, before inherited pipes can hide a late sibling.
        check = '"$@"; status=$?; [[ -f database && -f storage ]] || exit 99; exit "$status"'
        result = subprocess.run(
            ["timeout", "5", "bash", "-c", check, "startup", *args], cwd=self.root, capture_output=True, text=True,
            env={"PATH": f"{self.bin}:/usr/bin:/bin", "DB_EXIT": str(db), "STORAGE_EXIT": str(storage),
                 "TEST_URL": base + "1", "TEST_STORAGE": base + "3"})
        self.assertEqual(result.returncode, db or storage, result.stderr)
        self.assertEqual((self.root / "seeded").exists(), not (db or storage))

    def test_isolated_services_rendezvous_before_seed(self):
        self.start()

    def test_developer_stack_still_starts_database_first(self):
        self.start(isolated=False)

    def test_database_failure_aborts_seed(self):
        self.start(db=17)

    def test_storage_failure_aborts_seed(self):
        self.start(storage=18)
