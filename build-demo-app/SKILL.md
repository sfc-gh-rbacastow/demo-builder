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

The app template is shipped as a zip (to stay within the skill catalog's 50-file limit). Unzip it into the working directory:

```bash
unzip -q <SKILL_DIR>/assets/app-template.zip -d {workdir}/app
```

If `unzip` is not available:

```python
import zipfile, pathlib
zipfile.ZipFile(pathlib.Path('<SKILL_DIR>') / 'assets' / 'app-template.zip').extractall('{workdir}/app')
```

The template provides Next.js 16 + React 19 + Tailwind v4 + shadcn/ui, the SSE chatbot (thought process, typewriter, Vega-Lite charts, data tables, chat history), a tab-based SPA, a theme toggle, a Snowflake SDK helper, and `app.yml`.

> **Contributors:** to edit the template, unzip it, make changes, and re-zip:
> ```bash
> cd /tmp/app-template && zip -r <path-to>/assets/app-template.zip . -x '*/node_modules/*' '*/.next/*'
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
Type errors (excluding `__tests__/`) must be zero. Then build and deploy:
```bash
cd {workdir}/app && npm run build > /tmp/build.log 2>&1; echo EXIT $? >> /tmp/build.log
snow app deploy --connection <conn> > /tmp/deploy.log 2>&1; echo EXIT $? >> /tmp/deploy.log
```
Deploy takes ~4-5 min (server-side build + endpoint provisioning). **While it runs:** build the Phase 6 architecture diagram and assemble runbooks. Poll deploy status with `tail -3 /tmp/deploy.log`.

**Route file rule:** Next.js route files (`app/api/*/route.ts`) may only export HTTP handlers (`GET`, `POST`, etc.) and `config`. Never export helper functions or constants from route files — put them in `lib/`.

**Multi-agent support:** if both a general agent and role-scoped agent were created, the template's `lib/constants.ts` should define an `AGENTS` map with per-agent paths and suggested questions. The chat sidebar picks the active agent from a selector.

**Verification:** after deploy, run the verification ladder in `references/app-verification.md`. Report the highest rung reached in the Phase 7 outputs.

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
