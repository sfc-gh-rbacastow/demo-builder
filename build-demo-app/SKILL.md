---
name: build-demo-app
description: "Child of demo-builder. Build and deploy a branded React (Next.js) demo app with a Cortex Agent chatbot to Snowflake App Runtime, then generate current/future-state architecture diagrams. Use when: demo-builder reaches Phases 6-7, or user has agents ready and wants the demo app or diagrams. Triggers: demo app, build demo app, branded demo app, demo architecture diagram."
parent_skill: demo-builder
---

# Build Demo App (demo-builder Phases 6-7)

Deploy a branded React app to Snowflake App Runtime and produce architecture diagrams.

## When to Use

- Invoked by `demo-builder` after `build-ai-layer` completes
- User already has a semantic view and agents and wants the app or diagrams only

## Prerequisites

- Cortex Agent(s) created and tested (FQN known)
- Gold tables the dashboard tabs will query
- Customer name, warehouse, active Snowflake connection
- Snow CLI v3.27.0 (`snow --version`) and Node.js

**Load** `../references/react-app-patterns.md` for Phase 6 and `../references/architecture-html.md` for Phase 7.

## Workflow

### Step 6.1: Scaffold from template

Copy `<SKILL_DIR>/../assets/app-template/` to the customer's project folder. It provides Next.js + React + Tailwind v4 + shadcn/ui, the SSE chatbot (thought process, typewriter, charts, chat history), a tab-based SPA, a theme toggle, a Snowflake SDK helper, and `app.yml`.

If `assets/app-template/` contains only its README (not yet populated), stop and tell the user. Do not rewrite `chat-sidebar.tsx` from scratch without their explicit agreement.

### Step 6.2: Brand the app

Web search for the customer's 2-3 brand colors and a transparent logo, and save the logo to `public/`. Update:
- `app/globals.css` — brand CSS variables
- `lib/constants.ts` — `APP_TITLE`, `LOGO_SRC`, `CHART_COLORS`
- `public/` — logo and favicon
- `app/layout.tsx` — metadata

### Step 6.3: Customize tabs

Build 2-4 views tied to the persona outcomes, e.g. Dashboard, Forecast (if ML), What-If, Model Performance (if ML), Inventory, Customer Analytics. Each view has a component and an API route.

### Step 6.4: Update API routes

- `/api/agent/route.ts` — agent FQN and database references
- `/api/dashboard/route.ts` and others — SQL against the customer's gold tables

### Step 6.5: Build and deploy

```bash
cd "<project_folder>/<app_folder>" && npm run build && snow app deploy --connection <active_connection>
```

Deploy immediately after a successful build and verify the app loads at the returned URL.

**MANDATORY STOPPING POINT**: Verify the app loads and the chatbot answers.

### Phase 7: Architecture diagrams

Create two self-contained HTML files:
1. `current-state-architecture.html` — current fragmented landscape with pain points
2. `future-state-architecture.html` — Snowflake-powered future state showing what was built

Use brand colors, accurate source system names, and only what you know. Include stats bars and AI use-case cards in the future state.

## Troubleshooting

### App deployment fails
1. Check `app.yml` for YAML errors.
2. Read the `snow app deploy` error output.
3. The deploying role needs CREATE APPLICATION SERVICE and USAGE on the warehouse.
4. Missing Tailwind styles usually mean `postcss.config.mjs` is absent.
5. Run `npm run build` locally first to catch compile errors.

## Stopping Points

- ✋ Step 6.5: app deployment verified
- ✋ Phase 7: architecture diagrams reviewed

## Output

- Branded React app deployed to App Runtime (URL)
- `current-state-architecture.html` and `future-state-architecture.html`

Next: return to `demo-builder` to write the final setup/teardown runbooks.
