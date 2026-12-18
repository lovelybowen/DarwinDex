import unittest
from unittest.mock import patch

import timing


def stamp(s):
    return f"2026-12-18T00:00:{s:02d}Z"


HEAD = "a" * 40
RUN = dict(id=123, head_sha=HEAD, created_at=stamp(0), run_started_at=stamp(1),
           updated_at=stamp(50), conclusion="success", run_attempt=1)


def job(name, start, end):
    return dict(id=1, name=name, started_at=stamp(start), completed_at=stamp(end),
                conclusion="success", steps=[dict(name="Set up job", started_at=stamp(start),
                                                 completed_at=stamp(start + 1))])


class TimingTests(unittest.TestCase):
    def test_known_scope_requires_one_exact_marker_for_commit(self):
        marker = f"{stamp(3)} Head {HEAD}, base {HEAD}, merge {HEAD}, additional checks "
        for key in ["application", "www", "admin", "h5"]:
            self.assertEqual(timing.profile(marker + f'["{key}"]', HEAD), key)
        self.assertEqual(timing.profile(marker + "[]", HEAD), "docs")
        for log in ["", marker + '["x"]', marker + "[]\n" + marker + "[]", marker.replace("a"*40, "f"*40) + "[]"]:
            self.assertEqual(timing.profile(log, HEAD), "unknown")

    def test_parallel_intervals_not_summed_into_wall_clock(self):
        jobs = [job("baseline", 3, 8), job("dependencies", 4, 7), job("browser", 10, 25),
                job("node", 10, 45), job("verification", 46, 49)]
        row = timing.measure(RUN, jobs, "application")
        self.assertEqual(row["critical_path"], ["baseline", "node", "verification"])
        self.assertEqual((row["queue_s"], row["elapsed_s"], row["runner_min"]), (3, 50, 1.02))
        self.assertEqual(row["jobs"][0]["setup_s"], 1)
        self.assertIsNone(timing.measure(RUN, [], "unknown")["queue_s"])

    def test_partial_retry_only_lists_jobs_that_ran(self):
        retry = dict(RUN, run_attempt=2)
        gate = job("verification", 27, 49)
        row = timing.measure(retry, [job("application", 3, 25), gate], "unknown")
        self.assertEqual(row["critical_path"], ["application", "verification"])
        self.assertEqual(timing.measure(retry, [gate], "unknown")["critical_path"], ["verification"])

    def test_rerun_does_not_erase_failure_or_change_first_pass_times(self):
        initial = dict(RUN, conclusion="failure")
        with patch.object(timing, "api", return_value=initial), patch.object(
                timing, "read_attempt", side_effect=lambda r: timing.measure(r, [], "unknown")):
            report = timing.report([dict(RUN, run_attempt=2), dict(RUN, id=456, conclusion="cancelled")])
        self.assertEqual(report["total"], dict(outcomes=dict(failure=1, success=1, cancelled=1),
                                             reruns=1, failure_rate=0.5, samples=0, median_s=None, p90_s=None))
        self.assertEqual(report["attempts"][1]["elapsed_s"], 49)

    def test_percentiles_and_fail_closed_on_missing_jobs(self):
        rows = [dict(result="success", attempt=1, elapsed_s=i) for i in range(1, 11)]
        self.assertEqual(timing.stats(rows)["median_s"], 5.5)
        self.assertEqual(timing.stats(rows)["p90_s"], 9)
        with patch.object(timing, "api", return_value={"jobs": [], "total_count": 1}):
            with self.assertRaises(ValueError):
                timing.read_attempt(RUN)

    def test_invalid_dates_and_partial_runner_costs_are_unknown(self):
        partial = dict(job("browser", 15, 20), completed_at=None)
        row = timing.measure(dict(RUN, updated_at="invalid", display_title="Verify PR #220"),
                             [job("baseline", 2, 9), partial], "application")
        self.assertEqual((row["pr"], row["started_at"]), (220, stamp(0)))
        self.assertIsNone(row["ended_at"])
        self.assertIsNone(row["elapsed_s"])
        self.assertIsNone(row["runner_min"])
        self.assertEqual(timing.stats([row])["samples"], 0)

    def test_artifacts_count_once_for_a_retried_run(self):
        artifacts = dict(total_count=2, artifacts=[dict(size_in_bytes=4), dict(size_in_bytes=11)])
        with patch.object(timing, "api", side_effect=[RUN, artifacts]), patch.object(
                timing, "read_attempt", side_effect=lambda r: timing.measure(r, [], "unknown")):
            rows = timing.report([dict(RUN, run_attempt=2)], artifacts=True)["attempts"]
        self.assertEqual([r.get("run_artifact_bytes") for r in rows], [None, 15])
        with patch.object(timing, "api", return_value=dict(artifacts, total_count=3)):
            self.assertIsNone(timing.artifact_bytes(123))
