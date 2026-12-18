"""Production entry points. All cloud writes follow event and project checks."""
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from nightly import latest_core

REPO = "lovelybowen/DarwinDex"
BUSINESS = ("api", "h5", "admin")
VERSION = r"v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)"
SHA = r"[0-9a-f]{40}"
TOOLS = Path("ci/tools/node_modules").resolve()
BASE_ENV = {key: os.environ[key] for key in ("HOME", "PATH", "RUNNER_TEMP") if key in os.environ}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def setting(name, pattern=r".+"):
    value = os.getenv(name, "")
    require(re.fullmatch(pattern, value), f"Missing or invalid {name}")
    return value


def report(message):
    print(message)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as stream:
            print(f"- {message}", file=stream)


def git(*args):
    return subprocess.check_output(["git", *args], env=BASE_ENV).decode().rstrip("\n")


def validate(mode, event, sha, ref):
    require(re.fullmatch(SHA, sha), "Invalid event SHA")
    if mode == "website":
        require(ref == "refs/heads/master" and event.get("after") == sha and
                not event.get("deleted"), "Expected a master push")
        return ""
    release = event["release"]
    tag = release["tag_name"]
    require(event["action"] == "published" and not release["draft"] and
            not release["prerelease"] and re.fullmatch(VERSION, tag) and
            ref == "refs/tags/" + tag, "Expected a published stable vX.Y.Z release")
    require(git("rev-parse", ref + "^{commit}") == sha, "Release tag moved")
    require(sha in git("rev-list", "--first-parent", "refs/remotes/origin/master").splitlines(),
            "Release must point to a master commit")
    return tag


def github(path, *args):
    return subprocess.check_output(
        ["gh", "api", f"repos/{REPO}/{path}", *args], text=True,
        env={**BASE_ENV, "GH_TOKEN": setting("GH_TOKEN")}).strip()


def check_source(sha, tag):
    if not tag:
        require(github("branches/master", "--jq", ".commit.sha") == sha, "Superseded master push")
        return
    release = json.loads(github("releases/tags/" + tag))
    require(not release["draft"] and not release["prerelease"] and
            release["id"] == json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())["release"]["id"],
            "Release changed or withdrawn")
    require(github("commits/refs%2Ftags%2F" + tag, "--jq", ".sha") == sha, "Release tag moved")


def already_published(sha, tag):
    # A later rollback must not make rerunning an old release deploy it again.
    deployments = github(f"deployments?environment=production&sha={sha}", "--paginate",
                         "--jq", '.[] | [.id, .ref] | @tsv')
    for item in deployments.splitlines():
        number, ref = item.split("\t")
        if ref in (tag, "refs/tags/" + tag, sha):
            states = github(f"deployments/{int(number)}/statuses", "--paginate", "--jq", ".[].state")
            if "success" in states.splitlines():
                return True
    return False


def website_changed(previous, sha):
    if not previous:
        return True
    paths = git("diff", "--no-renames", "--name-only", "-z", previous, sha)
    for path in paths.split("\0"):
        if not path or path.startswith(("docs/", "tests/", "supabase/", ".github/", "ci/", "tools/storybook/")):
            continue
        if path in ("README.md", "AGENTS.md", "GLOSSARY.md", "LICENSE", "playwright.config.ts",
                    ".agents/skills/issue-queue/SKILL.md", ".agents/skills/issue-queue/references/execution.md"):
            continue
        if path.startswith("apps/") and not path.startswith("apps/www/"):
            continue
        return True
    return False


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


HTTP = urllib.request.build_opener(NoRedirect)


def vercel(path, promote=False):
    team = setting("VERCEL_TEAM_ID", r"team_[A-Za-z0-9]+")
    request = urllib.request.Request(
        f"https://api.vercel.com/{path}?teamId={team}",
        method="POST" if promote else "GET",
        headers={"Authorization": "Bearer " + setting("VERCEL_TOKEN")})
    with HTTP.open(request, timeout=30) as response:
        if not promote:
            return json.load(response)


@dataclass(frozen=True)
class Deployment:
    id: str
    sha: str
    tag: str


def deployment(app, deployment_id):
    info = vercel("v13/deployments/" + deployment_id)
    require(info["target"] == "production" and info["projectId"] == project(app) and
            info["readyState"] == "READY", f"Unexpected {app} target or state")
    meta = info.get("meta") or {}
    sha, tag = meta.get("darwindexRevision", ""), meta.get("darwindexVersion", "")
    require(not sha or re.fullmatch(SHA, sha), "Invalid live SHA")
    require(not tag or re.fullmatch(VERSION, tag), "Invalid live version")
    return Deployment(info["id"], sha, tag)


def project(app):
    return setting(app.upper() + "_PROJECT_ID", r"prj_[a-zA-Z0-9]+")


