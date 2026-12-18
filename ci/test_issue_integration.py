"""Exercise the read-only integration plan against real, disposable Git history."""
from contextlib import chdir
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest

from issue_queue import integration


def git(*args):
    return subprocess.check_output(["git", "-c", "user.name=Test", "-c", "user.email=test@example.org",
                                    "-c", "commit.gpgsign=false", *args], text=True).strip()


class IntegrationTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(chdir(self.enterContext(TemporaryDirectory())))
        git("init", "-q", "-b", "master")
        self.base = self.commit({"shared": "base", "old": "move"})
        git("update-ref", "refs/remotes/origin/master", self.base)

    def commit(self, changes):
        for path, text in changes.items():
            Path(path).write_text(text)
        git("add", "-A")
        git("commit", "-qm", "task")
        return git("rev-parse", "HEAD")

    def test_only_first_proceeds_and_recheck_after_squash(self):
        first = self.commit({"shared": "one", "login": "change"})
        git("switch", "-q", "--detach", self.base)
        second = self.commit({"shared": "two"})
        git("switch", "-q", "--detach", self.base)
        third = self.commit({"result": "response"})
        plan = integration([first, second, third])
        self.assertEqual([row["step"] for row in plan["queue"]], ["review", "wait", "wait"])
        self.assertEqual(plan["shared_paths"], {"shared": [first, second]})

        git("switch", "-q", "--detach", self.base)
        squash = self.commit({"shared": "one", "login": "change", "other": "unrelated"})
        git("update-ref", "refs/remotes/origin/master", squash)
        with self.assertRaisesRegex(RuntimeError, "already match master"):
            integration([first])
        git("switch", "-q", "--detach", third)
        Path("result").write_text("unfinished")
        before = git("status", "--porcelain")
        plan = integration([second, third])
        self.assertEqual(plan["master"], squash)
        self.assertEqual(plan["queue"], [
            dict(head=second, step="sync", behind=True, master_overlap=["shared"]),
            dict(head=third, step="wait", behind=True, master_overlap=[])])
        self.assertEqual(integration([third])["queue"][0]["step"], "sync")
        self.assertEqual(git("rev-parse", "HEAD"), third)
        self.assertEqual(git("status", "--porcelain"), before)
        self.assertEqual(Path("result").read_text(), "unfinished")

    def test_rename_retains_both_paths_and_respects_input_order(self):
        name = "new\n路径"
        Path("old").rename(name)
        move = self.commit({})
        git("switch", "-q", "--detach", self.base)
        edit = self.commit({"old": "changed", name: "added"})
        plan = integration([edit, move])
        self.assertEqual(plan["shared_paths"], {"old": [edit, move], name: [edit, move]})
        self.assertEqual(plan["queue"][0]["head"], edit)

    def test_incomplete_or_duplicate_input_never_returns_a_partial_plan(self):
        head = self.commit({"file": "change"})
        for heads in ([], [head, head], [head, "--help"], [head, self.base]):
            with self.subTest(heads=heads), self.assertRaises(RuntimeError):
                integration(heads)
