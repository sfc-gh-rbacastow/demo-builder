# App Template (packed)

`app-template.md` holds the whole Next.js 16 + React 19 + Tailwind v4 demo app
scaffold (36 files) as plain text: each file is a `### FILE: <path>` heading
followed by a fenced block with its exact contents.

It is packed because the Snowflake skill catalog allows at most **50 files per
skill** (2 MB per file, 10 MB total) and **no binary files**.

## Use (Step 7.1)

```bash
python3 <SKILL_DIR>/assets/unpack_template.py <SKILL_DIR>/assets/app-template.md {workdir}/app
```

Then fill the placeholders (see `../references/react-app-patterns.md`).
`unpack_template.py` refuses absolute paths and paths that escape the target
directory, and prints the file count.

## Edit the template (contributors)

```bash
python3 unpack_template.py app-template.md /tmp/tpl
# edit the real files in /tmp/tpl
python3 pack_template.py /tmp/tpl app-template.md
```

`pack_template.py` skips `node_modules/`, `.next/` and `.DS_Store`, and refuses
binary files. Use inline SVG instead of image files.