def host(app):
    return setting(app.upper() + "_HOST", r"(?:[a-z0-9-]+\.)+[a-z]{2,}")


def live(app):
    alias = vercel("v4/aliases/" + host(app))
    require(alias["projectId"] == project(app) and not alias.get("redirect"),
            f"Unexpected alias for {app}")
    return deployment(app, alias["deploymentId"])


def preflight(apps):
    require(len({project(a) for a in apps}) == len(apps) == len({host(a) for a in apps}),
            "Each app requires its own project and hostname")
    for app in apps:
        manifest = Path("apps", app, "package.json")
        require(manifest.is_file() and json.loads(manifest.read_text())["scripts"].get("build"),
                f"Missing buildable apps/{app}")
    for app in apps:
        info = vercel("v9/projects/" + project(app))
        require(info["id"] == project(app) and info["accountId"] == setting("VERCEL_TEAM_ID")
                and info["rootDirectory"] == f"apps/{app}" and not info.get("link")
                and info.get("sourceFilesOutsideRootDirectory") and info.get("targets", {}).get("production"),
                f"Expected dedicated, initialized, unlinked {app} project")


def bundle(root, app, sha):
    # Never send runner files, Git credentials, experiments or untracked assets.
    data = subprocess.check_output(["git", "archive", sha, "--", "apps", "packages",
                                    "package.json", "package-lock.json", "tsconfig.json"], env=BASE_ENV)
    with tarfile.open(fileobj=BytesIO(data)) as archive:
        for entry in archive:
            parts = Path(entry.name).parts
            require((entry.isfile() or entry.isdir()) and
                    not any(p.startswith(".env") or p == ".vercel" for p in parts),
                    "Unexpected deployment input")
        archive.extractall(root, filter="data")
    public = root / "apps" / app / "public"
    public.mkdir(exist_ok=True)
    (public / "revision.json").write_text(json.dumps({"app": app, "sha": sha}))


def probe(app, domain, sha):
    headers = {"Cache-Control": "no-cache"}
    bypass = os.getenv(app.upper() + "_BYPASS")
    if bypass and domain != host(app):
        headers["x-vercel-protection-bypass"] = bypass
    url = f"https://{domain}/revision.json?sha={sha}"
    expected = {"app": app, "sha": sha} if sha else {"app": app, "bootstrap": True}
    with HTTP.open(urllib.request.Request(url, headers=headers), timeout=10) as response:
        require(json.load(response) == expected, f"Wrong {app} revision")
    if not sha:
        return
    if app == "api":
        probe_sessions(domain, headers)
        return
    with HTTP.open(urllib.request.Request(f"https://{domain}/", headers=headers), timeout=10) as response:
        require(response.status == 200, f"Unexpected {app} smoke result")
        if app == "www":
            require(b'href="https://app.darwindex.app/"' in response.read(), "Missing H5 link")


def probe_sessions(domain, headers):
    player, admin = ("https://" + host(app) for app in ("h5", "admin"))
    for role, allowed, other in (("player", player, admin), ("admin", admin, player)):
        for origin, status, code in ((allowed, 401, "unauthorized"), (other, 403, "forbidden")):
            request = urllib.request.Request(f"https://{domain}/v1/{role}/session",
                                             headers={**headers, "Origin": origin})
            try:
                with HTTP.open(request, timeout=10):
                    raise RuntimeError(f"Unexpected anonymous {role} access")
            except urllib.error.HTTPError as error:
                with error:
                    require(error.code == status and json.load(error).get("code") == code,
                            f"Unexpected {role} session response")
                    cors = error.headers.get("Access-Control-Allow-Origin")
                    if origin == allowed:
                        require(cors == allowed and error.headers.get("Access-Control-Allow-Credentials") == "true",
                                f"Missing credentialed CORS for {role}")
                    else:
                        require(cors not in (other, "*"), f"Unexpected {role} CORS")


def probe_root():
    # Do not send any project bypass token to the redirector.
    try:
        with HTTP.open("https://darwindex.app/", timeout=10):
            raise RuntimeError("Expected root redirect")
    except urllib.error.HTTPError as error:
        with error:
            require(error.code == 308 and error.headers.get("Location") == "https://" + host("www") + "/",
                    "Unexpected website redirect")


