"""Run baseline discovery once and reconcile offline cases with successful executions."""
import ast
from collections import Counter
import os
from pathlib import Path
import sys
import unittest

from verify import OFFLINE_TESTS


MODULES = set.union(*OFFLINE_TESTS.values())


def case_ids(module, source):
    cases = [f"{module}.{cls.name}.{method.name}"
             for cls in ast.parse(source).body if isinstance(cls, ast.ClassDef)
             for method in cls.body if isinstance(method, (ast.FunctionDef, ast.AsyncFunctionDef))
             and method.name.startswith("test")]
    if not cases or len(set(cases)) != len(cases):
        raise ValueError(f"Missing or duplicate offline tests in {module}")
    return cases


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
    suite = unittest.defaultTestLoader.discover("ci")
    result = unittest.TextTestRunner(verbosity=2, resultclass=BaselineResult).run(suite)
    if not result.wasSuccessful():
        sys.exit(1)
    if result.started != expected or result.passed != expected:
        sys.exit(f"Offline baseline mismatch: missing {expected - result.passed}, extra {result.started - expected}")
    print(f"Offline baseline: {expected.total()} tests passed once")
    if output := os.environ.get("GITHUB_OUTPUT"):
        with open(output, "a") as stream:
            print(f"baseline_tests={result.testsRun}", file=stream)
