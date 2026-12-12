"""Check the architecture handbook with Python 3.10+ and Git. No application build required."""

from collections import Counter
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[3]
DOCS = ROOT / "docs/architecture"


def module_directory(source):
    """Strip the language package root while retaining the handbook hierarchy."""
    if source.is_relative_to("src"):
        return source.parent.relative_to("src")
    if source.is_relative_to("web/src"):
        return source.parent.relative_to("web/src")
    if source.is_relative_to("web/delivery"):
        return source.parent.relative_to("web")
    if source.is_relative_to("delivery/verification/http/fixtures"):
        return Path("delivery/verification/http")
    if source.is_relative_to("delivery"):
        return source.parent
    return None  # Tool-specific manifests, workflow definitions and deployment assets.


def routes():
    """Read literal Axum registrations, including chained method routers."""
    for subsystem, module in (("runtime", "main"), ("storage", "receiver")):
        source = (ROOT / "src/server" / subsystem / module / "mod.rs").read_text(encoding="utf-8")
        for block in source.split(".route(")[1:]:
            # Exclude service setup and unrelated functions after the last route.
            block = re.split(r"\n    }|\n}|\n        \.(?:layer|with_state|merge)\(", block)[0]
            path = re.match(r'\s*"([^"]+)"', block)
            if not path:
                raise ValueError(f"Unknown route syntax in {module}")
            methods = re.findall(r"\b(get|post|put|delete|patch|any)\(\s*([\w:]+|\|\|)", block)
            if not methods:
                raise ValueError(f"No method found for {path[1]}")
            for verb, handler in methods:
                if handler == "||":
                    handler = "inline"
                if "::" not in handler:
                    handler = f"{module}::{handler}"
                yield verb.upper(), path[1], handler


def check():
    owners = Counter()
    surfaces = Counter()
    for page in DOCS.rglob("*.md"):
        body = page.read_text(encoding="utf-8")
        for link in re.findall(r"\]\(([^)]+)\)", body):
            if "://" not in link and not (page.parent / link.split("#")[0]).exists():
                yield f"{page}: broken link {link}"
        if page.name != "README.md":
            continue
        if "## Contract" not in body or "```mermaid\n" not in body:
            yield f"{page}: missing contract or diagram"
        if page.parent != DOCS:
            parent = page.parent.parent / "README.md"
            if not parent.exists() or f"]({page.parent.name}/README.md)" not in parent.read_text(encoding="utf-8"):
                yield f"{page}: missing parent link from {parent}"
        for link in re.findall(r"^- Implementation \[[^\]]+\]\(([^)]+)\)", body, re.M):
            source = (page.parent / link).resolve().relative_to(ROOT)
            owners[source.as_posix()] += 1
            unit = page.parent.relative_to(DOCS)
            directory = module_directory(source)
            if directory is not None and directory != unit:
                yield f"{source}: expected specification in {directory}, found {unit}"
            if source.suffix == ".rs":
                for method, path in re.findall(r"^- `([A-Z]+) (/[^`]+)`$", body, re.M):
                    surfaces[method, path, unit.name] += 1

    sources = subprocess.check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "--",
         "src", "web/src", "delivery", "web/delivery", "deploy",
         ".github/workflows", "Dockerfile", "compose.yaml", "mise.toml", "Cargo.toml",
         "web/*.json", "web/*.mjs", "web/*.ts", "web/index.html"],
        cwd=ROOT, text=True,
    )
    for name in set(sources.splitlines()) | set(owners):
        if "__pycache__" in Path(name).parts or not (ROOT / name).is_file():
            continue
        if owners[name] != 1:
            yield f"{name}: expected one implementation link, found {owners[name]}"

    catalog = (DOCS / "server/routes.md").read_text(encoding="utf-8")
    documented = Counter(re.findall(
        r"^\| `(\w+)` \| `([^`]+)` \| `([^`]+)` \|", catalog, re.M
    ))
    expected = Counter(routes())
    by_module = Counter((verb, url, handler.split("::")[0]) for verb, url, handler in expected.elements())
    for row in (by_module - surfaces).elements():
        yield f"Missing module HTTP entry {row}"
    for row in (surfaces - by_module).elements():
        yield f"Unexpected module HTTP entry {row}"
    for row in (expected - documented).elements():
        yield f"Missing route {row}"
    for row in (documented - expected).elements():
        yield f"Unexpected route {row}"


if __name__ == "__main__":
    errors = sorted(check())
    if errors:
        sys.exit("\n".join(errors))
    print(f"Architecture checks passed for {len(list(DOCS.rglob('README.md')))} modules "
          f"and {len(list(routes()))} HTTP registrations.")
