"""Run baseline discovery once and reconcile offline cases with successful executions."""
import ast
from collections import Counter
import os
from pathlib import Path
import sys
import unittest

from verify import OFFLINE_TESTS, git


MODULES = set.union(*OFFLINE_TESTS.values())


def case_ids(module, source):
    cases = [f"{module}.{cls.name}.{method.name}"
             for cls in ast.parse(source).body if isinstance(cls, ast.ClassDef)
             for method in cls.body if isinstance(method, (ast.FunctionDef, ast.AsyncFunctionDef))
             and method.name.startswith("test")]
    if not cases or len(set(cases)) != len(cases):
        raise ValueError(f"Missing or duplicate offline tests in {module}")
    return cases


def review_removals(base, expected):
    files = git("ls-tree", "--name-only", "-r", base, "--", *(f"ci/{m}.py" for m in sorted(MODULES)))
    removed = []
    for name in files.decode().splitlines():
        previous = case_ids(Path(name).stem, git("show", f"{base}:{name}"))
        removed.extend(set(previous) - expected.keys())
    if removed:
        notice = "Review removed or renamed offline tests: " + ", ".join(sorted(removed))
        print(notice)
        if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(summary, "a") as stream:
                print(notice, file=stream)


class BaselineResult(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.started = Counter()
        self.passed = Counter()

    def startTest(self, test):
        super().startTest(test)
        if test.id().partition(".")[0] in MODULES:
            self.started[test.id()] += 1

    def addSuccess(self, test):
        super().addSuccess(test)
        if test.id().partition(".")[0] in MODULES:
            self.passed[test.id()] += 1


if __name__ == "__main__":
    expected = Counter()
    for module in sorted(MODULES):
        expected.update(case_ids(module, Path(f"ci/{module}.py").read_bytes()))
    if base := os.getenv("BASE_SHA"):
        review_removals(base, expected)
    output = os.environ.pop("GITHUB_OUTPUT", None)
    summary = os.environ.pop("GITHUB_STEP_SUMMARY", None)
    suite = unittest.defaultTestLoader.discover("ci")
    result = unittest.TextTestRunner(verbosity=2, resultclass=BaselineResult).run(suite)
    if not result.wasSuccessful():
        sys.exit(1)
    if result.started != expected or result.passed != expected:
        sys.exit(f"Offline baseline mismatch: missing {expected - result.passed}, extra {result.started - expected}")
    counts = Counter(name.partition(".")[0] for name in result.passed)
    proof = ", ".join(f"{module} ({counts[module]})" for module in sorted(MODULES))
    print(f"Offline baseline: {expected.total()} tests passed once")
    if summary:
        with open(summary, "a") as stream:
            print(f"Offline modules verified once: {proof}", file=stream)
    if output:
        with open(output, "a") as stream:
            print(f"baseline_tests={result.testsRun}", file=stream)
