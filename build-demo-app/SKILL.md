---
name: build-demo-app
description: "Child of demo-builder (Phase 7, the last build step). Build and deploy a branded React (Next.js) demo app with a Cortex Agent chatbot to Snowflake App Runtime. Runs standalone given a demo spec .md path. Use when: demo-builder reaches Phase 7, or user has agents ready and wants the demo app. Triggers: demo app, build demo app, branded demo app."
parent_skill: demo-builder
---

Requires: spec `## Environment`, `## App`, `## Branding`, `### Phase 5: AI layer` (agent FQNs), GOLD tables (`### Phase 2`/`### Phase 3`, or `### Phase 0` for BYO), and `### Phase 6` done or skipped. Uses `### Phase 7a: App scaffold (background)` if present; if 7a is missing or failed, scaffolds itself.
Produces: API routes wired to the agents, the build, the deployed app URL. Writes `### Phase 7: Demo app` and appends `-- Phase 7` SQL/commands to the log.
Standalone: point me at a demo spec .md.

# Build Demo App (demo-builder Phase 7)

Deploy a branded React app to Snowflake App Runtime. This is the last build step.

## When to Use

- Invoked by `demo-builder` after `build-ai-layer` completes
- User already has a semantic view and agents and wants the app only

## Prerequisites

- Cortex Agent(s) created and tested (FQN known)
- Gold tables the dashboard tabs will query
- Customer name, warehouse, active Snowflake connection
- Snow CLI v3.27.0 (`snow --version`) and Node.js

**Load** `references/react-app-patterns.md`.

**Order is fixed:** Phase 6 architecture diagrams finish first, the app is last. The scaffold and branding (Steps 7.1-7.2) may already exist from the background subagent `demo-builder` launched at intake: check `### Phase 7a` in the spec and `{workdir}/app` first. Routes, agent wiring and deploy (7.3-7.5) are never done in the background.

## Workflow

### Phase 7: React app (last build step)

Start only after Phase 6 is complete (or Architecture diagrams = OFF). The app is the last thing built; nothing else waits on it.

### Step 7.1: Scaffold from template (done in background as Phase 7a if possible)

Skip if `### Phase 7a` shows Status done and `{workdir}/app` exists.

Copy `<SKILL_DIR>/assets/app-template/` to `{workdir}/app`. It provides Next.js 16 + React 19 + Tailwind v4 + shadcn/ui, the SSE chatbot (thought process, typewriter, Vega-Lite charts, data tables, chat history), a tab-based SPA, a theme toggle, a Snowflake SDK helper, and `app.yml`.

Fill every `<PLACEHOLDER>` in the copied files using values from the demo spec. See `references/react-app-patterns.md` for the full placeholder table. Key files to fill:
- `app.yml` — `<CUSTOMER_UPPER>`, `<USERNAME>`, `<WAREHOUSE>`, `<APP_TITLE>`, `<APP_DESCRIPTION>`, `<LOGO_FILE>`
- `app/globals.css` — `<BRAND_PRIMARY>`, `<BRAND_NAV_BG>`, `<BRAND_ACCENT>`
- `lib/constants.ts` — `<APP_TITLE>`, `<APP_SUBTITLE>`, `<LOGO_FILE>`, brand colors in `CHART_COLORS`
- `app/api/agent/route.ts` — `<AGENT_DB>`, `<AGENT_SCHEMA>`, `<AGENT_NAME>`
- `components/chat-sidebar.tsx` — `<CHAT_STORAGE_KEY>`
- `app/layout.tsx` — `<APP_DESCRIPTION>`

Do NOT rewrite `chat-sidebar.tsx` from scratch. The SSE parser, Vega-Lite rendering, typewriter effect, and thought-process display are battle-tested; only fill the placeholder and adjust branding.

### Step 7.2: Brand the app (done in background as Phase 7a if possible)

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

```bash
cd "<project_folder>/<app_folder>" && npm run build && snow app deploy --connection <active_connection>
```

Deploy immediately after a successful build and verify yourself that the app loads at the returned URL and the chatbot answers.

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
