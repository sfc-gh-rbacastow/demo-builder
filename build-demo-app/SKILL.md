---
name: build-demo-app
description: "Child of demo-builder. Generate current/future-state architecture diagrams, then build and deploy a branded React (Next.js) demo app with a Cortex Agent chatbot to Snowflake App Runtime as the last build step. Use when: demo-builder reaches Phases 6-7, or user has agents ready and wants the demo app or diagrams. Triggers: demo app, build demo app, branded demo app, demo architecture diagram."
parent_skill: demo-builder
---

# Build Demo App (demo-builder Phases 6-7)

Produce architecture diagrams (Phase 6), then deploy a branded React app to Snowflake App Runtime (Phase 7, the last build step).

## When to Use

- Invoked by `demo-builder` after `build-ai-layer` completes
- User already has a semantic view and agents and wants the app or diagrams only

## Prerequisites

- Cortex Agent(s) created and tested (FQN known)
- Gold tables the dashboard tabs will query
- Customer name, warehouse, active Snowflake connection
- Snow CLI v3.27.0 (`snow --version`) and Node.js

**Load** `../references/architecture-html.md` for Phase 6 and `../references/react-app-patterns.md` for Phase 7.

**Order is fixed:** architecture diagrams first, app last. The architecture HTML may already exist from the background subagent `demo-builder` launched at intake; the app is never started in the background.

## Workflow

### Phase 6: Architecture diagrams (before the app)

When invoked by `demo-builder`, a background subagent started at intake has normally already written both files. Collect it with `agent_output` and wait for it here if it is still running: the app is not started until the diagrams exist. Only regenerate what is missing.

Create two self-contained HTML files:
1. `current-state-architecture.html` — current fragmented landscape with pain points
2. `future-state-architecture.html` — Snowflake-powered future state showing what was built

Use brand colors, accurate source system names, and only what you know. Include stats bars and AI use-case cards in the future state.

### Phase 7: React app (last build step)

Start only after Phase 6 is complete (or Architecture diagrams = OFF). The app is the last thing built; nothing else waits on it.

### Step 7.1: Scaffold from template

Copy `<SKILL_DIR>/../assets/app-template/` to the customer's project folder. It provides Next.js + React + Tailwind v4 + shadcn/ui, the SSE chatbot (thought process, typewriter, charts, chat history), a tab-based SPA, a theme toggle, a Snowflake SDK helper, and `app.yml`.

If `assets/app-template/` contains only its README (not yet populated), stop and tell the user. Do not rewrite `chat-sidebar.tsx` from scratch without their explicit agreement.

### Step 7.2: Brand the app

Web search for the customer's 2-3 brand colors and a transparent logo, and save the logo to `public/`. Update:
- `app/globals.css` — brand CSS variables
- `lib/constants.ts` — `APP_TITLE`, `LOGO_SRC`, `CHART_COLORS`
- `public/` — logo and favicon
- `app/layout.tsx` — metadata

### Step 7.3: Customize tabs

Build 2-4 views tied to the persona outcomes, e.g. Dashboard, Forecast (if ML), What-If, Model Performance (if ML), Inventory, Customer Analytics. Each view has a component and an API route.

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

**MANDATORY STOPPING POINT** (the only stop in this skill): First write the setup/teardown runbooks (see the parent's SQL Runbook section). Then present the app URL with the chatbot check result, the two architecture HTML paths, and the runbook paths together, for one final review.

## Troubleshooting

### App deployment fails
1. Check `app.yml` for YAML errors.
2. Read the `snow app deploy` error output.
3. The deploying role needs CREATE APPLICATION SERVICE and USAGE on the warehouse.
4. Missing Tailwind styles usually mean `postcss.config.mjs` is absent.
5. Run `npm run build` locally first to catch compile errors.

## Stopping Points

- ✋ Final review: app deployment, architecture diagrams and runbook paths together

## Output

- `current-state-architecture.html` and `future-state-architecture.html`
- Branded React app deployed to App Runtime (URL)

Next: the demo build is complete after the final review.
