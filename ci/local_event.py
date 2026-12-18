from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

EVENTS = {"local_start", "local_end", "full_start", "lock_start", "lock_end",
          "review_start", "review_end", "push"}


def record(event, started="", result=""):
    issue = os.environ.get("DARWINDEX_ISSUE", "")
    if not re.fullmatch("[1-9][0-9]{0,9}", issue) or event not in EVENTS:
        sys.exit("Expected DARWINDEX_ISSUE and a known delivery event")
    now = time.monotonic_ns()
    head, base = os.getenv("HEAD_SHA"), os.getenv("BASE_SHA")
    if event in {"review_start", "review_end", "push"} or not (head and base):
        head, base = subprocess.check_output(
            ["git", "rev-parse", "HEAD", "origin/master"], text=True).splitlines()
    if not all(re.fullmatch("[0-9a-f]{40}", sha) for sha in (head, base)):
        sys.exit("Expected full commit IDs")
    row = dict(issue=int(issue), head=head, base=base, event=event,
               at=datetime.now(timezone.utc).isoformat(timespec="milliseconds"))
    if started:
        row["elapsed_ms"] = (now - int(started)) // 1_000_000
    if result:
        row["result"] = int(result)
    path = Path(subprocess.check_output(
        ["git", "rev-parse", "--git-path", f"darwindex-{issue}.jsonl"], text=True).strip())
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(row) + "\n")
    if event in ("lock_start", "local_start"):
        print(now)


if __name__ == "__main__":
    record(*sys.argv[1:])
