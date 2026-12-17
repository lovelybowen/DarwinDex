"""Exercise local configuration without a running Docker daemon or credentials."""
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
