# App Template (zipped)

`app-template.zip` contains the Next.js 16 + React 19 + Tailwind v4 demo app
scaffold. It is shipped as a zip because the Snowflake skill catalog limits each
skill to **50 files**, 2 MB per file, and 10 MB total — the unzipped template
alone is ~40 files.

## Using the template

```bash
unzip -q <SKILL_DIR>/assets/app-template.zip -d {workdir}/app
```

If `unzip` is not available (some Snowflake runtimes):

```python
import zipfile, pathlib
zipfile.ZipFile(pathlib.Path('<SKILL_DIR>') / 'assets' / 'app-template.zip').extractall('{workdir}/app')
```

## Editing the template

1. Unzip into a temp directory:
   ```bash
   mkdir /tmp/app-template && unzip -q assets/app-template.zip -d /tmp/app-template
   ```
2. Make your changes inside `/tmp/app-template/`.
3. Re-zip (from inside the directory so paths stay relative):
   ```bash
   cd /tmp/app-template && zip -r ../../demo-builder/build-demo-app/assets/app-template.zip . -x '*/node_modules/*' '*/.next/*'
   ```
