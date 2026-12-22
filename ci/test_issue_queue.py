"""Offline queue exercises. No live claims, threads, PRs or writes."""
from datetime import datetime, timezone
import subprocess
import unittest
from unittest.mock import patch

import issue_queue as queue
from test_acceptance import PR, SHA


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.item = dict(state="open", state_reason=None, assignees=[],
                         labels=[dict(name="ready-for-agent")], body="Part of #42",
                         sub_issues_summary=dict(total=0), issue_dependencies_summary=dict(blocked_by=0, blocking=0))
        self.item["title"] = "leaf"
        self.endpoints = {"issues/43": {}, "issues/119": self.item, "pulls/120": PR}
        self.api = self.enterContext(patch.object(queue.ac, "api", side_effect=self.endpoints.__getitem__))
        self.pages = self.enterContext(patch.object(queue.ac, "pages", return_value=[]))

    def test_ready_includes_nested_siblings_and_respects_priority_after_filtering(self):
        parent = dict(self.item, number=161, sub_issues_summary=dict(total=3))
        child = dict(self.item, number=165, body="Part of #161 · 阶段 3")
        sibling = dict(child, number=166, body="", parent_issue_url=f"https://api.github.com/repos/{queue.ac.REPO}/issues/161")
        items = [parent, child, sibling, dict(child, number=167, issue_dependencies_summary=dict(blocked_by=2)),
                 dict(self.item, number=51, issue_dependencies_summary=dict(blocked_by=0, blocking=8)),
                 dict(self.item, number=119), dict(self.item, number=120, pull_request={}),
                 dict(self.item, number=122, assignees=["me"]), dict(self.item, number=123, labels=[]),
                 dict(self.item, number=124, body="Part of #42\nBlocked by: #165"),
                 dict(self.item, number=125, state_reason="reopened")]
        self.endpoints.update({"issues/161": parent, "issues/165": child})
        self.pages.side_effect = lambda path: [PR] if path.startswith("pulls") else items
        result = queue.ready()
        self.assertEqual([task["number"] for task in result["ready"]], [51, 165, 166])
        self.assertEqual(set(result["excluded"]), {119, 122, 123, 124, 125, 167})
        result = queue.ready(parent=161, priority=[167, 166])
        self.assertEqual([task["number"] for task in result["ready"]], [166, 165])
        self.assertEqual(set(result["excluded"]), {167})
        self.assertEqual(queue.advance([165])["next"], 165)
        with self.assertRaises(RuntimeError):
            queue.ready(parent=43)

    def test_textual_parent_is_not_a_task_and_bad_links_do_not_hide_siblings(self):
        items = [dict(self.item, number=119), dict(self.item, number=121, body="Part of #119"),
                 dict(self.item, number=122, body="Part of #122"),
                 dict(self.item, number=123, body="Part of #122"),
                 dict(self.item, number=124, body="Part of #999"),
                 dict(self.item, number=125, body="Part of #42\nBlocked by: #999")]
        self.pages.side_effect = lambda path: [] if path.startswith("pulls") else items
        error = subprocess.CalledProcessError(1, ["gh"], output='{"status":"404"}')
        self.api.side_effect = error
        result = queue.ready()
        self.assertEqual([task["number"] for task in result["ready"]], [121])
        self.assertEqual(set(result["excluded"]), {123, 124, 125})
        error.output = '{"status":"403"}'
        with self.assertRaises(subprocess.CalledProcessError):
            queue.ready()
        self.api.side_effect = self.endpoints.__getitem__
        with self.assertRaisesRegex(RuntimeError, "parent task"):
            queue.advance([119])

    def test_pauses_before_reaching_github(self):
        for options in (dict(active=119), dict(deadline=datetime(2020, 1, 1, tzinfo=timezone.utc)),
                        dict(stop_after=118, completed=[118])):
            self.assertIn("pause", queue.advance([119], **options))
        with self.assertRaises(RuntimeError):
            queue.advance([119, 119])
        self.api.assert_not_called()

    def test_only_first_ready_task_can_start(self):
        self.assertEqual(queue.advance([119, 121])["next"], 119)
        for change in (dict(assignees=["me"]), dict(state="closed"), dict(labels=[]),
                       dict(body="Part of #42\nBlocked by: #118"), dict(body="Part of #43"),
                       dict(issue_dependencies_summary=dict(blocked_by=1))):
            self.endpoints["issues/118"] = {"state": "open"}
            self.endpoints["issues/119"] = dict(self.item, **change)
            with self.subTest(change=change), self.assertRaises(RuntimeError):
                queue.advance([119, 121])
        self.endpoints["issues/119"] = self.item
        self.pages.return_value = [PR]
        with self.assertRaisesRegex(RuntimeError, "open PR"):
            queue.advance([119])

    def test_resume_only_after_acceptance_for_reviewed_head(self):
        self.item.update(state="closed", state_reason="completed", created_at="2026-12-17T07:00:00Z")
        self.endpoints["pulls?state=all&sort=created&direction=desc&per_page=100&page=1"] = []
        self.pages.return_value = [dict(number=121, state="open", issue_dependencies_summary=dict(blocked_by=1))]
        _, summary = queue.ac.evidence(PR)
        with patch.object(queue.ac, "verification", side_effect=lambda *a, **kw: "checks"), \
                patch.object(queue.ac, "comments") as comments:
            comment = queue.ac.acceptance_comment(PR, summary)
            comments.return_value = [comment]
            self.assertEqual(queue.verify(119, 120, SHA)["remaining_blockers"], {121: 1})
            with self.assertRaisesRegex(RuntimeError, "reviewed head"):
                queue.verify(119, 120, "b" * 40)
            for invalid in ([], [comment, comment], [comment.replace(summary, "")]):
                comments.return_value = invalid
                with self.assertRaisesRegex(RuntimeError, "comment"):
                    queue.verify(119, 120, SHA)
            self.endpoints["pulls/120"] = dict(PR, body=PR["body"].replace("开发者自查", "独立评审"))
            previous = comment.replace("开发者自查", "独立评审").replace("已核对提交", "已核对评审提交")
            comments.return_value = [previous]
            self.assertEqual(queue.verify(119, 120, SHA)["completed"], 119)
            comments.return_value = [comment]
            with self.assertRaisesRegex(RuntimeError, "comment"):
                queue.verify(119, 120, SHA)
            self.endpoints["pulls/120"] = dict(PR, body=PR["body"].replace("由 #94 承接", ""))
            with self.assertRaisesRegex(RuntimeError, "comment"):
                queue.verify(119, 120, SHA)
            self.item.update(state_reason="not_planned")
            with self.assertRaisesRegex(RuntimeError, "pending"):
                queue.verify(119, 120, SHA)

    def test_verify_cli_passes_all_three_identifiers(self):
        with patch("sys.argv", ["issue_queue.py", "verify", "119", "120", SHA]), \
                patch.object(queue, "verify", return_value={"completed": 119}) as verify, \
                patch("builtins.print"):
            queue.main()
        verify.assert_called_once_with(number=119, pr_number=120, head=SHA)
