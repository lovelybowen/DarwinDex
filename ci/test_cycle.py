import json
import unittest
from unittest.mock import patch

import acceptance as ac
import cycle


def at(second):
    return f"2026-12-18T00:00:{second:02d}Z"


HEAD, OLD, MERGE = "a" * 40, "b" * 40, "c" * 40


def event(name, when, head=HEAD, **more):
    return dict(issue=1, event=name, at=at(when), head=head, base=MERGE, **more)


def attempt(run, number, result, **more):
    return dict(run=run, attempt=number, head=HEAD, result=result, runner_min=2, **more)


def commit(sha, when):
    return dict(sha=sha, commit=dict(committer=dict(date=at(when))))


class CycleTests(unittest.TestCase):
    def setUp(self):
        self.task = dict(state="closed", closed_at=at(50))
        self.pulls = {2: dict(title="One (#1)", created_at=at(20), merged_at=at(41), merged=True,
                             merge_commit_sha=MERGE, head=dict(sha=HEAD), commits=2)}
        self.assigned = [dict(event="assigned", created_at=at(4)), dict(event="assigned", created_at=at(1))]
        self.comments = []
        self.commits = {2: [commit(OLD, 5), commit(HEAD, 12)]}

    def accept(self):
        def run(number, head, metadata=False):
            return f"{ac.URL}/actions/runs/{10 * number + int(metadata)}"

        with patch.object(ac, "verification", side_effect=run):
            checks = [ac.checked_pr(dict(pr, number=n)) for n, pr in self.pulls.items()]
        body = "\n\n".join(["## 交付验收通过", *checks, "Private notes", ac.acceptance_marker(max(self.pulls))])
        self.comments.append(dict(user=dict(login="github-actions[bot]"), created_at=at(49), body=body))

    def report(self, **kwargs):
        inputs = {"issues/1": self.task, "issues/1/events?per_page=100": self.assigned,
                  "issues/1/comments?per_page=100": self.comments}
        for number, pr in self.pulls.items():
            inputs[f"pulls/{number}"] = pr
            inputs[f"pulls/{number}/commits?per_page=100"] = self.commits[number]
        with patch.object(ac, "api", side_effect=inputs.__getitem__), patch.object(
                ac, "pages", side_effect=inputs.__getitem__):
            return cycle.report(1, self.pulls, **kwargs)

    def test_early_assignment_late_record_overlapping_reviews_and_rework(self):
        records = [event("local_start", 15), event("full_start", 16), event("local_end", 25, elapsed_ms=9950),
                   event("review_start", 17), event("review_end", 28), event("push", 30),
                   event("local_start", 7, OLD, note="Private notes"), event("local_end", 11, OLD, result=1),
                   dict(event("local_start", 2), issue=2)]
        row = self.report(records=records)
        self.assertEqual(row["assigned_to_close_s"], 49)
        self.assertEqual(row["ready_to_close_s"], 43)
        self.assertEqual(row["final_commit_to_close_s"], 38)
        self.assertEqual(row["local_full_runs"], 1)
        self.assertEqual(row["events"][1]["result"], 1)
        self.assertEqual(row["events"][-3]["elapsed_ms"], 9950)
        self.assertNotIn("Private notes", json.dumps(row))

    def test_multi_pr_single_close_and_cost_requires_both_accepted_runs(self):
        self.pulls[3] = dict(self.pulls[2], head=dict(sha=OLD), commits=1, merged_at=at(47))
        self.commits[3] = [commit(OLD, 19)]
        self.accept()
        rows = [attempt(20, 1, "success")]
        self.assertIsNone(self.report(attempts=rows)["observed_runner_min"])
        rows.append(dict(attempt(30, 1, "success"), head=OLD))
        row = self.report(attempts=rows)
        self.assertEqual((row["accepted_at"], row["closed_at"]), (at(49), at(50)))
        self.assertEqual(row["final_commit_to_close_s"], 31)
        self.assertEqual(row["first_commit_at"], at(5))
        self.assertEqual(row["observed_runner_min"], 4)
        self.assertEqual([p["metadata_run"] for p in row["prs"]], [21, 31])
        self.assertNotIn("Private notes", json.dumps(row))
        self.comments[0]["body"] = self.comments[0]["body"].replace("已核对提交", "已核对评审提交")
        self.assertEqual(self.report()["accepted_at"], at(49))
        self.comments[0]["body"] = self.comments[0]["body"].replace(HEAD, OLD)
        self.assertIsNone(self.report()["accepted_at"])

    def test_retry_keeps_initial_failure_and_cancelled_prior_head_separate(self):
        self.accept()
        rows = [attempt(20, 2, "success"), attempt(20, 1, "failure"), attempt(10, 1, "success"),
                dict(attempt(18, 1, "cancelled", pr=2), head=OLD), attempt(19, 1, "failure", pr=3),
                dict(attempt(20, 1, "success"), head=OLD)]
        row = self.report(attempts=rows)
        self.assertEqual([r["result"] for r in row["attempts"]], ["cancelled", "failure", "success"])
        self.assertFalse(row["attempts"][0]["final_head"])
        self.assertEqual((row["first_failures"], row["reruns"], row["cancelled"]), (1, 1, 1))
        self.assertEqual(row["observed_runner_min"], 6)
        self.assertIsNone(self.report(attempts=rows[:1])["observed_runner_min"])

    def test_missing_or_invalid_times_stay_unknown(self):
        self.assigned.clear()
        self.pulls[2].update(created_at="bad", merged_at=None)
        self.commits[2][-1]["commit"]["committer"]["date"] = None
        row = self.report(records=[event("local_start", 51)])
        for field in ("assigned_to_close_s", "final_commit_to_close_s", "ready_to_close_s", "accepted_at",
                      "in_flight_s", "observed_runner_min", "first_failures"):
            self.assertIsNone(row[field])
        self.assertIsNone(row["prs"][0]["created_at"])
        self.assertIsNone(row["prs"][0]["merged_at"])
        self.assertIsNone(self.report()["events"])

    def test_open_issue_preserves_in_flight_time(self):
        self.task.update(state="open", closed_at=None)
        self.pulls[2].update(merged=False, merged_at=None)
        with patch.object(cycle, "datetime") as clock:
            clock.now.return_value.isoformat.return_value = at(35)
            row = self.report()
        self.assertIsNone(row["closed_at"])
        self.assertIsNone(row["assigned_to_close_s"])
        self.assertIsNone(row["prs"][0]["merge"])
        self.assertEqual(row["in_flight_s"], 34)
