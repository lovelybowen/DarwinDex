"""Keep only the last successful full report in this worktree's Git directory."""
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import sys

from evidence import check_results
from inventory import CASES, expected


def environment():
    settings = {name: value for name, value in os.environ.items()
                if name in {"PATH", "CI", "LANG", "TZ", "INSTALL_CHROMIUM", "VERCEL", "PYTHONPATH", "HOME"}
                or name.upper().startswith(("NODE_", "NPM_CONFIG_", "DOCKER_", "NEXT_", "PLAYWRIGHT_",
                                            "NITRO_", "SUPABASE_", "VERCEL_", "LC_"))}
    digest = sha256(json.dumps([sys.version, settings], sort_keys=True).encode())

    def stamp(path):
        info = path.lstat()
        digest.update(repr((str(path), info.st_ino, info.st_size, info.st_ctime_ns)).encode())

    def installed(directory):
        for entry in sorted(os.scandir(directory), key=lambda item: item.name):
            if entry.is_dir(follow_symlinks=False):
                if entry.name not in {".cache", ".nitro", ".vite", ".vite-temp"}:
                    installed(entry.path)
            else:
                stamp(Path(entry.path))

    for name in ("node", "npm", "python3", "docker", "bash"):
        executable = shutil.which(name)
        if executable:
            stamp(Path(executable).resolve())
    user_config = Path(os.getenv("NPM_CONFIG_USERCONFIG", Path.home() / ".npmrc"))
    if user_config.is_file():
        stamp(user_config.resolve())
    cache = Path(os.getenv("XDG_CACHE_HOME", Path.home() / ".cache"))
    browsers = Path(os.getenv("PLAYWRIGHT_BROWSERS_PATH", cache / "ms-playwright"))
    for chromium in sorted(browsers.glob("chromium*")):
        if chromium.is_dir():
            installed(chromium)
    for workspace in [Path("."), *sorted(Path(".").glob("apps/*")),
                      *sorted(Path(".").glob("packages/*")), Path("tools/storybook")]:
        for config in sorted(workspace.glob(".env*")):
            if config.is_file():
                stamp(config.resolve())
        modules = workspace / "node_modules"
        if modules.is_dir():
            installed(modules)
    return digest.hexdigest()


def matches(report):
    try:
        return (
            report["passed"] is True and report["exit_code"] == 0
            and report["profile"] == "application" and report["part"] == "all" and report["missing"] == []
            and report["run"] is None and report["merge"] is None
            and report["head"] == os.environ["HEAD_SHA"] and report["base"] == os.environ["BASE_SHA"]
            and check_results("application", report["node"], report["browser"], report["phases"]) == ([], [])
            and report["migrations"] == CASES["migration"]
            and report["node"]["tests"] == expected("node").total()
            and report["browser"]["expected"] == expected("application").total()
        )
    except (ValueError, TypeError, KeyError, AttributeError):
        return False


def main(cache, fingerprint, source=None):
    digest = cache.with_suffix(".sha256")
    if source:
        # Only reached after application.sh and its evidence collector exited successfully.
        report = json.loads(Path(source).read_bytes())
        if not matches(report):
            return False
        raw = json.dumps(dict(report, environment=fingerprint), indent=2).encode()
        cache.write_bytes(raw)
        digest.write_text(sha256(raw).hexdigest())
        return True
    try:
        raw = cache.read_bytes()
        report = json.loads(raw)
        return (sha256(raw).hexdigest().encode() == digest.read_bytes() and matches(report)
                and report.get("environment") == fingerprint)
    except (OSError, ValueError):
        return False


if __name__ == "__main__":
    if sys.argv[1:] == ["--environment"]:
        print(environment())
    else:
        sys.exit(0 if main(Path(sys.argv[1]), *sys.argv[2:]) else 1)
