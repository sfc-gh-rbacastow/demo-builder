# Demo App Template

Generic Next.js 16 + React 19 + Tailwind v4 starter for `build-demo-app`. Copy this directory to `{workdir}/app` and fill the `<PLACEHOLDER>` values from the demo spec.

## Tech Stack

- **Framework:** Next.js 16, React 19, TypeScript
- **Styling:** Tailwind CSS v4 + shadcn/ui (slate base, CSS variables)
- **Charts (tabs):** Recharts 3
- **Charts (chatbot):** Vega-Lite 6 + Vega-Embed 7
- **Data fetching:** @tanstack/react-query 5
- **Markdown:** react-markdown + remark-gfm
- **DB:** snowflake-sdk (SPCS OAuth + local dev)
- **Runtime:** Snowflake App Runtime (SPCS)

## Quick Start

```bash
# 1. Copy template
cp -r assets/app-template/ {workdir}/app

# 2. Fill placeholders (see references/react-app-patterns.md for the full table)
# Key: <APP_TITLE>, <BRAND_PRIMARY>, <BRAND_NAV_BG>, <BRAND_ACCENT>,
#      <AGENT_DB>, <AGENT_SCHEMA>, <AGENT_NAME>, <LOGO_FILE>, etc.

# 3. Add logo to public/
cp customer-logo.png {workdir}/app/public/

# 4. Build and deploy
cd {workdir}/app && npm ci --include=dev && npm run build
snow app deploy --connection <connection>
```

## Key Files

| File | What to customize |
|---|---|
| `lib/constants.ts` | App title, subtitle, logo path, chart colors |
| `app/globals.css` | Brand CSS variables (`:root` block) |
| `app/api/agent/route.ts` | Agent FQN (AGENT_PATH constant) |
| `app/page.tsx` | Tabs — add entries to TABS array |
| `components/chat-sidebar.tsx` | localStorage key only — **never rewrite** |
| `app.yml` | Deployment manifest |

See `references/react-app-patterns.md` for the full construction guide.
