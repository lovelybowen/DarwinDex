import copy
import unittest
from unittest.mock import patch

import acceptance as ac

SHA = "a" * 40
BODY = f"""<!-- darwindex-accept #119 {SHA} -->
- 环境与输入：本地 Chromium，合成样本
- 预期与实得：断网仍可看演示，与预期一致
- 本地验证：通过，四项浏览器回归
- 开发者自查：通过，规范与规格
- 待验范围：正式邮件由 #94 承接
<!-- /darwindex-accept -->

另见 #42，专项 #94。"""
PR = dict(number=120, merged=True, merge_commit_sha="b" * 40,
          title="交付约定 (#119)", body=BODY, merged_at="2026-12-17T08:00:00Z",
          base=dict(ref="master", repo=dict(full_name=ac.REPO)),
          head=dict(ref="ci/119-test", sha=SHA, repo=dict(full_name=ac.REPO)))


class AcceptanceTests(unittest.TestCase):
    def setUp(self):
        self.pr = copy.deepcopy(PR)
        self.issue = dict(state="open", state_reason=None, created_at="2026-12-17T07:00:00Z",
                          labels=[], sub_issues_summary=dict(total=0),
                          issue_dependencies_summary=dict(blocked_by=0))
        self.run = dict(id=15, display_title="Verify PR #120", head_repository=dict(full_name=ac.REPO),
                        head_sha=SHA, head_branch="ci/119-test", conclusion="success")
        self.metadata = dict(self.run, id=17, display_title="Metadata PR #120")
        self.job = dict(name="verification", conclusion="success", head_sha=SHA)
        self.comments = []
        self.calls = []
        self.reports = 0
        mock = patch.object(ac, "gh", side_effect=self.gh)
        mock.start()
        self.addCleanup(mock.stop)

    def gh(self, *args, body=None):
        import json
        if args[0] == "api":
            path = args[1].split("?")[0].removeprefix(f"repos/{ac.REPO}/")
            if path == "issues/119/dependencies/blocking":
                self.reports += 1
            return json.dumps({
                "issues/77": {"state": "open"},
                "issues/78": {"state": "closed"},
                "pulls": [],
                "pulls/120": self.pr, "issues/119": self.issue,
                "actions/workflows/verification.yml/runs": {"workflow_runs": [self.run]},
                "actions/workflows/pr-metadata.yml/runs": {"workflow_runs": [self.metadata]},
                "actions/runs/17/jobs": {"jobs": [dict(self.job, name="pr-metadata")]},
                "actions/runs/15/jobs": {"jobs": [self.job]},
                "issues/119/comments": [self.comments],
                "issues/119/dependencies/blocking": [[dict(number=121, state="open",
                    issue_dependencies_summary=dict(blocked_by=0))]],
            }[path])
        self.assertEqual(args[0], "issue")
        self.assertEqual(args[2], "119")
        self.calls.append(args[1])
        if args[1] == "comment":
            self.comments.append(dict(user=dict(login="github-actions[bot]"), body=body))
        elif args[1] == "close":
            self.assertIn("completed", args)
            self.issue.update(state="closed", state_reason="completed")
        else:
            self.fail(args)
        return ""

    def test_preflight_is_read_only_and_optional(self):
        for body in (None, "暂缓关单", BODY):
            ac.preflight(dict(PR, body=body, merged=False))
        for change in (dict(body=BODY.replace(SHA, "b" * 40)), dict(title="#119 #77"),
                       dict(body=ac.END), dict(body=BODY.replace("待验范围", "其他"))):
            with self.assertRaises(RuntimeError):
                ac.preflight(dict(PR, **change))
        self.issue.update(state="closed")
        with self.assertRaises(RuntimeError):
            ac.preflight(PR)
        self.assertFalse(self.calls)

    def test_parallel_branch_blocks_unchecked_heads_without_requesting_closure(self):
        pr = dict(PR, merged=False, head=dict(PR["head"], ref="parallel/119-login"))
        marker = f"<!-- darwindex-checked #119 {SHA} -->"
        for body in (None, "waiting", BODY.replace(SHA, "b" * 40), f"<!-- darwindex-part #119 {SHA} -->",
                     BODY + "\n" + marker, marker + "\n" + marker, f"<!-- darwindex-reviewed #119 {SHA} -->"):
            with self.subTest(body=body), self.assertRaises(RuntimeError):
                ac.preflight(dict(pr, body=body))
        with self.assertRaises(RuntimeError):
            ac.preflight(dict(pr, head=dict(pr["head"], ref="parallel/118-other")))
        ac.preflight(pr, changes={"body": {"from": "waiting"}})
        ac.preflight(dict(pr, body=marker + "\n暂缓关单"))
        for change in (dict(head=dict(pr["head"], sha="d" * 40)), dict(title="改投 (#118)")):
            with self.assertRaises(RuntimeError):
                ac.preflight(dict(pr, body=marker, **change))
        self.assertFalse(self.calls)

    def test_native_closing_directives_cannot_bypass_acceptance(self):
        for directive in ("Closes #94", "FIXED: lovelybowen/DarwinDex#94",
                          "resolves https://github.com/lovelybowen/DarwinDex/issues/119"):
            with self.subTest(directive=directive), self.assertRaises(RuntimeError):
                ac.preflight(dict(PR, body=BODY + "\n" + directive))
        self.assertFalse(self.calls)

    def test_retarget_requires_fresh_code_checks_even_without_acceptance(self):
        pr = dict(PR, body=None, merged=False)
        ac.preflight(pr, changes={"body": {"from": BODY}})
        with self.assertRaisesRegex(RuntimeError, "reopen"):
            ac.preflight(pr, changes={"base": {"ref": {"from": "other"}}})
        self.assertFalse(self.calls)

    def test_metadata_success_cannot_replace_a_failed_code_run(self):
        self.run["conclusion"] = "failure"
        with self.assertRaises(RuntimeError):
            ac.accept(PR)
        self.assertFalse(self.calls)

    def test_comment_before_close_and_replay(self):
        ac.accept(PR)
        ac.accept(PR)
        self.assertEqual(self.calls, ["comment", "close"])
        for value in ("#120", SHA, PR["merge_commit_sha"], "actions/runs/15", "actions/runs/17", "待验范围", "#94"):
            self.assertIn(value, self.comments[0]["body"])
        self.assertNotIn("另见", self.comments[0]["body"])
        self.assertEqual(self.reports, 2)

    def test_closed_elsewhere_is_left_alone(self):
        self.issue.update(state="closed", state_reason="not_planned")
        ac.accept(PR)
        self.assertFalse(self.calls)
        self.assertEqual(self.reports, 0)

    def test_title_or_quoted_example_cannot_choose_another_task(self):
        for title in ("参考 other/repo#119", "任务 #123，参考 #119", "#1190"):
            with self.subTest(title=title), self.assertRaises(RuntimeError):
                ac.accept(dict(PR, title=title))
        with self.assertRaises(RuntimeError):
            ac.accept(dict(PR, body="仅示例，暂缓关单\n```md\n" + BODY + "\n```"))
        self.assertFalse(self.calls)

    def test_body_dependencies_must_be_resolved(self):
        for body in ("Blocked by: #77", "- **Blocked by:** #78, #77", "Blocked by: other/repo#78"):
            self.issue["body"] = body
            with self.assertRaises(RuntimeError):
                ac.accept(PR)
        self.assertFalse(self.calls)
        self.issue["body"] = "Blocked by: #78"
        ac.accept(PR)
        self.assertEqual(self.calls, ["comment", "close"])


    def test_manual_or_unmerged_pr_is_not_an_instruction(self):
        for body in ("", "关联 #119，参考 #42", None):
            ac.accept(dict(PR, body=body))
        ac.accept(dict(PR, merged=False))
        self.assertFalse(self.calls)

    def test_refuse_ambiguous_incomplete_or_stale_evidence(self):
        for body in (BODY + BODY, BODY.replace(SHA, "e" * 40), BODY.replace("#119", "#12"),
                     BODY.replace("开发者自查：通过", "开发者自查：待验"), BODY.replace("待验范围", "其他"),
                     BODY.replace("开发者自查", "独立评审"), BODY.replace("规范与规格", "")):
            with self.subTest(body=body), self.assertRaises(RuntimeError):
                ac.accept(dict(PR, body=body))
        self.assertFalse(self.calls)

    def test_nonproject_or_changed_pull_request(self):
        for key, value in (("base", dict(PR["base"], ref="other")),
                           ("head", dict(PR["head"], repo=dict(full_name="fork/example")))):
            with self.assertRaises(RuntimeError):
                ac.accept(dict(PR, **{key: value}))
        self.pr["body"] = "暂缓"
        with self.assertRaises(RuntimeError):
            ac.accept(PR)
        self.assertFalse(self.calls)

    def test_do_not_close_parent_pr_blocked_or_reopened(self):
        for change in (dict(sub_issues_summary=dict(total=1)), dict(pull_request={}),
                       dict(issue_dependencies_summary=dict(blocked_by=1)),
                       dict(state_reason="reopened"), dict(labels=[dict(name="needs-info")])):
            original = self.issue
            self.issue = dict(original, **change)
            with self.assertRaises(RuntimeError):
                ac.accept(PR)
            self.issue = original
        self.assertFalse(self.calls)

    def test_wrong_commit_failed_or_missing_verification(self):
        for obj, key, value in ((self.metadata, "conclusion", "failure"),
                                (self.run, "display_title", "Verify PR #121"),
                                (self.run, "head_repository", dict(full_name="fork/example")),
                                (self.run, "head_sha", "c" * 40), (self.run, "conclusion", "cancelled"),
                                (self.job, "name", "baseline"), (self.job, "conclusion", "failure")):
            with patch.dict(obj, {key: value}), self.assertRaises(RuntimeError):
                ac.accept(PR)
        self.assertFalse(self.calls)

    def test_interrupted_comment_retried_without_duplication(self):
        real = self.gh

        def interrupted(*args, body=None):
            result = real(*args, body=body)
            if args[:2] == ("issue", "comment"):
                raise RuntimeError("lost reply")
            return result

        with patch.object(ac, "gh", side_effect=interrupted), self.assertRaises(RuntimeError):
            ac.accept(PR)
        self.assertEqual(self.issue["state"], "open")
        ac.accept(PR)
        self.assertEqual(self.calls, ["comment", "close"])

    def test_missing_comment_on_readback_stops_closure(self):
        with patch.object(ac, "comments", return_value=[]), self.assertRaises(RuntimeError):
            ac.accept(PR)
        self.assertEqual(self.calls, ["comment"])
