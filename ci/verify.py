"""PR scope and final decision. Inputs come from git and GitHub Actions."""
import json
import os
import re
import subprocess
from pathlib import Path
import sys

REQUIRED = {"baseline", "dependencies"}
FRONTENDS = {"www", "h5", "admin"}
FOCUSED_FILES = {
    "app": {".ts", ".tsx", ".css", ".otf", ".ttf"},
    "public": {".png", ".svg", ".webp", ".txt"},
}
ASSETS = {".css", ".otf", ".ttf"} | FOCUSED_FILES["public"]


def browser_owner(file):
    # Direct ownership matters: H5 runs the www tests too, but does not own them.
    from inventory import CASES

    if not file.name.endswith(".spec.ts") or file.is_symlink() or not file.is_file():
        return None
    name = file.relative_to("tests").as_posix()
    owners = [app for app in FRONTENDS if name in CASES[app]]
    if len(owners) != 1 or not CASES[owners[0]][name]:
        return None
    app = owners[0]
    if not name.startswith(f"e2e/{app}/"):
        return None
    return app


def scope(raw):
    # Empty or incomplete diff, shared config and unrecognised paths run everything.
    if not raw.endswith("\0"):
        return ["application"]
    apps = set()
    paths = raw[:-1].split("\0")
    for path in paths:
        file = Path(path)
        if file.as_posix() != path or ".." in file.parts:
            return ["application"]
        name = file.name
        if name.endswith((".lock", ".lockb")) or name in {
            "package.json", "package-lock.json", "npm-shrinkwrap.json",
            "pnpm-lock.yaml", "DESIGN.md",
        }:
            return ["application"]
        if path.startswith("docs/") or path in {"AGENTS.md", "GLOSSARY.md", "README.md"}:
            continue
        if path.startswith("tests/"):
            owner = browser_owner(file)
            if owner is None:
                return ["application"]
            apps.add(owner)
            continue
        parts = path.split("/")
        if (len(parts) < 4 or parts[0] != "apps" or parts[1] not in FRONTENDS
                or file.suffix not in FOCUSED_FILES.get(parts[2], ())):
            return ["application"]
        if ({"test", "tests", "__tests__"}.intersection(parts[3:-1])
                or {"test", "spec", "config"}.intersection(file.stem.split("."))):
            return ["application"]
        apps.add(parts[1])
    return sorted(apps) if len(apps) <= 1 else ["application"]


STOP = frozenset()
INVENTORY = "ci/test-cases.json"
WRITE_RISK = "identity, privacy or write risk"
OFFLINE_TESTS = {
    "ci/timing.py": {"test_timing", "test_cycle"},
    "ci/issue_queue.py": {"test_issue_queue", "test_delivery"},
    "ci/test_timing.py": {"test_timing"},
    "ci/test_issue_queue.py": {"test_issue_queue"},
    "ci/test_delivery.py": {"test_delivery"},
}
BEHAVIOR = {
    "docs": "links and instructions", "offline": "timing and queue replay",
    "www": "WEB-01 and H5 entry", "h5": "ACC-01, player and camera", "admin": "ADM-01 and isolation",
    "application": "all applications, contracts and migrations",
}
WRITE_ENTRYPOINTS = {
    "apps/h5/app/page.tsx",
    "apps/admin/app/page.tsx",
    "apps/h5/app/_features/dex/dex-reader.tsx",
}
RISK = re.compile(r"(?:^|[-/.])(session|auth|login|sign-in|scan|billing|refund|privacy|permission|"
                  r"observations|profile-client|profile-data|collection-client|discard)(?:[-/.]|$)", re.I)


def change_set(raw):
    if not raw.endswith(b"\0"):
        return {}
    fields = raw[:-1].split(b"\0")
    if len(fields) % 2:
        return {}
    paths = {}
    for meta, name in zip(fields[::2], fields[1::2]):
        match = re.fullmatch(rb":(\d{6}) (\d{6}) [a-f0-9]{40} [a-f0-9]{40} ([AMDT])", meta)
        if not match or not name or os.fsdecode(name) in paths:
            return {}
        old, new, status = match.groups()
        path = os.fsdecode(name)
        if {old, new} - {b"100644", b"100755", b"000000"}:
            reason = "non-regular file"
        elif status == b"D" and profile_for([path]) != "docs":
            reason = "deleted or moved source"
        elif path in WRITE_ENTRYPOINTS or (path.startswith("apps/") and RISK.search(path)):
            reason = WRITE_RISK
        elif path.startswith("docs/") and Path(path).suffix not in {".md", ".png", ".svg", ".webp", ".jpg", ".pdf"}:
            reason = "unknown document type"
        else:
            reason = None
        paths[path] = reason
    return paths


def git(*args):
    return subprocess.check_output(["git", *args])


