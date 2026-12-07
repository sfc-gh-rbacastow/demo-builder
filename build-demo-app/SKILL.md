---
name: build-demo-app
description: "Child of demo-builder (Phase 7, the last build step). Build and deploy a branded React (Next.js) demo app with a Cortex Agent chatbot to Snowflake App Runtime. Runs standalone given a demo spec .md path. Use when: demo-builder reaches Phase 7, or user has agents ready and wants the demo app. Triggers: demo app, build demo app, branded demo app."
parent_skill: demo-builder
---

Requires: spec `## Environment`, `## App`, `## Branding`, `### Phase 5: AI layer` (agent FQNs), GOLD tables (`### Phase 2`/`### Phase 3`, or `### Phase 0` for BYO). Scaffolds, brands, wires and deploys the app.
Produces: API routes wired to the agents, the build, the deployed app URL. Writes `### Phase 7: Demo app` and appends `-- Phase 7` SQL/commands to the log.
Standalone: point me at a demo spec .md.

# Build Demo App (demo-builder Phase 7)

Deploy a branded React app to Snowflake App Runtime. When Architecture diagrams is ON, Phase 6 runs before the deploy (Step 7.5) so the app ships with its Architecture tab.

## When to Use

- Invoked by `demo-builder` after `build-ai-layer` completes
- User already has a semantic view and agents and wants the app only

## Prerequisites

- Cortex Agent(s) created and tested (FQN known)
- Gold tables the dashboard tabs will query
- Customer name, warehouse, active Snowflake connection
- Snow CLI v3.27.0 (`snow --version`) and Node.js

**Load** `references/react-app-patterns.md`.

**Order is fixed:** Steps 7.1-7.4 can start once GOLD is loaded; Step 7.5 (deploy) runs after Phase 5 and, when Architecture diagrams is ON, after Phase 6.

## Workflow

### Phase 7: React app (last build step)

demo-builder runs Steps 7.1-7.4 as a background subagent once GOLD is loaded, using the semantic view and agent names and pages from the spec's `## Plan` (`../SKILL.md` § Phase Order, App track). The subagent stops before deploying. After Phase 5 and Phase 6, the main thread copies the diagram into the app, then runs Step 7.5 (deploy) and Step 7.6 (ladder). Standalone, start after Phase 5 is complete, and run Phase 6 first if a diagram is wanted.

### Where the app runs

By default the app is hosted in Snowflake on **Snowflake App Runtime**: an APPLICATION SERVICE (named by `app.yml` → `name`, e.g. `<CUSTOMER_UPPER>_APP`) running on Snowpark Container Services, **serverless by default**: the template's `app.yml` (v2) sets `compute_resource: SERVERLESS` so a forgotten demo deploy stays cheap. The build itself runs as an SPCS job service. If the serverless pre-checks in Step 7.5 fail, it falls back to the managed compute pool. Deploy plus warm-up takes about 5 minutes before the URL responds; say so whenever you report the URL. The intake echo also carries this warning: "Your mileage may vary on the app's appearance and usability. It depends on the quality and shape of the generated data."

