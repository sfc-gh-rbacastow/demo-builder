#!/usr/bin/env python3
"""Unpack app-template.md into a directory of real files.

Usage: python3 unpack_template.py [<template.md>] <target_dir>

The packed format is a header followed by, for each file:
    ### FILE: <relative/path>
    <fence><optional lang>
    <exact file contents>
    <fence>
where <fence> is a run of 4+ backticks or tildes (longer than any run inside
the file). Paths that are absolute or escape the target dir are refused.
"""
import pathlib
import re
import sys

FILE_RE = re.compile(r"^### FILE: (.+?)\s*$")
FENCE_RE = re.compile(r"^(`{4,}|~{4,})[^`~]*$")


def parse(text):
    lines = text.split("\n")
    files, i = [], 0
    while i < len(lines):
        m = FILE_RE.match(lines[i])
        if not m:
            i += 1
            continue
        path = m.group(1)
        i += 1
        while i < len(lines) and not lines[i].strip():
            i += 1
        f = FENCE_RE.match(lines[i]) if i < len(lines) else None
        if not f:
            sys.exit(f"error: no opening fence after FILE: {path}")
        fence = f.group(1)
        i += 1
        body = []
        while i < len(lines) and lines[i] != fence:
            body.append(lines[i])
            i += 1
        if i >= len(lines):
            sys.exit(f"error: unterminated fence for FILE: {path}")
        i += 1
        files.append((path, "\n".join(body) + "\n" if body else ""))
    return files


def safe_target(root, rel):
    p = pathlib.PurePosixPath(rel)
    if p.is_absolute() or ".." in p.parts or rel.startswith(("/", "\\")) or ":" in p.parts[0]:
        sys.exit(f"error: refusing unsafe path: {rel}")
    dest = (root / p).resolve()
    if root != dest and root not in dest.parents:
        sys.exit(f"error: path escapes target: {rel}")
    return dest


def main(argv):
    here = pathlib.Path(__file__).resolve().parent
    if len(argv) == 2:
        md, target = here / "app-template.md", argv[1]
    elif len(argv) == 3:
        md, target = pathlib.Path(argv[1]), argv[2]
    else:
        sys.exit(__doc__)
    root = pathlib.Path(target).resolve()
    files = parse(md.read_text(encoding="utf-8"))
    if not files:
        sys.exit("error: no files found in template")
    dests = [(safe_target(root, rel), body) for rel, body in files]  # validate all first
    for dest, body in dests:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(body, encoding="utf-8")
    print(f"unpacked {len(dests)} files into {root}")


if __name__ == "__main__":
    main(sys.argv)