def cumulative_changes(target, nightly):
    base, head, merge = target["base"], target["head"], target["merge"]
    if not nightly:
        parents = git("show", "-s", "--format=%P", merge).decode().split()
        if parents != [target["parent"], head]:
            sys.exit("Preview parents changed")
    diff = ("diff", "--raw", "--no-renames", "--no-abbrev", "-z")
    paths = change_set(git(*diff, base, merge))
    if not nightly:
        original = change_set(git(*diff, f"{base}...{head}"))
        if not original or not paths:
            paths = {}
        else:
            for path, risk in original.items():
                paths[path] = risk or paths.get(path)
    return paths


def profile_for(paths):
    selected = scope("".join(path + "\0" for path in paths))
    return selected[0] if selected else "docs"


def browser_append(paths, base, head):
    if INVENTORY not in paths or any(paths.values()):
        return None
    app = profile_for(paths.keys() - {INVENTORY})
    if app not in FRONTENDS:
        return None

    def unique(pairs):
        if len(dict(pairs)) != len(pairs):
            raise ValueError("Ambiguous inventory")
        return dict(pairs)

    try:
        before, after = (json.loads(git("show", f"{ref}:{INVENTORY}"), object_pairs_hook=unique)
                         for ref in (base, head))
    except (ValueError, subprocess.CalledProcessError):
        return None
    if not isinstance(before, dict) or not isinstance(after, dict):
        return None
    old, new = before.pop(app, None), after.pop(app, None)
    if (before != after or not isinstance(old, dict) or not isinstance(new, dict)
            or old.keys() != new.keys() or old == new):
        return None
    for name, titles in old.items():
        proposed = new[name]
        if titles == proposed:
            continue
        if (f"tests/{name}" not in paths or not isinstance(titles, list) or not titles
                or not isinstance(proposed, list) or proposed[:len(titles)] != titles
                or not all(isinstance(t, str) and t.strip() for t in proposed)
                or len(set(proposed)) != len(proposed)):
            return None
    return app


def full_reason(path):
    if path == INVENTORY:
        return "test inventory change"
    if path.startswith(("ci/", ".github/")):
        return "verification or workflow change"
    if path.startswith("tests/"):
        return "shared fixture or unregistered test"
    if path.startswith(("apps/api/", "supabase/")):
        return "API or database change"
    if path.startswith("packages/"):
        return "shared package"
    return "configuration or unrecognized input"


def selection(paths, escalation, append=None):
    reasons = []
    groups = set()
    modules = set()
    triggers = {}
    unsafe = False
    for path, risk in paths.items():
        if path in OFFLINE_TESTS:
            group = "offline"
            modules.update(OFFLINE_TESTS[path])
        else:
            group = profile_for([path])
        groups.add(group)
        behavior = BEHAVIOR[group]
        if risk:
            if risk == WRITE_RISK and group in FRONTENDS and Path(path).suffix in ASSETS:
                risk = "risk keyword in a style or static asset"
            else:
                unsafe = True
        if group == "application":
            behavior = f"{append} browser inventory append" if append and path == INVENTORY else full_reason(path)
        if risk or group in ("application", "offline"):
            triggers[path] = risk or ("offline tool" if group == "offline" else behavior)
        if group == "offline" and path.startswith("ci/test_"):
            behavior = "review previous and new assertions"
        reasons.append([path, group, risk or behavior])
    if not paths:
        reasons.append(["*", "application", "empty or incomplete diff"])
    if escalation:
        reasons.append(["*", "application", "review requested full verification"])
    stopped = (not isinstance(STOP, frozenset) or not STOP <= BEHAVIOR.keys() | {"all"}
               or "all" in STOP or bool(groups & STOP))
    if stopped:
        reasons.append(["*", "application", "stop switch"])
    forced = not paths or escalation or stopped
    required = "application" if forced or any(paths.values()) else profile_for(paths)
    profiles = groups - {"offline", "docs"}
    if forced or unsafe:
        suggested = "application"
    elif append:
        suggested = append
    elif not profiles:
        suggested = "offline" if "offline" in groups else "docs"
    else:
        suggested = next(iter(profiles)) if len(profiles) == 1 else "application"
    if len(groups & FRONTENDS) > 1:
        for path, group, _ in reasons:
            if group in FRONTENDS:
                triggers.setdefault(path, "multiple frontends")
    return dict(required=required, suggested=suggested, reasons=reasons,
                triggers=triggers, baseline_modules=sorted(modules), stopped=stopped)


def plan(target, *, nightly=False):
    from evidence import checks, execution
    from inventory import digest, reviewed_cases

    base, head, merge = target["base"], target["head"], target["merge"]
    cases = reviewed_cases(git("show", f"{merge}:ci/test-cases.json"))
    paths = cumulative_changes(target, nightly)
    escalation = git("log", "-1", "--format=%H", "--grep=^Verification-Risk:", "-i", f"{base}..{head}")
    selected = selection(paths, escalation, browser_append(paths, base, merge))
    required = "application" if nightly else selected["required"]
    result = execution(target, required, cases, nightly=nightly)
    suggested = selected["suggested"]
    proposal = set(result["checks"] if suggested == required and not nightly else checks(suggested, cases))
    if suggested in FRONTENDS and all(group == "docs" or group == suggested and Path(path).suffix in ASSETS
                                      for path, group, _ in selected["reasons"]):
        proposal -= {"data", "node"}
    return dict(selected, **result, suggested_jobs=sorted(proposal), sampled=int(digest(target), 16) % 10 == 0)


