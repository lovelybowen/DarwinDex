"""Native payload fixtures. Never create, rebase, merge or deploy a real stack."""
from contextlib import chdir
import copy
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from acceptance import REPO
import release_check
from stack_target import check_event, stack_layers
from verify import scope


def branch(name, sha):
    return dict(ref=name, sha=sha, repo=dict(full_name=REPO))


class NativeStackTests(unittest.TestCase):
    def setUp(self):
        self.root = branch("master", "a" * 40)
        first = branch("lower", "b" * 40)
        last = branch("upper", "c" * 40)
        self.lower = dict(number=10, base=self.root, head=first,
                          stack=dict(id=77, number=7, position=1, size=2, base=copy.deepcopy(self.root)))
        self.top = dict(number=11, base=first, head=last, stack=dict(id=77, number=7, position=2, size=2, base=copy.deepcopy(self.root)))
        self.layers = [dict(number=pr["number"], state="open", head=copy.deepcopy(pr["head"]))
                       for pr in (self.lower, self.top)]
        self.native = dict(id=77, number=7, base=dict(ref="master"), pull_requests=self.layers)
        self.data = {"stacks/7": self.native, "git/ref/heads/master": dict(object=dict(sha=self.root["sha"]))}
        self.data["pulls/11"] = dict(copy.deepcopy(self.top), state="open")
        self.read = self.data.__getitem__

    def test_no_membership_by_name_body_or_fork(self):
        direct = dict(self.lower, stack=None, body="stack #7")
        self.assertEqual(check_event(direct, self.fail, ancestry=True), self.root["sha"])
        for fields in (dict(stack=None, body="stack #7"), dict(stack={}),
                       dict(head=dict(self.top["head"], repo=dict(full_name="user/fork"))),
                       dict(number=10), dict(base=self.root)):
            with self.subTest(fields=fields), self.assertRaises(RuntimeError):
                stack_layers(dict(self.top, **fields), self.read)
        for fields in (dict(number=True), dict(size=3), dict(position=0),
                       dict(base=branch("other", "a" * 40)), dict(base=dict(ref="master"))):
            with patch.dict(self.top["stack"], fields), self.assertRaises(RuntimeError):
                stack_layers(self.top, self.read)

    def test_repository_data_must_still_match_the_event(self):
        for obj, update in [
            (self.data["pulls/11"]["head"], dict(sha="1" * 40)),
            (self.data["pulls/11"], dict(stack=None)),
            (self.data["pulls/11"]["stack"], dict(id=88)),
            (self.native, dict(id=88)),
            (self.native, dict(number=9)), (self.native["base"], dict(ref="release")),
            (self.data["git/ref/heads/master"]["object"], dict(sha="d" * 40)),
            (self.layers[0]["head"], dict(sha="e" * 40)), (self.layers[1]["head"], dict(ref="other")),
            (self.layers[0], dict(number=11)), (self.layers[0], dict(state="closed")),
        ]:
            with self.subTest(update=update), patch.dict(obj, update), self.assertRaises(RuntimeError):
                check_event(self.top, self.read, ancestry=False)

    def test_webhook_without_optional_id_still_checks_api_identity(self):
        del self.top["stack"]["id"]
        self.assertEqual(check_event(self.top, self.read, ancestry=False), self.root["sha"])
        self.data["pulls/11"]["stack"]["id"] = 88
        with self.assertRaises(RuntimeError):
            check_event(self.top, self.read, ancestry=False)

    def test_native_api_failure_cannot_enable_a_fallback(self):
        def unavailable(path):
            raise subprocess.CalledProcessError(1, ["gh", "api", path])
        with self.assertRaises(subprocess.CalledProcessError):
            check_event(self.top, unavailable, ancestry=False)

    def test_cumulative_diff_includes_lower_change_and_requires_linear_ancestors(self):
        with tempfile.TemporaryDirectory() as folder:
            def git(*args):
                return subprocess.check_output(["git", "-C", folder, *args], text=True).strip()

            def change(path):
                file = Path(folder) / path
                file.parent.mkdir(parents=True, exist_ok=True)
                file.touch()
                git("add", path)
                git("-c", "user.name=test", "-c", "user.email=test@example.org",
                    "-c", "commit.gpgsign=false", "commit", "-qm", "fixture")
                return git("rev-parse", "HEAD")

            git("init", "-q", "-b", "master")
            self.root["sha"] = self.data["git/ref/heads/master"]["object"]["sha"] = change("README.md")
            self.top["stack"]["base"]["sha"] = self.root["sha"]
            lower = self.top["base"]["sha"] = self.layers[0]["head"]["sha"] = change("apps/api/src/api.ts")
            head = self.top["head"]["sha"] = self.layers[1]["head"]["sha"] = change("apps/h5/app/page.tsx")
            self.data["pulls/11"] = dict(self.top, state="open")
            with chdir(folder):
                base = check_event(self.top, self.read, ancestry=True)
                self.assertEqual(base, self.root["sha"])
                git("checkout", "-qb", "side", base)
                self.layers[0]["head"]["sha"] = self.top["base"]["sha"] = change("other.ts")
                with self.assertRaises(RuntimeError):
                    check_event(self.top, self.read, ancestry=True)
            self.assertEqual(scope(git("diff", "--name-only", "-z", lower + "..." + head)), ["h5"])
            self.assertEqual(scope(git("diff", "--name-only", "-z", base + "..." + head)), ["application"])

    def merged(self):
        previous = self.root["sha"]
        for index, pr in enumerate((self.lower, self.top)):
            sha = "de"[index] * 40
            pr.update(merged_at="2026-12-18", merge_commit_sha=sha)
            self.layers[index].update(merged_at=pr["merged_at"], state="closed")
            self.data[f"pulls/{pr['number']}"] = pr
            tree = dict(sha=str(index) * 40)
            self.data[f"git/commits/{sha}"] = dict(sha=sha, parents=[dict(sha=previous)], tree=tree)
            self.data[f"git/commits/{pr['head']['sha']}"] = dict(sha=pr["head"]["sha"], tree=tree)
            base = pr["base"]["sha"]
            self.data[f"compare/{base}...{pr['head']['sha']}?per_page=1"] = dict(
                status="ahead", merge_base_commit=dict(sha=base))
            previous = sha
        self.data[f"compare/{previous}...master?per_page=1"] = dict(status="ahead", merge_base_commit=dict(sha=previous))
        self.enterContext(patch.object(release_check, "api", side_effect=self.read))
        self.enterContext(patch.object(release_check, "pages", return_value=[self.top]))
        self.enterContext(patch.object(release_check, "report"))
        return previous

    def test_both_release_paths_check_every_layer_and_keep_nightly_gate(self):
        tip = self.merged()
        with patch.object(release_check, "verification") as verify, patch.object(release_check, "latest_core") as core:
            for business in (False, True):
                verify.reset_mock()
                release_check.check(tip, business=business)
                self.assertEqual([(c.args[0], c.kwargs["metadata"]) for c in verify.call_args_list],
                                 [(10, False), (10, True), (11, False), (11, True)])
                self.assertEqual(core.call_count, int(business))
            verify.side_effect = RuntimeError("lower failed")
            with self.assertRaisesRegex(RuntimeError, "lower failed"):
                release_check.check(tip, business=True)

    def test_merged_identity_and_original_trunk_must_be_proven(self):
        self.merged()
        first = self.lower["merge_commit_sha"]
        for obj, update in [
            (self.lower["stack"], dict(id=88)),
            (self.lower["stack"]["base"], dict(sha="9" * 40)),
            (self.lower["base"], dict(sha="9" * 40)),
            (self.data[f"git/commits/{first}"]["parents"][0], dict(sha="9" * 40)),
            (self.data[f"git/commits/{self.top['merge_commit_sha']}"]["parents"][0], dict(sha="9" * 40)),
        ]:
            with self.subTest(update=update), patch.dict(obj, update), self.assertRaises(RuntimeError):
                release_check.merged_layers(self.top)
        for item in (self.lower, self.top):
            key = f"compare/{item['base']['sha']}...{item['head']['sha']}?per_page=1"
            with patch.dict(self.data[key], status="diverged"), self.assertRaises(RuntimeError):
                release_check.merged_layers(self.top)

    def test_explicit_null_only_after_merge_with_proven_original_base(self):
        # github/gh-stack #580. The commits/{sha}/pulls summary omits merged,
        # but still provides a closed state, merged_at and explicit null.
        tip = self.merged()
        for item, layer in zip((self.lower, self.top), self.layers):
            item.update(state="closed")
            item["stack"]["base"]["sha"] = None
            layer["base"] = copy.deepcopy(item["base"])
        self.assertEqual(release_check.merged_layers(self.top), [self.lower, self.top])
        with patch.object(release_check, "verification") as checks:
            release_check.check(tip, business=False)
            self.assertEqual(checks.call_count, 4)
        first = self.lower["merge_commit_sha"]
        for obj, change in [
            (self.top, dict(state="open")), (self.top, dict(merged=False)),
            (self.top, dict(merged_at=None)), (self.top["stack"], dict(base=dict(ref="master"))),
            (self.layers[0], dict(base=None)), (self.layers[0], dict(state="open")),
            (self.layers[0]["base"], dict(sha="8" * 40)), (self.lower["base"], dict(sha="8" * 40)),
            (self.data[f"git/commits/{first}"]["parents"][0], dict(sha="8" * 40)),
        ]:
            with self.subTest(change=change), patch.dict(obj, change), self.assertRaises(RuntimeError):
                release_check.merged_layers(self.top)

    def test_open_event_rejects_explicit_null(self):
        self.top["stack"]["base"]["sha"] = None
        with self.assertRaises(RuntimeError):
            check_event(self.top, self.read, ancestry=False)

    def test_trunk_pointer_can_advance_after_merge_without_changing_the_review_base(self):
        tip = self.merged()
        for item in (self.lower, self.top):
            item["stack"]["base"]["sha"] = tip
        self.assertEqual(release_check.merged_layers(self.top), [self.lower, self.top])
        self.assertEqual(self.lower["base"]["sha"], "a" * 40)
        newer = "f" * 40
        for item in (self.lower, self.top):
            item["stack"]["base"]["sha"] = newer
        self.data[f"compare/{tip}...{newer}?per_page=1"] = dict(status="ahead", merge_base_commit=dict(sha=tip))
        with self.assertRaisesRegex(RuntimeError, "Unexpected stack trunk"):
            release_check.merged_layers(self.top)
        self.data["git/ref/heads/master"]["object"]["sha"] = newer
        self.assertEqual(release_check.merged_layers(self.top), [self.lower, self.top])

    def test_merged_stack_requires_distinct_consecutive_squashes_on_master(self):
        tip = self.merged()
        for obj, update in [
            (self.lower, dict(merge_commit_sha=tip)), (self.lower, dict(merged_at=None)),
            (self.data[f"git/commits/{tip}"], dict(parents=[])),
            (self.data[f"git/commits/{tip}"], dict(sha="4" * 40)),
            (self.data[f"git/commits/{tip}"], dict(tree=dict(sha="9" * 40))),
            (self.data[f"compare/{tip}...master?per_page=1"], dict(status="diverged")),
        ]:
            with self.subTest(update=update), patch.dict(obj, update), self.assertRaises(RuntimeError):
                release_check.merged_layers(self.top)
