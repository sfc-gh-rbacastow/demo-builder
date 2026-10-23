#!/usr/bin/env python3
"""Pack a directory of text files into app-template.md (reverse of unpack_template.py).

Usage: python3 pack_template.py <source_dir> <output.md>

Skips node_modules/, .next/, .git/ and .DS_Store. Refuses binary files
(the skill catalog does not accept them). Each file gets a fence of
backticks longer than any backtick run inside it.
"""
import pathlib
import re
import sys

SKIP_DIRS = {"node_modules", ".next", ".git"}
SKIP_FILES = {".DS_Store"}
LANG = {".ts": "ts", ".tsx": "tsx", ".mjs": "js", ".js": "js", ".json": "json",
        ".css": "css", ".md": "markdown", ".yml": "yaml", ".yaml": "yaml"}

HEADER = """# App Template (packed)

Next.js 16 + React 19 + Tailwind v4 demo app scaffold, packed into one
markdown file because the Snowflake skill catalog allows at most 50 files per
skill and no binary files. Do not edit by hand; unpack it, edit the real
files, and pack it again:

    python3 unpack_template.py app-template.md /tmp/tpl
    python3 pack_template.py /tmp/tpl app-template.md

Each file below is a `### FILE: <path>` heading followed by a fenced block
holding the exact file contents.
"""


def main(argv):
    if len(argv) != 3:
        sys.exit(__doc__)
    src, out = pathlib.Path(argv[1]).resolve(), pathlib.Path(argv[2])
    files = sorted(
        p for p in src.rglob("*")
        if p.is_file() and p.name not in SKIP_FILES
        and not SKIP_DIRS.intersection(p.relative_to(src).parts)
    )
    parts = [HEADER]
    for p in files:
        rel = p.relative_to(src).as_posix()
        raw = p.read_bytes()
        if b"\0" in raw:
            sys.exit(f"error: binary file not allowed: {rel}")
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            sys.exit(f"error: non-UTF-8 file not allowed: {rel}")
        longest = max((len(m) for m in re.findall(r"`+", text)), default=0)
        fence = "`" * max(4, longest + 1)
        body = text[:-1] if text.endswith("\n") else text
        if not text:
            parts.append(f"### FILE: {rel}\n\n{fence}\n{fence}\n")
        else:
            parts.append(f"### FILE: {rel}\n\n{fence}{LANG.get(p.suffix, '')}\n{body}\n{fence}\n")
    out.write_text("\n".join(parts), encoding="utf-8")
    print(f"packed {len(files)} files into {out}")


if __name__ == "__main__":
    main(sys.argv)
