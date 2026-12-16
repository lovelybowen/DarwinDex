"""Check only files in the Git index, never local experiments or credentials."""
from pathlib import Path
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
        if path.is_relative_to("poc") or path.suffix.lower() != ".md":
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
    if sys.argv[1:] != ["baseline"]:
        sys.exit("Expected baseline")
    tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
    files = [Path(p) for p in tracked if p]
    baseline(files)
