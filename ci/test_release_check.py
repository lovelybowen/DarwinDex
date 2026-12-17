import unittest
from unittest.mock import patch

import release_check as gate
from acceptance import REPO

SHA = "a" * 40


class ReleaseEvidence(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.object(gate, "report"))
        self.pr = dict(number=132, base=dict(ref="master", repo=dict(full_name=REPO)),
                       head=dict(sha="b" * 40, ref="ci/test", repo=dict(full_name=REPO)),
                       merged_at="2026-12-17", merge_commit_sha=SHA)
        self.pulls = self.enterContext(patch.object(gate, "pages", return_value=[self.pr]))
        self.check = self.enterContext(patch.object(gate, "verification", return_value="link"))
        self.api = self.enterContext(patch.object(gate, "api"))

    def test_website_verifies_both_checks_without_business_gate(self):
        gate.check(SHA, business=False)
        self.assertEqual([c.kwargs["metadata"] for c in self.check.call_args_list], [False, True])
        self.assertEqual(self.check.call_args.args, (132, self.pr["head"]))
        self.api.assert_not_called()

    def test_no_ambiguous_or_wrong_merge_and_no_missing_checks(self):
        for prs in ([], [self.pr, self.pr], [dict(self.pr, merge_commit_sha="x")],
                    [dict(self.pr, merged_at=None)], [dict(self.pr, base=dict(self.pr["base"], ref="dev"))]):
            self.pulls.return_value = prs
            with self.assertRaises(RuntimeError):
                gate.check(SHA, business=False)
        self.pulls.return_value = [self.pr]
        self.check.side_effect = ["ok", RuntimeError("failed")]
        with self.assertRaises(RuntimeError):
            gate.check(SHA, business=False)

    def test_business_needs_latest_completed_core_success(self):
        self.api.return_value = {"workflow_runs": []}
        with self.assertRaises(RuntimeError):
            gate.check(SHA, business=True)
        for result in ("failure", "cancelled", "skipped", "success"):
            self.api.side_effect = [{"workflow_runs": [dict(id=123, head_sha=SHA)]},
                                    {"jobs": [dict(name="regression", conclusion=result, head_sha=SHA),
                                              dict(name="browsers", conclusion="failure", head_sha=SHA)]}]
            if result == "success":
                gate.check(SHA, business=True)
            else:
                with self.assertRaises(RuntimeError):
                    gate.check(SHA, business=True)
