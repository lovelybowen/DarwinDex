import copy
import unittest
from unittest.mock import patch

from acceptance import REPO
from ready_evidence import prior_run

BASE, HEAD, MERGE = "a" * 40, "b" * 40, "c" * 40
BRANCH = "ci/248-draft-verification"
PROOF = f"Verified {BASE} {HEAD} {MERGE}"


class ReadyEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.env = dict(GITHUB_EVENT_NAME="pull_request", GITHUB_RUN_ID="42",
                        BASE_SHA=BASE, HEAD_SHA=HEAD, GITHUB_SHA=MERGE, DARWINDEX_DRAFT_TRIAL_PR=f"7@{BASE}")
        repo = dict(full_name=REPO)
        pr = dict(number=7, state="open", draft=False, merge_commit_sha=MERGE,
                  body="<!-- darwindex-ready-proof -->",
                  base=dict(ref="master", sha=BASE, repo=repo), head=dict(ref=BRANCH, sha=HEAD, repo=repo))
        self.event = dict(number=7, action="ready_for_review", repository=repo, pull_request=pr)
        self.live = copy.deepcopy(pr)
        self.previous = dict(id=41, run_attempt=2, event="pull_request", path=".github/workflows/verification.yml",
                             display_title="Verify PR #7", head_repository=repo, head_sha=HEAD, head_branch=BRANCH,
                             pull_requests=[dict(number=7)], status="completed", conclusion="success")
        self.current = dict(self.previous, id=42, run_attempt=1, status="in_progress", conclusion=None)
        self.runs = dict(workflow_runs=[self.current, self.previous])
        self.step = dict(name=PROOF, conclusion="success")
        self.job = dict(name="verification", run_id=41, run_attempt=2, head_sha=HEAD, head_branch=BRANCH,
                        status="completed", conclusion="success", steps=[self.step])
        self.jobs = dict(total_count=1, jobs=[self.job])
        self.data = {
            "pulls/7": self.live,
            "git/ref/heads/master": dict(object=dict(sha=BASE)),
            f"actions/workflows/verification.yml/runs?event=pull_request&head_sha={HEAD}&per_page=2": self.runs,
            "actions/runs/41/attempts/2/jobs?per_page=100": self.jobs,
        }

    def check(self):
        return prior_run(self.event, self.env, self.data.__getitem__)

    def reject(self, target, **fields):
        with self.subTest(change=fields), patch.dict(target, fields), self.assertRaises(RuntimeError):
            self.check()

    def test_only_ready_for_review_with_the_same_live_preview(self):
        self.assertEqual(self.check(), 41)
        for action in ("opened", "edited", "synchronize", "reopened", "converted_to_draft"):
            self.reject(self.event, action=action)
        self.reject(self.env, GITHUB_EVENT_NAME="pull_request_target")
        self.reject(self.env, GITHUB_SHA="d" * 40)
        self.reject(self.live, state="closed")
        self.reject(self.live, draft=True)
        self.reject(self.live, merge_commit_sha="d" * 40)
        self.reject(self.live["head"], ref="another")
        self.reject(self.live["head"], sha="d" * 40)
        self.reject(self.live["base"], sha="d" * 40)
        self.reject(self.data["git/ref/heads/master"]["object"], sha="d" * 40)
        for pr in (self.event["pull_request"], self.live):
            self.reject(pr, stack=dict(position=1, size=2, number=9, base=pr["base"]))
            self.reject(pr["base"], ref="release")
            self.reject(pr["head"], repo=dict(full_name="other/fork"))

    def test_disabled_without_explicit_pr_base_and_live_opt_in(self):
        for value in (None, "", "7", f"8@{BASE}", f"7@{MERGE}"):
            self.reject(self.env, DARWINDEX_DRAFT_TRIAL_PR=value)
        for pr in (self.live, self.event["pull_request"]):
            self.reject(pr, body="")
            self.reject(pr, body=None)

    def test_no_fallback_to_an_older_success(self):
        self.reject(self.runs, workflow_runs=[self.current])
        self.reject(self.runs, workflow_runs=[dict(self.current, id=43), self.current])
        self.reject(self.previous, id=42)
        self.reject(self.previous, head_repository=dict(full_name="other/fork"))
        self.reject(self.previous, display_title="Verify PR #8")
        self.reject(self.previous, pull_requests=[])
        self.reject(self.previous, pull_requests=[dict(number=8)])
        self.reject(self.previous, head_branch="another")
        self.reject(self.previous, head_sha="d" * 40)
        self.reject(self.previous, path=".github/workflows/pr-metadata.yml")
        for status in ("queued", "in_progress"):
            self.reject(self.previous, status=status, conclusion=None)
        for result in ("failure", "cancelled", "skipped"):
            for target in (self.previous, self.job, self.step):
                self.reject(target, conclusion=result)

    def test_requires_one_successful_original_step_in_the_latest_attempt(self):
        self.reject(self.jobs, total_count=2)
        self.reject(self.jobs, total_count=2, jobs=[self.job, dict(self.job, conclusion="skipped")])
        self.reject(self.job, run_attempt=1)
        self.reject(self.job, head_sha="d" * 40)
        self.reject(self.job, steps=[self.step, self.step])
        self.reject(self.job, steps=[])
        self.reject(self.step, name="Recheck the original draft verification")
        for sha in (BASE, HEAD, MERGE):
            self.reject(self.step, name=PROOF.replace(sha, "d" * 40))
