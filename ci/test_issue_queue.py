"""Offline queue exercises. No live claims, threads, PRs or writes."""
from datetime import datetime, timezone
import unittest
from unittest.mock import patch

import issue_queue as queue
from test_acceptance import PR, SHA


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.item = dict(state="open", state_reason=None, assignees=[],
                         labels=[dict(name="ready-for-agent")], body="Part of #42",
                         sub_issues_summary=dict(total=0), issue_dependencies_summary=dict(blocked_by=0))
        self.item["title"] = "leaf"
        self.endpoints = {"issues/119": self.item, "pulls/120": PR}
        self.api = self.enterContext(patch.object(queue.ac, "api", side_effect=self.endpoints.__getitem__))
        self.pages = self.enterContext(patch.object(queue.ac, "pages", return_value=[]))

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
        self.item.update(state="closed", state_reason="completed")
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
            comments.return_value = [comment]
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
