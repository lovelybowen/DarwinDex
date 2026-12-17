import os
import unittest
from unittest.mock import patch

import nightly
from acceptance import REPO

SHA = "1" * 40


class Incidents(unittest.TestCase):
    def setUp(self):
        self.bot = dict(number=88, user=dict(login="github-actions[bot]"),
                        body="<!-- darwindex-nightly:regression -->\nold run")
        self.gh = self.enterContext(patch.object(nightly, "gh"))

    def track(self, result, issues):
        nightly.track("regression", result, 7, 2, SHA, issues)

    def test_only_record_failure_once_then_close_after_recovery_comment(self):
        self.track("success", [])
        self.gh.assert_not_called()
        self.track("failure", [])
        self.track("failure", [self.bot])
        self.track("success", [self.bot])
        calls = self.gh.call_args_list
        self.assertEqual([c.args[1] for c in calls], ["create", "comment", "comment", "close"])
        self.assertIn(self.bot["body"].splitlines()[0], calls[0].kwargs["body"])
        self.assertIn("/7/attempts/2", calls[2].kwargs["body"])
        self.assertIn("completed", calls[3].args)

    def test_leave_unrelated_records_open_and_dont_close_after_write_failure(self):
        self.track("success", [dict(self.bot, user=dict(login="someone")),
                               dict(self.bot, pull_request={"url": "x"}),
                               dict(self.bot, body="<!-- darwindex-nightly:browsers -->")])
        self.gh.assert_not_called()
        self.gh.side_effect = RuntimeError()
        with self.assertRaises(RuntimeError):
            self.track("success", [self.bot])
        self.assertEqual(self.gh.call_count, 1)

    def test_old_run_or_non_master_cannot_close_a_new_incident(self):
        with patch.dict(os.environ, GITHUB_REPOSITORY=REPO, GITHUB_REF="refs/heads/master",
                        GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_RUN_ATTEMPT="2",
                        GITHUB_RUN_ID="5", GITHUB_RUN_NUMBER="5"), \
                patch.object(nightly, "api", return_value={"workflow_runs": [{"run_number": 6}]}):
            nightly.main()
            os.environ["GITHUB_REF"] = "refs/heads/other"
            with self.assertRaises(RuntimeError):
                nightly.main()
        self.gh.assert_not_called()

    def test_queued_or_cancelled_successor_does_not_suppress_first_failure(self):
        cancelled = {"workflow_runs": [{"run_number": 6, "conclusion": "cancelled"}]}
        with patch.dict(os.environ, GITHUB_REPOSITORY=REPO, GITHUB_REF="refs/heads/master",
                        GITHUB_EVENT_NAME="schedule", GITHUB_RUN_ID="5", GITHUB_RUN_NUMBER="5",
                        GITHUB_RUN_ATTEMPT="1", GITHUB_SHA=SHA,
                        RESULTS='{"regression":{"result":"failure"},"browsers":{"result":"success"}}'), \
                patch.object(nightly, "api", return_value=cancelled) as runs, \
                patch.object(nightly, "pages", return_value=[]):
            nightly.main()
        runs.assert_not_called()
        self.gh.assert_called_once()
        self.assertEqual(self.gh.call_args.args[1], "create")