def stage(app, sha, tag):
    cli = TOOLS / "@vercel/vc-native-linux-x64/bin/vercel"
    args = [cli, "deploy", "--prod", "--skip-domain", "--yes", "--meta", "darwindexRevision=" + sha]
    if tag:
        args += ["--meta", "darwindexVersion=" + tag]
    env = {**BASE_ENV, "VERCEL_PROJECT_ID": project(app), "VERCEL_ORG_ID": setting("VERCEL_TEAM_ID"),
           "VERCEL_TOKEN": setting("VERCEL_TOKEN"), "VERCEL_TELEMETRY_DISABLED": "1", "CI": "1"}
    with tempfile.TemporaryDirectory() as directory:
        bundle(Path(directory), app, sha)
        url = subprocess.check_output(args, cwd=directory, env=env, text=True, timeout=900).strip()
    require(re.fullmatch(r"https://[a-z0-9-]+\.vercel\.app", url), "Unexpected candidate URL")
    domain = url.removeprefix("https://")
    result = deployment(app, domain)
    require((result.sha, result.tag) == (sha, tag), f"Wrong {app} candidate metadata")
    probe(app, domain, sha)
    return result


def migrate(first):
    ref = setting("SUPABASE_PROJECT_REF", r"[a-z0-9]{20}")
    pool = setting("DB_POOLER", r"aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com")
    url = f"postgresql://postgres.{ref}@{pool}:5432/postgres?sslmode=require"
    args = [TOOLS / "@supabase/cli-linux-x64/bin/supabase", "db", "push",
            "--skip-vault", "--db-url", url, "--yes"]
    env = {**BASE_ENV, "PGPASSWORD": setting("DB_PASSWORD")}
    for extra in (["--dry-run"], []):
        subprocess.run(args + extra, env=env, check=True, timeout=300)
    report("Migration history checked and pending migrations applied")
    scripts = ["ci/check-internal.sql"]
    if first:
        scripts.insert(0, "ci/first-release.sql")
    for script in scripts:
        subprocess.run([args[0], "db", "query", "--db-url", url, "--file", script],
                       env=env, check=True, timeout=60)
    report("Verified closed player registration and guest intake")


def promote(app, target):
    vercel(f"v10/projects/{project(app)}/promote/{target.id}", promote=True)
    for _ in range(30):
        try:
            if live(app).id == target.id:
                if target.sha or app in BUSINESS:
                    probe(app, host(app), target.sha)
                return
        except (OSError, ValueError, RuntimeError):
            pass
        time.sleep(3)
    raise RuntimeError(f"Promotion or live verification failed for {app}")


def publish(sha, tag):
    apps = BUSINESS if tag else ("www",)
    check_source(sha, tag)
    if tag and already_published(sha, tag):
        report(f"{tag} already succeeded, skipping")
        return
    preflight(apps)
    previous = {app: live(app) for app in apps}
    for app, old in previous.items():
        report(f"{app} before: {old.id} {old.sha or 'bootstrap'} {old.tag}")
        if old.sha or app in BUSINESS:
            probe(app, host(app), old.sha)
        if tag and old.tag:
            require(tuple(map(int, old.tag[1:].split("."))) <= tuple(map(int, tag[1:].split("."))),
                    "Refusing a release older than the live version")
            require(old.tag != tag or old.sha == sha, "A version cannot change commits")
    if not tag and not website_changed(previous["www"].sha, sha):
        report("No website changes since the verified live revision")
        return
    plan = [a for a in apps if (previous[a].sha, previous[a].tag) != (sha, tag)]
    if not plan:
        report("Requested version is already live")
        return
    if tag:
        # A failed publish job can be retried without rerunning validate.
        report(latest_core(lambda path: json.loads(github(path))))
        migrate(all(not old.sha for old in previous.values()))
    builds = {app: stage(app, sha, tag) for app in plan}
    attempted = []
    try:
        for app in plan:
            check_source(sha, tag)
            require(live(app) == previous[app], f"Concurrent change to {app}")
            attempted.append(app)
            promote(app, builds[app])
        for app in apps:
            current = live(app)
            require(current == builds.get(app, previous[app]), f"Unexpected live {app}")
            probe(app, host(app), sha)
            if app == "www":
                probe_root()
            report(f"{app} verified: {current.id} {sha} {tag}")
    except BaseException:
        for app in reversed(attempted):
            try:
                current = live(app)
                if current == builds[app]:
                    promote(app, previous[app])
                    report(f"Restored {app} to {previous[app].id}")
                else:
                    report(f"Check {app} manually, promotion may be pending or changed externally")
            except Exception:
                report(f"Manual recovery required for {app}")
        raise


if __name__ == "__main__":
    mode, = sys.argv[1:]
    require(mode in ("validate", "release", "website"), "Unknown deployment mode")
    require(os.environ["GITHUB_REPOSITORY"] == REPO and
            os.environ["GITHUB_EVENT_NAME"] == ("push" if mode == "website" else "release"),
            "Unexpected repository or event")
    sha = os.environ["GITHUB_SHA"]
    tag = validate(mode, json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text()),
                   sha, os.environ["GITHUB_REF"])
    if mode != "validate":
        require(git("rev-parse", "HEAD") == sha, "Checkout changed")
        publish(sha, tag)
