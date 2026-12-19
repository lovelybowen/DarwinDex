import os
import re

import verify
from inventory import CASES


BUSINESS = re.compile(
    r"(?:apps/api/(?:src|workflows)|packages/(?:ai|jobs|contracts))/(?:[\w-]+/)*[\w-]+(?:\.d)?\.ts"
    r"|apps/api/src/database\.types\.ts|tests/fixtures/growth\.ts"
    r"|packages/contracts/(?:player|admin)\.json"
    r"|supabase/migrations/[0-9]{14}_[a-z0-9_]+\.sql"
)


def tier(changes):
    if not changes or verify.STOP != frozenset():
        return "full"
    selected = "baseline"
    for path, risk in changes.items():
        if risk and risk != verify.WRITE_RISK:
            return "full"
        if path in verify.OFFLINE_TESTS:
            continue
        profile = verify.profile_for([path])
        if profile == "docs":
            continue
        if (profile in verify.FRONTENDS or path == "packages/ui/action.module.css"
                or BUSINESS.fullmatch(path) or path in CASES["node"]):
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
    changes = verify.change_set(raw)
    if verify.browser_append(changes, base, head):
        del changes[verify.INVENTORY]
    return tier(changes)


if __name__ == "__main__":
    print(local_scope(os.environ["BASE_SHA"], os.environ["HEAD_SHA"]))
