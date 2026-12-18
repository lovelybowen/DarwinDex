"""Exercise the read-only integration plan against real, disposable Git history."""
from contextlib import chdir
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest

from unittest.mock import patch

from issue_queue import BOARD, ac, integration, turn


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

    def test_handoff_between_independent_clones(self):
        remote = Path.cwd()
        api = self.enterContext(patch.object(ac, "api"))
        pages = self.enterContext(patch.object(ac, "pages"))
        api.return_value = {"object": {"sha": self.base}}
        with TemporaryDirectory() as root:
            workers = [Path(root) / name for name in ("one", "two")]
            heads = []
            for worker in workers:
                git("clone", "-q", "--no-local", str(remote), str(worker))
                with chdir(worker):
                    git("switch", "-q", "-c", worker.name)
                    heads.append(self.commit({"shared": worker.name}))

            def publish(revision, order, current):
                record = dict(revision=revision, order=order, current=current)
                pages.return_value = [dict(id=123, user=dict(login=ac.REPO.split("/")[0]),
                                           body=BOARD + "\n" + json.dumps(record))]

            first = dict(issue=49, branch="one", head=heads[0], master=self.base)
            publish(1, [49, 56], first)
            with chdir(workers[0]):
                self.assertEqual(turn(49, 123, 1)["step"], "review")
                api.assert_called_with("git/ref/heads/master")
                pages.assert_called_with("issues/42/comments?per_page=100")
                for args in [(49, 321, 1), (49, 123, 2), (56, 123, 1)]:
                    with self.assertRaises(RuntimeError):
                        turn(*args)
                for field in ("branch", "head", "master", "issue"):
                    publish(1, [49, 56], {**first, field: "wrong"})
                    with self.assertRaises(RuntimeError):
                        turn(49, 123, 1)
                publish(1, [49, 56], first)
                pages.return_value *= 2
                with self.assertRaises(RuntimeError):
                    turn(49, 123, 1)
                pages.return_value = [dict(pages.return_value[0], user=dict(login="stranger"))]
                with self.assertRaises(RuntimeError):
                    turn(49, 123, 1)
                publish(2, [49, 56], None)
                with self.assertRaises(RuntimeError):
                    turn(49, 123, 2)

            master = self.commit({"shared": "one"})
            api.return_value = {"object": {"sha": master}}
            second = dict(issue=56, branch="two", head=heads[1], master=master)
            publish(3, [56], second)
            with chdir(workers[1]):
                with self.assertRaisesRegex(RuntimeError, "Fetch"):
                    turn(56, 123, 3)
                git("fetch", "-q", "origin", "master")
                self.assertEqual(turn(56, 123, 3)["step"], "sync")
                with self.assertRaises(subprocess.CalledProcessError):
                    git("merge", "--no-commit", "origin/master")
                self.assertEqual(git("diff", "--name-only", "--diff-filter=U"), "shared")
                new = self.commit({"shared": "both"})
                with self.assertRaises(RuntimeError):
                    turn(56, 123, 3)
                publish(4, [56], dict(second, head=new))
                with self.assertRaises(RuntimeError):
                    turn(56, 123, 3)
                self.assertEqual(turn(56, 123, 4)["step"], "review")
