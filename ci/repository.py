"""Check only files in the Git index, never local experiments or credentials."""
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote, urlsplit


def baseline(files):
    from markdown_it import MarkdownIt

    parser = MarkdownIt().enable("table")
    for path in files:
        if ("private" in path.parts or path.suffix.lower() in {".pem", ".key", ".p12", ".pfx"}
                or (path.name.startswith(".env") and path.name != ".env.example")
                or path.name in {"id_rsa", "id_ed25519", ".netrc", "credentials.json"}):
            sys.exit(f"Sensitive path: {path}")
        if path.suffix.lower() != ".md":
            continue
        for token in parser.parse(path.read_text(encoding="utf-8")):
            for child in token.children or []:
                target = child.attrGet("href") or child.attrGet("src")
                if not target:
                    continue
                url = urlsplit(target)
                if url.scheme or url.netloc or not url.path:
                    continue
                dest = unquote(url.path)
                base = Path(".") if dest.startswith("/") else path.parent
                local = (base / dest.lstrip("/")).resolve()
                if not local.is_relative_to(Path.cwd()) or not local.exists():
                    sys.exit(f"{path}: broken link to {dest}")


if __name__ == "__main__":
    tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
    files = [Path(p) for p in tracked if p]
    if sys.argv[1] == "baseline":
        baseline(files)
    elif sys.argv[1] == "catalog":
        for path in files:
            if path.is_relative_to("catalog") and path.suffix == ".json":
                print(f"Checking {path}")
                json.loads(path.read_text(encoding="utf-8"))
    elif sys.argv[1] == "prototype":
        for path in files:
            if not path.is_relative_to("poc"):
                continue
            if path.suffix in {".mjs", ".js"}:
                subprocess.run(["node", "--check", path], check=True)
            elif path.suffix == ".py":
                compile(path.read_bytes(), str(path), "exec")
            elif path.suffix == ".html":
                for code in re.findall(r"<script>(.*?)</script>", path.read_text(), re.S):
                    subprocess.run(["node", "--check"], input=code, text=True, check=True)
    else:
        sys.exit("Unknown mode")
