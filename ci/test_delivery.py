"""Offline checks for multi-PR acceptance. Never invoke GitHub."""
import copy
import unittest
from unittest.mock import patch

import acceptance as ac
import issue_queue as queue
from test_acceptance import BODY, PR, SHA

FIRST = "c" * 40
SECOND = "e" * 40
PULLS = "pulls?state=all&sort=created&direction=desc&per_page=100&page="


def intermediate(number, sha, commit):
    return dict(PR, state="closed", created_at="2026-12-17T07:01:00Z", number=number,
                body=f"<!-- darwindex-part #119 {sha} -->",
                head=dict(PR["head"], ref=f"work/{number}", sha=sha), merge_commit_sha=commit)


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        self.item = dict(state="open", state_reason=None, created_at="2026-12-17T07:00:00Z",
                         labels=[{"name": "ready-for-agent"}],
                         issue_dependencies_summary=dict(blocked_by=0), sub_issues_summary=dict(total=0),
                         comments=1, assignees=[])
        self.first = intermediate(116, FIRST, "d" * 40)
        self.second = intermediate(118, SECOND, "f" * 40)
        self.final = copy.deepcopy(PR)
        self.listing = f"- 交付清单：#116@{FIRST} #118@{SECOND} #120@{SHA}"
        self.final["body"] = BODY.replace(ac.END, self.listing + "\n" + ac.END)
        self.registry = dict(body=f"<!-- darwindex-delivery #119 -->\n{self.listing}",
                             user=dict(login="lovelybowen"), author_association="OWNER")
        self.comments = [self.registry]
        self.recent = []
        self.endpoints = {PULLS + "1": self.recent, "issues/119": self.item, "pulls/116": self.first,
                          "pulls/118": self.second, "pulls/120": self.final}
        for pr in [self.first, self.second, self.final]:
            sha = pr["merge_commit_sha"]
            self.endpoints[f"compare/{sha}...master?per_page=1"] = dict(
                status="ahead", merge_base_commit=dict(sha=sha))
        self.enterContext(patch.object(ac, "pages", side_effect=lambda path: {
            "issues/119/comments": self.comments, "issues/119/dependencies/blocking": []}[path]))
        self.enterContext(patch.object(ac, "api", side_effect=self.endpoints.__getitem__))
        self.checks = self.enterContext(patch.object(ac, "verification", return_value="checks"))
        self.actions = self.enterContext(patch.object(ac, "gh", side_effect=self.write))

    def write(self, _, op, issue, *args, body=None):
        self.assertEqual(issue, "119")
        if op == "comment":
            self.comments.append(dict(body=body, user=dict(login="github-actions[bot]")))
        elif op == "close":
            self.item.update(state="closed", state_reason="completed")
        else:
            self.fail(op)

    def test_all_checks_before_one_comment_and_close_then_replay(self):
        ac.preflight(self.first)
        ac.preflight(self.final)
        ac.accept(self.first)
        self.actions.assert_not_called()
        ac.accept(self.final)
        self.assertEqual([call.args[0] for call in self.checks.call_args_list], [116, 116, 118, 118, 120, 120])
        self.assertEqual([call.kwargs.get("metadata", False) for call in self.checks.call_args_list],
                         [False, True] * 3)
        for pr in (self.first, self.second, self.final):
            self.assertIn(pr["merge_commit_sha"], self.comments[-1]["body"])
        self.assertEqual(queue.verify(119, 120, SHA)["completed"], 119)
        ac.accept(self.final)
        self.assertEqual([call.args[1] for call in self.actions.call_args_list], ["comment", "close"])

    def test_missing_duplicated_downgraded_or_replaced_list(self):
        for listing in ["", self.listing.replace(f"#116@{FIRST} ", ""), self.listing.replace("#116", "#118"),
                        self.listing.replace(FIRST, SECOND), self.listing.replace("#118", "#117"),
                        self.listing.replace(SHA, FIRST), self.listing + " extra"]:
            body = self.final["body"].replace(self.listing, listing) if listing else BODY
            with patch.dict(self.final, body=body), self.assertRaises(RuntimeError):
                ac.accept(self.final)
        self.comments.append(self.registry)
        with self.assertRaises(RuntimeError):
            ac.accept(self.final)
        self.comments.clear()
        with self.assertRaises(RuntimeError):
            ac.accept(self.final)
        self.comments.append(dict(self.registry, author_association="NONE"))
        with self.assertRaises(RuntimeError):
            ac.accept(self.final)
        self.actions.assert_not_called()

    def test_public_comment_cannot_register_an_intermediate_or_block_a_single_pr(self):
        self.comments[:] = [dict(self.registry, user=dict(login="outsider"), author_association="NONE")]
        ac.preflight(PR)
        for pr in [self.first, self.final]:
            with self.assertRaises(RuntimeError):
                ac.preflight(pr)
        with self.assertRaises(RuntimeError):
            ac.preflight(dict(PR, body=BODY+"\n"+self.listing))
        self.actions.assert_not_called()

    def test_open_part_cannot_be_omitted_from_both_lists_or_downgraded(self):
        self.first.update(state="open", merged=False, merged_at=None)
        self.recent.append(self.first)
        self.assert_omitted_part_blocks()

    def test_merged_part_omitted_after_preflight_even_on_second_page(self):
        with patch.dict(self.first, state="open", merged=False, merged_at=None):
            ac.preflight(self.first)
        self.recent.extend([dict(self.second, body=None)] * 100)
        self.endpoints[PULLS + "2"] = [dict(self.first, created_at=self.item["created_at"])] + [
            dict(self.first, created_at="2026-12-17T06:59:59Z")] * 99
        self.assert_omitted_part_blocks()

    def assert_omitted_part_blocks(self):
        omit = f"#116@{FIRST} "
        self.registry["body"] = self.registry["body"].replace(omit, "")
        self.final["body"] = self.final["body"].replace(omit, "")
        self.assertEqual(queue.resume(119)["unlisted"], [116])
        for check in [ac.preflight, ac.accept]:
            with self.assertRaisesRegex(RuntimeError, "intermediate PR missing"):
                check(self.final)
        self.comments.clear()
        self.final["body"] = BODY
        for check in [ac.preflight, ac.accept]:
            with self.assertRaisesRegex(RuntimeError, "intermediate PR missing"):
                check(self.final)
        self.actions.assert_not_called()

    def test_unrelated_and_fork_prs_do_not_block(self):
        self.recent.extend([
            dict(self.first, merged_at=None, merged=False),
            dict(self.first, head=dict(self.first["head"], repo=dict(full_name="someone/fork"))),
            dict(self.first, body="示例\n" + self.first["body"]),
            dict(self.first, body=self.first["body"].replace("#119", "#1190")),
            dict(self.first, body="参考 #119"),
        ])
        self.comments.clear()
        self.final["body"] = BODY
        ac.preflight(self.final)
        ac.accept(self.final)
        self.assertEqual(self.item["state"], "closed")

    def test_foreign_changed_pending_and_unverified_parts(self):
        for changes in [
            dict(head=dict(self.first["head"], repo=dict(full_name="someone/fork"))),
            dict(head=dict(self.first["head"], sha="0" * 40)), dict(title="#42"),
            dict(body=None), dict(body=self.first["body"].replace("#119", "#42"), title="#42"),
            dict(merged=False), dict(merge_commit_sha=self.final["merge_commit_sha"]),
            dict(body=self.first["body"] + "\nCloses #119"), dict(body=BODY),
        ]:
            with self.subTest(changes=changes), patch.dict(self.first, changes), self.assertRaises(RuntimeError):
                ac.accept(self.final)
        with patch.dict(self.item, issue_dependencies_summary=dict(blocked_by=1)), self.assertRaises(RuntimeError):
            ac.accept(self.final)
        with patch.dict(self.endpoints[f"compare/{'d'*40}...master?per_page=1"], status="diverged"), \
                self.assertRaises(RuntimeError):
            ac.accept(self.final)
        self.checks.side_effect = RuntimeError("failed check")
        with self.assertRaisesRegex(RuntimeError, "failed check"):
            ac.accept(self.final)
        self.actions.assert_not_called()

    def test_mixed_stack_requires_trusted_target_and_exact_lower_commit(self):
        self.final["base"] = dict(PR["base"], ref=self.second["head"]["ref"], sha=SECOND)
        self.second.update(merged=False, state="open")
        with self.assertRaisesRegex(RuntimeError, "origin or target"):
            ac.preflight(self.final)
        # #207 supplies native metadata verification. Model only its trusted result here.
        with patch.object(ac, "project_target", return_value=True):
            ac.preflight(self.final)
            with patch.dict(self.final["base"], sha=FIRST), self.assertRaisesRegex(RuntimeError, "parent"):
                ac.preflight(self.final)
            with patch.dict(self.first, merged=False, state="open"), self.assertRaisesRegex(RuntimeError, "Independent"):
                ac.preflight(self.final)
            with self.assertRaisesRegex(RuntimeError, "merge"):
                ac.accept(self.final)
            self.actions.assert_not_called()
            self.second["merged"] = True
            ac.accept(self.final)
            self.assertEqual(self.item["state"], "closed")

    def test_existing_delivery_pauses_queue_and_resume_preserves_all_heads(self):
        with self.assertRaisesRegex(RuntimeError, "existing delivery"):
            queue.check_task(119, self.item, [])
        with self.assertRaisesRegex(RuntimeError, "open PR"):
            queue.check_task(119, self.item, [dict(self.first, title="Edited")])
        with patch.dict(self.final, merged=False, state="open"):
            status = queue.resume(119)
            self.assertEqual(status["final"], 120)
            self.assertEqual([p["head"] for p in status["pulls"]], [FIRST, SECOND, SHA])
            self.assertFalse(status["pulls"][-1]["merged"])
        self.first["head"]["sha"] = "0" * 40
        self.assertIn("reviewed head changed", queue.resume(119)["pulls"][0]["pending"])
        self.actions.assert_not_called()

    def test_resume_before_final_evidence_and_open_independent_delivery(self):
        self.first.update(state="open", merged=False)
        self.final.update(state="open", merged=False, body=None)
        status = queue.resume(119)
        self.assertEqual(status["pause"], "resume existing thread")
        self.assertIn("awaiting merge", status["pulls"][0]["pending"])
        self.assertIn("Expected a single acceptance block", status["pulls"][-1]["pending"])
        self.final["state"] = "closed"
        self.assertIn("closed without merge", queue.resume(119)["pulls"][-1]["pending"])
        self.actions.assert_not_called()

    def test_previous_acceptance_or_changed_registry_cannot_close(self):
        self.comments.append(dict(user=dict(login="github-actions[bot]"), body=ac.acceptance_marker(118)))
        with self.assertRaises(RuntimeError):
            ac.accept(self.final)
        self.actions.assert_not_called()
        self.comments.pop()

        def change_on_readback(*args, **kwargs):
            self.write(*args, **kwargs)
            self.registry["body"] = self.registry["body"].replace(FIRST, "0" * 40)
        self.actions.side_effect = change_on_readback
        with self.assertRaises(RuntimeError):
            ac.accept(self.final)
        self.assertEqual(self.item["state"], "open")
        self.assertEqual(self.actions.call_count, 1)
