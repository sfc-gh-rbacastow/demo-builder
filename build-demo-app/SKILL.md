---
name: build-demo-app
description: "Child of demo-builder (Phase 7, the last build step). Build and deploy a branded React (Next.js) demo app with a Cortex Agent chatbot to Snowflake App Runtime. Runs standalone given a demo spec .md path. Use when: demo-builder reaches Phase 7, or user has agents ready and wants the demo app. Triggers: demo app, build demo app, branded demo app."
parent_skill: demo-builder
---

Requires: spec `## Environment`, `## App`, `## Branding`, `### Phase 5: AI layer` (agent FQNs), GOLD tables (`### Phase 2`/`### Phase 3`, or `### Phase 0` for BYO). Scaffolds, brands, wires and deploys the app.
Produces: API routes wired to the agents, the build, the deployed app URL. Writes `### Phase 7: Demo app` and appends `-- Phase 7` SQL/commands to the log.
Standalone: point me at a demo spec .md.

# Build Demo App (demo-builder Phase 7)

Deploy a branded React app to Snowflake App Runtime. Phase 6 (architecture diagram) can run while the app deploys — they don't depend on each other.

## When to Use

- Invoked by `demo-builder` after `build-ai-layer` completes
- User already has a semantic view and agents and wants the app only

## Prerequisites

- Cortex Agent(s) created and tested (FQN known)
- Gold tables the dashboard tabs will query
- Customer name, warehouse, active Snowflake connection
- Snow CLI v3.27.0 (`snow --version`) and Node.js

**Load** `references/react-app-patterns.md`.

**Order is fixed:** the app runs after Phase 5 (AI layer). Phase 6 (architecture diagram) can run in parallel while the app deploys.

## Workflow

### Phase 7: React app (last build step)

Start after Phase 5 is complete. The app is built and deployed; Phase 6 (architecture diagram) can run during the deploy wait.

### Step 7.1: Scaffold from template

The app template is packed into one plain-text file, `<SKILL_DIR>/assets/app-template.md`, because the skill catalog allows at most 50 files per skill and no binary files. Unpack it into the working directory:

```bash
python3 <SKILL_DIR>/assets/unpack_template.py <SKILL_DIR>/assets/app-template.md {workdir}/app
```

It prints the file count (36). The template provides Next.js 16 + React 19 + Tailwind v4 + shadcn/ui, the SSE chatbot (thought process, typewriter, Vega-Lite charts, data tables, chat history), a tab-based SPA, a theme toggle, a Snowflake SDK helper, and `app.yml`.

> **Contributors:** never hand-edit `app-template.md`. Unpack, edit the real files, then pack:
> ```bash
> python3 assets/unpack_template.py assets/app-template.md /tmp/tpl
> # ... edit /tmp/tpl ...
> python3 assets/pack_template.py /tmp/tpl assets/app-template.md
> ```

Fill every `<PLACEHOLDER>` in the copied files using values from the demo spec. See `references/react-app-patterns.md` for the full placeholder table. Key files to fill:
- `app.yml` — `<CUSTOMER_UPPER>`, `<USERNAME>`, `<WAREHOUSE>`, `<APP_TITLE>`, `<APP_DESCRIPTION>`, `<LOGO_FILE>`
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

### Step 7.4: Update API routes

- `/api/agent/route.ts` — agent FQN and database references
- `/api/dashboard/route.ts` and others — SQL against the customer's gold tables

### Step 7.5: Build and deploy

**Use `npm install` (not `npm ci`)** — the template may not have a lockfile. Make sure `app.yml`'s install step also uses `npm install`.

