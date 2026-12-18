import os

import verify


def tier(changes):
    if not changes or any(changes.values()) or verify.STOP != frozenset():
        return "full"
    selected = "baseline"
    for path in changes:
        if path in verify.PROPOSALS["queue"] or path in verify.PROPOSALS["offline"]:
            continue
        profile = verify.profile_for([path])
        if profile == "docs":
            continue
        if profile in verify.FRONTENDS or path == "packages/ui/action.module.css":
            selected = "static"
        else:
            return "full"
    return selected


def local_scope(base, head):
    if verify.git("merge-base", base, head).decode().strip() != base:
        return "full"
    if verify.git("log", "-1", "--format=%H", "--grep=^Verification-Risk:", "-i", f"{base}..{head}"):
        return "full"
    raw = verify.git("diff", "--raw", "--no-renames", "--no-abbrev", "-z", base, head)
    return tier(verify.change_set(raw))


if __name__ == "__main__":
    print(local_scope(os.environ["BASE_SHA"], os.environ["HEAD_SHA"]))
