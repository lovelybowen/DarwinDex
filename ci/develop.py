"""Publish only the current develop commit to two independent Vercel previews."""
import base64
import io
import json
import os
import re
import subprocess
import tarfile
import time
import urllib.error
import urllib.parse
import urllib.request

APPS = ("api", "h5")
ROOTS = ["apps/api", "apps/h5", "packages", "poc/card-detail/fonts",
         "package.json", "package-lock.json", "tsconfig.json"]


def command(*args):
    return subprocess.check_output(args, text=True).strip()


def affected(paths, app):
    # Each app compares against its own live revision, including skipped/failed releases.
    for path in paths:
        if path.startswith(("docs/", "catalog/", "tests/")) or path in (
            "README.md", "AGENTS.md", "GLOSSARY.md", "LICENSE"
        ):
            continue
        if path.startswith("apps/") and not path.startswith(f"apps/{app}/"):
            continue
        if path.startswith("poc/") and not (app == "h5" and path.startswith("poc/card-detail/fonts/")):
            continue
        if path.startswith("supabase/") and app != "api":
            continue
        return True
    return False


def bundle(sha, app):
    # Use Git objects only. Never upload runner files, secrets, or untracked assets.
    archive = subprocess.check_output(["git", "archive", sha, "--", *ROOTS])
    files = []
    with tarfile.open(fileobj=io.BytesIO(archive)) as tree:
        for entry in tree:
            if entry.isdir():
                continue
            if not entry.isfile() or "/.env" in entry.name:
                raise ValueError("Unexpected file in deployment bundle")
            data = tree.extractfile(entry).read()
            files.append(dict(file=entry.name, encoding="base64",
                              data=base64.b64encode(data).decode()))
    files.append(dict(file=f"apps/{app}/public/revision.json",
                      data=json.dumps(dict(app=app, sha=sha)), encoding="utf-8"))
    return files


