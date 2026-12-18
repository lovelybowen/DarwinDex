import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

CHECK = Path("ci/repository.py").resolve()


class RepositoryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)

    def run_check(self):
        subprocess.run(["git", "add", "-f", "."], cwd=self.root, check=True)
        return subprocess.run([sys.executable, CHECK, "baseline"], text=True,
                              capture_output=True, cwd=self.root)

    def test_link_and_private_files(self):
        (self.root / "README.md").write_text("[资料](<说明 文档.md#开头>)")
        self.assertNotEqual(self.run_check().returncode, 0)
        (self.root / "说明 文档.md").write_text("# 开头")
        self.assertEqual(self.run_check().returncode, 0)
        for path in ["samples/private/data.json", ".env.local", "key.pem"]:
            target = self.root / path
            target.parent.mkdir(exist_ok=True, parents=True)
            target.touch()
            result = self.run_check()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(path, result.stderr)
            target.unlink()

    def test_broken_link_in_nested_markdown(self):
        folder = self.root / "examples"
        folder.mkdir()
        (folder / "README.md").write_text("[example](missing.md)")
        result = self.run_check()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("examples/README.md: broken link to missing.md", result.stderr)