**Run long commands in the background** (see `../shared/execution-rules.md` § 5):
```bash
cd {workdir}/app && npm install --include=dev --no-audit --no-fund > /tmp/npm.log 2>&1; echo EXIT $? >> /tmp/npm.log
```
Poll with `tail -3 /tmp/npm.log`. Then:
```bash
cd {workdir}/app && npx tsc --noEmit -p . > /tmp/tsc.log 2>&1; echo EXIT $? >> /tmp/tsc.log
```
Type errors must be zero. Then build and deploy:
```bash
cd {workdir}/app && npm run build > /tmp/build.log 2>&1; echo EXIT $? >> /tmp/build.log
snow connection test --connection <conn>   # re-test right before deploy, in the foreground
snow app deploy --connection <conn> > /tmp/deploy.log 2>&1; echo EXIT $? >> /tmp/deploy.log
```
Re-test the connection immediately before `snow app deploy` (foreground, never backgrounded): a cached browser token may have expired since preflight. If it fails or opens a browser login, stop and ask the user to run `! snow connection test --connection <conn>` or switch to a PAT/keypair connection, then re-test. Deploy takes ~4-5 min (server-side build + endpoint provisioning). **While it runs:** build the Phase 6 architecture diagram and assemble runbooks. Poll deploy status with `tail -3 /tmp/deploy.log`.

**Route file rule:** Next.js route files (`app/api/*/route.ts`) may only export HTTP handlers (`GET`, `POST`, etc.) and `config`. Never export helper functions or constants from route files — put them in `lib/`.

**Multi-agent support:** if both a general agent and role-scoped agent were created, the template's `lib/constants.ts` should define an `AGENTS` map with per-agent paths and suggested questions. The chat sidebar picks the active agent from a selector.

### Step 7.6: Verification ladder

After deploy, climb this ladder and report the highest rung reached in the Phase 7 outputs:

1. **Events check:** `snow app events` shows `Ready` with no stack traces.
2. **API SQL check:** each API route's SQL executes directly in Snowflake and returns the expected KPI values.
3. **Agent smoke test:** each agent answers a sample question via `DATA_AGENT_RUN` (see `../build-ai-layer/references/ai-layer.md` § Agent Smoke Test).
4. **Browser screenshot:** a browser snapshot shows tabs rendered and KPIs non-empty, with no console errors.
5. **Chat verification:** the chat panel streams an answer with a chart in the browser.

If rungs 4-5 are not possible (browser unavailable, per the spec's preflight results), say so and ask the user to load the URL and confirm: "The app is deployed at `<URL>`. I verified rungs 1-3 (events, API SQL, agent smoke test). Browser tools are unavailable, so I could not verify the UI renders correctly. Please open the URL and confirm the tabs, KPIs, and chat panel work." Never claim the app works without at least rung 3.

**Which role the app uses:** `querySnowflake` runs with the service (owner) token, i.e. the owner role, which the policies treat as unmasked/all rows — so by default the UI shows **unmasked data**. When Governance ran, set the app's query role to `{DB}_ANALYST` (masked, all rows) so the UI demonstrates masking; `{DB}_ANALYST` already has the semantic view and agent grants from Phase 5. Alternatives: `callersRights: true` in `lib/snowflake.ts` so masking follows the viewer's role; a role-switcher between `{DB}_ANALYST` and `{DB}_ENGINEER`; or the Phase 2c demo proof query in the chat. Record the choice in the Phase 7 outputs.

No separate stop here. The deployment result goes into the final review below.

### Final review

Write `### Phase 7: Demo app` to the spec (Status, app URL, chatbot check result), then return to `demo-builder`. The orchestrator assembles the runbooks and presents the final review (STOP 3 of 3). When run standalone, present the URL and check result.

## Troubleshooting

### App deployment fails
1. Check `app.yml` for YAML errors.
2. Read the `snow app deploy` error output.
3. The deploying role needs CREATE APPLICATION SERVICE and USAGE on the warehouse.
4. Missing Tailwind styles usually mean `postcss.config.mjs` is absent.
5. Run `npm run build` locally first to catch compile errors.

## Stopping Points

- None in this skill. The final review (STOP 3 of 3) is run by `demo-builder`.

## Output

- Branded React app deployed to App Runtime (URL)

Next: return to `demo-builder` for the runbook and final review.