def vercel(path, body=None, missing_ok=False):
    query = urllib.parse.urlencode({"teamId": os.environ["VERCEL_TEAM_ID"]})
    url = "https://api.vercel.com/" + path + "?" + query
    req = urllib.request.Request(url, headers={
        "Authorization": "Bearer " + os.environ["VERCEL_TOKEN"],
        "Content-Type": "application/json",
    }, data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        if missing_ok and error.code == 404:
            return None
        message = json.load(error).get("error", {}).get("code", "unknown")
        raise RuntimeError(f"Vercel {path}: {error.code} {message}") from None


def host(app):
    value = os.environ[app.upper() + "_HOST"]
    if not re.fullmatch(r"[a-z0-9-]+-develop-[a-z0-9-]+\.vercel\.app", value):
        raise ValueError("Expected a fixed develop alias")
    return value


def project(app):
    return os.environ["VERCEL_" + app.upper() + "_PROJECT_ID"]


def live(app):
    ref = vercel("v4/aliases/" + host(app), missing_ok=True)
    if ref is None:
        return None
    if ref["projectId"] != project(app):
        raise RuntimeError(f"Unexpected project for {app}")
    info = vercel("v13/deployments/" + ref["deploymentId"])
    if info.get("target") or info["projectId"] != project(app):
        raise RuntimeError("Expected a preview deployment")
    sha = info["meta"]["darwindexRevision"]
    if not re.fullmatch("[a-f0-9]{40}", sha):
        raise ValueError("Missing revision on live deployment")
    return info["id"], sha


def needs_build(app, current, sha):
    if not current:
        return True
    old = current[1]
    if subprocess.run(["git", "merge-base", "--is-ancestor", old, sha]).returncode:
        return True
    paths = command("git", "diff", "--no-renames", "--name-only", "-z", old, sha)
    return affected(paths.rstrip("\0").split("\0"), app) if paths else False


def wait_for_revision(domain, app, sha):
    for attempt in range(18):
        try:
            url = f"https://{domain}/revision.json?expected={sha}&n={attempt}"
            with urllib.request.urlopen(url, timeout=10) as resp:
                if resp.url == url and json.load(resp) == dict(sha=sha, app=app):
                    print(f"{app} https://{domain} {sha}", flush=True)
                    return
        except (OSError, ValueError):
            pass
        time.sleep(3)
    raise RuntimeError(f"Could not verify running {app} revision on {domain}")


def candidate(app, sha):
    config = vercel("v9/projects/" + project(app))
    if (config["rootDirectory"] != f"apps/{app}" or config.get("link")
            or config["accountId"] != os.environ["VERCEL_TEAM_ID"]):
        raise RuntimeError("Expected dedicated, unlinked preview project")
    # Vercel can assign Production to the first deployment of a new project.
    if not config.get("targets", {}).get("production"):
        raise RuntimeError("Initialize the project before sending application sources")
    created = vercel("v13/deployments", {
        "project": config["id"], "name": config["name"], "files": bundle(sha, app),
        "monorepoManager": "npm",
        "projectSettings": {"rootDirectory": f"apps/{app}", "sourceFilesOutsideRootDirectory": True},
        "meta": {"darwindexRevision": sha},
        "gitMetadata": {"commitRef": "develop", "commitSha": sha},
    })
    deployment = created["id"]
    if created.get("target"):
        raise RuntimeError("Unexpected target for " + deployment)
    print("Building", app, deployment, flush=True)
    for _ in range(120):
        data = vercel("v13/deployments/" + deployment)
        if data.get("target") or data["projectId"] != config["id"]:
            raise RuntimeError("Unexpected deployment target")
        if data["readyState"] == "READY":
            wait_for_revision(data["url"], app, sha)
            return deployment
        if data["readyState"] in ("ERROR", "CANCELED"):
            raise RuntimeError(f"{app} build failed, inspect {deployment}")
        time.sleep(5)
    raise TimeoutError(deployment)


def check_head(sha):
    head = command("gh", "api", "repos/lovelybowen/DarwinDex/branches/develop", "--jq", ".commit.sha")
    if sha != head:
        raise RuntimeError("A newer develop revision exists, stopping this release")


def assign(app, deployment):
    vercel(f"v2/deployments/{deployment}/aliases", {"alias": host(app)})


def release(sha):
    check_head(sha)
    previous = {app: live(app) for app in APPS}
    plan = [app for app in APPS if needs_build(app, previous[app], sha)]
    print("Affected projects:", plan, flush=True)
    builds = {app: candidate(app, sha) for app in plan}
    changed = []
    try:
        for app in APPS:
            if app in builds:
                check_head(sha)
                if live(app) != previous[app]:
                    raise RuntimeError(f"{app} alias changed during the build")
                changed.append(app)
                assign(app, builds[app])
            expected = sha if app in builds else previous[app][1]
            wait_for_revision(host(app), app, expected)
        if plan:
            subprocess.run(["node", "ci/develop-smoke.mjs"], check=True, timeout=240,
                           env={k: v for k, v in os.environ.items()
                                if k not in ("VERCEL_TOKEN", "GH_TOKEN")})
        if "GITHUB_STEP_SUMMARY" in os.environ:
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as out:
                for app in APPS:
                    rev = sha if app in builds else previous[app][1]
                    print(f"- [{app}](https://{host(app)}) `{rev}`", file=out)
                print("Controlled cat smoke passed" if plan else "No application changes", file=out)
    except BaseException:
        for app in reversed(changed):
            if not previous[app]:
                print(f"Initial release of {app} has no previous version", flush=True)
                continue
            try:
                current = live(app)
                if current and current[0] == builds[app]:
                    assign(app, previous[app][0])
                    wait_for_revision(host(app), app, previous[app][1])
            except Exception:
                print(f"Rollback of {app} needs manual verification", flush=True)
        raise


if __name__ == "__main__":
    release(command("git", "rev-parse", "HEAD"))