def nightly_plan():
    return plan(dict(base=os.environ["BASE_SHA"], head=os.environ["HEAD_SHA"],
                     merge=os.environ["GITHUB_SHA"]), nightly=True)


def summary(result):
    def label(path):
        return re.sub(r"[^a-zA-Z0-9_./*-]", "?", path)[:160]

    lines = [f"#### Verification v{result['version']} · {result['id']}",
             f"Required **{result['required']}** · shadow only **{result['suggested']}** · "
             f"sample {result['sampled']} · stopped {result['stopped']}",
             "Baseline and dependency review remain mandatory on PRs.",
             "Shadow application jobs: " + (", ".join(result["suggested_jobs"]) or "none")]
    if result["baseline_modules"]:
        lines.append("Expected in baseline: " + ", ".join(result["baseline_modules"]))
    if "regression" not in result["checks"] and sorted(result["checks"]) != result["suggested_jobs"]:
        lines.append("ADR 0018 keeps all required jobs until independent verification and sampling pass.")
    if result["required"] == "application":
        lines.append("#### Full verification triggers")
        if "regression" in result["checks"]:
            lines.append("- Nightly always runs the complete suite.")
        for path, _, reason in result["reasons"]:
            if path == "*":
                lines.append(f"- {reason}")
        causes = {}
        for path, reason in result["triggers"].items():
            causes.setdefault(reason, []).append(label(path))
        for reason, files in causes.items():
            names = ", ".join(f"`{name}`" for name in files[:3])
            lines.append(f"- {reason} ({len(files)}) · {names}")
    for part, job in result["checks"].items():
        count = job.get("count", job.get("node", 0) + job.get("browser", 0))
        lines.append(f"- {part} · {', '.join(job['phases'])} · {count} cases · "
                     f"{len(job.get('screens', []))} PNG")
    for path, group, reason in result["reasons"][:80]:
        lines.append(f"- `{label(path)}` · {group} · {reason}")
    if len(result["reasons"]) > 80:
        lines.append(f"- {len(result['reasons']) - 80} further paths included")
    return "\n".join(lines)


def stamp(result):
    from inventory import digest

    return digest([result, os.environ["GITHUB_RUN_ID"], os.environ["GITHUB_RUN_ATTEMPT"]])


def report(needs, result):
    from evidence import identity

    expected = REQUIRED | {"build", "data", "node", "browser", "camera", "management"}
    if needs.keys() != expected:
        sys.exit(f"Missing or unexpected jobs: {sorted(expected ^ needs.keys())}")
    for name in REQUIRED:
        if needs[name]["result"] != "success":
            sys.exit(f"Required job failed: {name}")
    baseline = needs["baseline"]["outputs"]
    profile = result["required"]
    if (baseline.get("stamp") != stamp(result) or
            json.loads(baseline["scope"]) != ([] if profile == "docs" else [profile])):
        sys.exit("Stale or inconsistent verification plan")
    links = set()
    for part in sorted(expected - REQUIRED):
        job = needs[part]
        print(f"{part}: {job['result']}")
        if part not in result["checks"]:
            if job["result"] != "skipped":
                sys.exit(f"Unexpected job: {part}")
            continue
        outputs = job.get("outputs", {})
        artifact = outputs.get("artifact")
        prefix = f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}/artifacts/"
        if (job["result"] != "success" or not artifact or artifact in links
                or not artifact.startswith(prefix) or not artifact[len(prefix):].isdecimal()
                or json.loads(outputs.get("receipt") or "null") != identity(result, part)):
            sys.exit(f"Missing or inconsistent evidence: {part}")
        links.add(artifact)
        print(f"{outputs.get('evidence', '')} · [Report]({artifact})")


if __name__ == "__main__":
    if sys.argv[1] == "scope":
        print(json.dumps(scope(sys.stdin.read())))
    elif sys.argv[1] in ("plan", "report"):
        from evidence import candidate

        result = plan(candidate())
        print(summary(result))
        if sys.argv[1] == "report":
            report(json.load(sys.stdin), result)
        else:
            target = result["candidate"]
            profile = result["required"]
            selected = json.dumps([] if profile == "docs" else [profile])
            print(f"Head {target['head']}, base {target['base']}, merge {target['merge']}, additional checks {selected}")
            with open(os.environ["GITHUB_OUTPUT"], "a") as output:
                print("scope=" + selected, file=output)
                print("stamp=" + stamp(result), file=output)
    else:
        sys.exit("Expected scope, plan or report")
