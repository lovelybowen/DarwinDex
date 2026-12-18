"""Keep only the last successful full report in this worktree's Git directory."""
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

from evidence import check_results
from inventory import CASES, expected


def matches(raw):
    try:
        report = json.loads(raw)
        return (
            report["passed"] is True and report["exit_code"] == 0
            and report["profile"] == "application" and report["missing"] == []
            and report["run"] is None and report["merge"] is None
            and report["head"] == os.environ["HEAD_SHA"] and report["base"] == os.environ["BASE_SHA"]
            and check_results("application", report["node"], report["browser"], report["phases"]) == ([], [])
            and report["migrations"] == CASES["migration"]
            and report["node"]["tests"] == expected("node").total()
            and report["browser"]["expected"] == expected("application").total()
        )
    except (ValueError, TypeError, KeyError, AttributeError):
        return False


def main(cache, source=None):
    digest = cache.with_suffix(".sha256")
    if source:
        # Only reached after application.sh and its evidence collector exited successfully.
        raw = source.read_bytes()
        if not matches(raw):
            return False
        cache.write_bytes(raw)
        digest.write_text(sha256(raw).hexdigest())
        return True
    try:
        raw = cache.read_bytes()
        return sha256(raw).hexdigest().encode() == digest.read_bytes() and matches(raw)
    except OSError:
        return False


if __name__ == "__main__":
    sys.exit(0 if main(*map(Path, sys.argv[1:])) else 1)