If the spec says `## App` → `Mode: local mode` (chosen at STOP 1 because the snow connection couldn't be fixed), do Steps 7.1-7.4, then follow § Local mode instead of Step 7.5's deploy.

### Step 7.1: Scaffold from template

The app template is packed into one plain-text file, `<SKILL_DIR>/assets/app-template.md`, because the skill catalog allows at most 50 files per skill and no binary files. Unpack it into the working directory:

```bash
python3 <SKILL_DIR>/assets/unpack_template.py <SKILL_DIR>/assets/app-template.md {workdir}/app
```

It prints the file count (37). The template provides Next.js 16 + React 19 + Tailwind v4 + shadcn/ui, the SSE chatbot (thought process, typewriter, Vega-Lite charts, data tables, chat history), a tab-based SPA with an Architecture tab, a theme toggle, a Snowflake SDK helper, and `app.yml`.

> **Contributors:** never hand-edit `app-template.md`. Unpack, edit the real files, then pack:
> ```bash
> python3 assets/unpack_template.py assets/app-template.md /tmp/tpl
> # ... edit /tmp/tpl ...
> python3 assets/pack_template.py /tmp/tpl assets/app-template.md
> ```

Fill every `<PLACEHOLDER>` in the copied files using values from the demo spec. See `references/react-app-patterns.md` for the full placeholder table. Key files to fill:
- `app.yml` — `<CUSTOMER_UPPER>`, `<DATABASE>` (the demo DB), `<WAREHOUSE>`, `<APP_TITLE>`, `<APP_DESCRIPTION>`, `<LOGO_FILE>`
- `app/globals.css` — `<BRAND_PRIMARY>`, `<BRAND_NAV_BG>`, `<BRAND_ACCENT>`
- `lib/constants.ts` — `<APP_TITLE>`, `<APP_SUBTITLE>`, `<LOGO_FILE>`, brand colors in `CHART_COLORS`
- `app/api/agent/route.ts` — `<AGENT_DB>`, `<AGENT_SCHEMA>`, `<AGENT_NAME>`
- `components/chat-sidebar.tsx` — `<CHAT_STORAGE_KEY>`
- `app/layout.tsx` — `<APP_DESCRIPTION>`

Do NOT rewrite `chat-sidebar.tsx` from scratch. The SSE parser, Vega-Lite rendering, typewriter effect, and thought-process display are battle-tested; only fill the placeholder and adjust branding.

### Step 7.2: Brand the app

Use the colors, logo and tone in `## Branding` and the title in `## App`. If a value is `pending-research`, read the research brief; otherwise use the defaults in `../shared/conventions.md`. Save the logo to `public/`. Update:
- `app/globals.css` — brand CSS variables
- `lib/constants.ts` — `APP_TITLE`, `LOGO_SRC`, `CHART_COLORS`
- `public/` — logo and favicon
- `app/layout.tsx` — metadata

**Extracting brand colors from the company website** (when `## Branding` has no colors yet). One pass with `curl`, no browser needed:

```bash
U=https://www.<company>.com
curl -sL "$U" -o /tmp/home.html
for c in $(grep -oE 'href="[^"]+\.css' /tmp/home.html | sed 's/href="//'); do
  [[ $c == /* ]] && c="$U$c"; curl -sL "$c"
done > /tmp/all.css
for i in $(grep -oE "@import url\('[^']+'\)" /tmp/all.css | sed -E "s/@import url\('\.?//;s/'\)//"); do
  curl -sL "$U/styles$i"
done >> /tmp/all.css
grep -oiE -- '--(brand|primary|accent|color-[a-z]+)[a-z0-9-]*:\s*#[0-9a-f]{3,8}' /tmp/all.css | sort -u | head -20
```

If the grep returns nothing, the CSS may come from a CDN on another domain: fetch the full-URL `<link>` tags in the homepage instead. The logo is usually an inline `<svg>` in the homepage `<header>`/`<nav>`; extract it, or download the logo image URL. If neither colors nor logo are found, fall back to Snowflake blue `#29B5E8` and a text badge. Write the colors and logo path to `## Branding` in the spec.

### Step 7.3: Customize tabs

Build the tabs listed in `## App` (default Chat + Dashboard + template defaults), tied to the persona outcomes in `## Personas & questions`, e.g. Dashboard, Forecast (if ML), What-If, Model Performance (if ML), Inventory, Customer Analytics. Each view has a component and an API route.

**Architecture tab** (template default, always last): `components/tabs/architecture.tsx` fetches `public/architecture.html`, keeps only its `.sf-arch` styles and markup (no scripts or `on*` handlers, links open in a new tab) and renders it inline. It needs no API route or SQL. Keep it when Architecture diagrams is ON; when OFF, remove the tab entry and component. If the file is missing it shows "not generated yet", so a build before Phase 6 still compiles.

### Step 7.4: Update API routes

- `/api/agent/route.ts` — agent FQN and database references
- `/api/dashboard/route.ts` and others — SQL against the customer's gold tables

### Step 7.5: Build and deploy

**Architecture page first** (Architecture diagrams ON): Phase 6 must be done. Copy the diagram into the app, then check it landed:
```bash
cp {workdir}/demo-architecture.html {workdir}/app/public/architecture.html && grep -c 'class="sf-arch"' {workdir}/app/public/architecture.html
```
The app's URL doesn't exist until the first deploy, so in this copy the app card links to `/` (Phase 6 writes it that way). After deploy, put the real URL in the standalone `{workdir}/demo-architecture.html` only.

**Use `npm install` (not `npm ci`)** — the template may not have a lockfile. Make sure `app.yml`'s install step also uses `npm install`.

**Run long commands in the background** (see `../shared/execution-rules.md` § 5):
```bash
mkdir -p {workdir}/logs && cd {workdir}/app && npm install --include=dev --no-audit --no-fund > {workdir}/logs/npm.log 2>&1; echo EXIT $? >> {workdir}/logs/npm.log
```
Poll with `tail -3 {workdir}/logs/npm.log`. Then:
```bash
cd {workdir}/app && npx tsc --noEmit -p . > {workdir}/logs/tsc.log 2>&1; echo EXIT $? >> {workdir}/logs/tsc.log
```
Type errors must be zero. Then build and deploy:
```bash
cd {workdir}/app && npm run build > {workdir}/logs/build.log 2>&1; echo EXIT $? >> {workdir}/logs/build.log
snow connection test --connection <conn>   # re-test right before deploy, in the foreground
snow app deploy --help | grep -q -- --skip-certs-check && echo SERVERLESS_CLI_OK   # serverless pre-check
snow app deploy --connection <conn> --role <OWNER_ROLE> > {workdir}/logs/deploy.log 2>&1; echo EXIT $? >> {workdir}/logs/deploy.log
```
**App objects live in the demo DB, owned by the demo's owner role.** The template's `app.yml` deploys to `<DB>.PUBLIC`, never the user's personal `USER$<login>` database, and pins `code_stage`, `artifact_repo` and `build_job_location` there too. No pre-creation is needed: the CLI (re)creates the code stage for the upload and **drops it once the build completes**, creates the artifact repo if missing, and runs the build job in `<DB>.PUBLIC`. Log the deploy in the SQL log as a comment (`-- snow app deploy --role <OWNER_ROLE>`; creates <APP> service + <APP>_REPO in <DB>.PUBLIC).

Always pass `--role <OWNER_ROLE>` (the role that built the demo, usually ACCOUNTADMIN) to `snow app deploy`, so the service and artifact repo are owned by that role, not by whatever role the connection defaults to. Do not set `execute_as_role`: on a standard database the owning role is the execution role. `code_stage` must not point at a personal database (the deploy fails). After deploy, confirm with `SHOW APPLICATION SERVICES IN SCHEMA <DB>.PUBLIC` (`owner` = owner role, `database_name` = `<DB>`) and `SHOW ARTIFACT REPOSITORIES IN SCHEMA <DB>.PUBLIC`. Verified 2026-12-04 on CLI 3.34.0 (managed compute pool).
**Serverless pre-checks (before the first deploy).** `compute_resource` is **write-once**: it is fixed when the service is first created, and changing it later means dropping and recreating the service. So settle it before the first `snow app deploy`:

1. **CLI:** `snow app deploy --help` must list `--skip-certs-check`. If it doesn't, the CLI predates serverless support (e.g. 3.28.0 lacks it): tell the user to upgrade the Snowflake CLI, or fall back.
2. **Account parameters:** the CLI checks `ENABLE_EAA_FOR_CNG_INGRESS`, `ENABLE_OAUTH_DELEGATED_PROXY_FLOW` and `FEATURE_APPLICATION_SERVICE_COMPUTE_RESOURCE_SERVERLESS` at deploy time, before the service is created. These are usually not visible to `SHOW PARAMETERS`, so the CLI's prerequisite error is the check. If it reports a disabled parameter, tell the user verbatim, then fall back.
3. **Fallback (tell the user, never silently):** say "Serverless isn't available here (<reason>); deploying on the default managed compute pool instead." Then set `compute_resource: MANAGED_COMPUTE_POOL` in `app.yml` (or delete the line if the CLI is too old to read it) and re-run the deploy. Record `Compute: managed compute pool (serverless unavailable: <reason>)` in `### Phase 7`.
4. **First serverless deploy in an account:** if the CLI says certificate provisioning started, the deploy stops by design; issuance can take up to three hours. Tell the user and re-run the same deploy later, or fall back as in 3 if the demo can't wait. Never add `--skip-certs-check` unless the user asks.

Serverless apps have **no event table**: logs come from `snow app events` with no time window, or `SYSTEM$GET_APPLICATION_SERVICE_LOGS`, plus `DESCRIBE APPLICATION SERVICE` for status. CPU, memory and restart history aren't available.

Re-test the connection immediately before `snow app deploy` (foreground, never backgrounded): a cached browser token may have expired since preflight. If it fails or opens a browser login, stop and ask the user to run `! snow connection test --connection <conn>` or switch to a PAT/keypair connection, then re-test. Deploy takes ~4-5 min (server-side build + endpoint provisioning). **While it runs:** assemble the runbooks and write the Phase F storyline. Poll deploy status with `tail -3 {workdir}/logs/deploy.log`.

**Route file rule:** Next.js route files (`app/api/*/route.ts`) may only export HTTP handlers (`GET`, `POST`, etc.) and `config`. Never export helper functions or constants from route files — put them in `lib/`.

**Multi-agent support:** if both a general agent and role-scoped agent were created, the template's `lib/constants.ts` should define an `AGENTS` map with per-agent paths and suggested questions. The chat sidebar picks the active agent from a selector.

### Local mode (last resort only)

Use only when STOP 1 recorded `Mode: local mode`. The app runs on the user's machine with the Next.js dev server. It is **local only, not shareable, stops when the terminal closes, and not hosted in Snowflake.** Needs Node 22+ (`node --version`).

`lib/snowflake.ts` already supports local dev: with no SPCS token it reads `~/.snowflake/connections.toml` (connection chosen by `SNOWFLAKE_CONNECTION_NAME`, else the file's default) and passes it to the Node SDK pool. Pin the port with `-p 3000`, because a `PORT` env var otherwise overrides it.

```bash
cd {workdir}/app && npm install --include=dev --no-audit --no-fund > {workdir}/logs/npm.log 2>&1; echo EXIT $? >> {workdir}/logs/npm.log
cd {workdir}/app && SNOWFLAKE_CONNECTION_NAME=<conn> nohup npm run dev -- -p 3000 > {workdir}/logs/dev.log 2>&1 &
```

Poll `{workdir}/logs/dev.log` for `Ready in`, then open `http://localhost:3000`.

**Authentication** (browser OAuth path verified with snowflake-sdk 3.4.0, Next.js 16, Node 26 on macOS; PAT/keypair not exercised in that test):
- **PAT or keypair connection:** standard non-interactive SDK auth, so it should run unattended. Prefer it, and confirm with the first page load.
- **Browser OAuth (`oauth_authorization_code` / `externalbrowser`):** the Node SDK runs the browser login on the first query, opening the user's default browser on the machine where the dev server runs, and caches the token in `~/Library/Caches/Snowflake/credential_cache_v1.json` (`client_store_temporary_credential = true`). Later queries and restarts reuse the cached token without a prompt until it expires. So: the dev server must run on the user's own desktop session, and the user completes the browser login once when the first page loads data. If a backgrounded start hangs on the first query, have the user run it themselves in the foreground: `! cd {workdir}/app && SNOWFLAKE_CONNECTION_NAME=<conn> npm run dev -- -p 3000`.
- On the Snowflake runtime (no local desktop), local mode is not available.

Record `App: local mode` (URL `http://localhost:3000`) in `### Phase 7` and in the final summary. Skip the App Runtime URL, `snow app deploy`, `snow app events`, and other deploy-only checks. The ladder starts at rung 2 (API SQL) and runs rungs 4-5 against `http://localhost:3000`.

### Step 7.6: Verification ladder

After deploy, climb this ladder and report the highest rung reached in the Phase 7 outputs:

1. **Events check:** `snow app events` (no time window) shows `Ready` with no stack traces, and `DESCRIBE APPLICATION SERVICE` shows it running. Serverless has no event table, so use live logs only. (Hosted only; skipped in local mode.)
2. **API SQL check:** each API route's SQL executes directly in Snowflake and returns the expected KPI values.
3. **Agent smoke test:** each agent answers a sample question via `DATA_AGENT_RUN` (see `../build-ai-layer/references/ai-layer.md` § Agent Smoke Test).
4. **Browser screenshot:** a browser snapshot shows tabs rendered and KPIs non-empty, with no console errors. When Architecture diagrams is ON, the Architecture tab shows the diagram (not the "not generated yet" card).
5. **Chat verification:** the chat panel streams an answer with a chart in the browser.

If rungs 4-5 are not possible (browser unavailable, per the spec's preflight results), say so and ask the user to load the URL and confirm: "The app is deployed at `<URL>`. I verified rungs 1-3 (events, API SQL, agent smoke test). Browser tools are unavailable, so I could not verify the UI renders correctly. Please open the URL and confirm the tabs, KPIs, and chat panel work." Never claim the app works without at least rung 3.

**Which role the app uses:** `querySnowflake` runs with the service (owner) token, i.e. the owner role, which the policies treat as unmasked/all rows — so by default the UI shows **unmasked data**. When Governance ran, set the app's query role to `{DB}_ANALYST` (masked, all rows) so the UI demonstrates masking; `{DB}_ANALYST` already has the semantic view and agent grants from Phase 5. Alternatives: `callersRights: true` in `lib/snowflake.ts` so masking follows the viewer's role; a role-switcher between `{DB}_ANALYST` and `{DB}_ENGINEER`; or the Phase 2c demo proof query in the chat. Record the choice in the Phase 7 outputs.

No separate stop here. The deployment result goes into the final review below.

### Final review

Write `### Phase 7: Demo app` to the spec (Status, mode — hosted or `App: local mode` — compute (`serverless` or `managed compute pool` with the fallback reason), service name, app URL with the ~5-minute warm-up note or `http://localhost:3000`, query role, chatbot check result), then return to `demo-builder`. The orchestrator assembles the runbooks and presents the final review (STOP 3 of 3). When run standalone, present the URL and check result.

## Troubleshooting

### App deployment fails
1. Check `app.yml` for YAML errors.
2. Read the `snow app deploy` error output.
3. The deploying role needs, on `<DB>.PUBLIC`: CREATE APPLICATION SERVICE, CREATE SERVICE (build job), CREATE ARTIFACT REPOSITORY, and READ/WRITE on the code stage; plus USAGE on the warehouse. ACCOUNTADMIN as DB owner has all of these.
6. Deploy landed in `USER$<login>`: `app.yml` still has `database: USER$...` or no `database:`. Set it to the demo DB, then drop the old service and redeploy (`execute_as_role` and `compute_resource` can't be altered in place).
4. Missing Tailwind styles usually mean `postcss.config.mjs` is absent.
5. Run `npm run build` locally first to catch compile errors.

## Stopping Points

- None in this skill. The final review (STOP 3 of 3) is run by `demo-builder`.

## Output

- Branded React app hosted on Snowflake App Runtime, serverless by default (APPLICATION SERVICE on SPCS; URL responds ~5 min after deploy), or `App: local mode` on `http://localhost:3000`

Next: return to `demo-builder` for the runbook and final review.
