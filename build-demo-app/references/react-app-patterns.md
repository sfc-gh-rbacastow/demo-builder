# React App Template — Construction Guide

This document explains the files packed in `assets/app-template.md`, what each placeholder means, and how to customize the template for a new customer demo. The template is packed into one text file because the skill catalog allows at most 50 files per skill and no binary files. Unpack it first with `python3 <SKILL_DIR>/assets/unpack_template.py <SKILL_DIR>/assets/app-template.md {workdir}/app` (see `build-demo-app/SKILL.md` Step 7.1); to change the template itself, unpack, edit, and repack with `assets/pack_template.py`. The template produces a Next.js 16 + React 19 + Tailwind v4 app deployed to Snowflake App Runtime.

## Placeholder Reference

| Placeholder | Where | Meaning | Example |
|---|---|---|---|
| `<APP_TITLE>` | constants, layout, app.yml | Full app title | `Acme Supply Intelligence` |
| `<APP_SUBTITLE>` | constants, app-header | Short subtitle in the nav bar | `Supply Chain Analytics` |
| `<APP_DESCRIPTION>` | layout, app.yml | One-line description | `AI-powered supply chain analytics for Acme Corp` |
| `<CUSTOMER_UPPER>` | app.yml name | UPPER_CASE customer name | `ACME` |
| `<DATABASE>` | app.yml database, code_stage, artifact_repo, build_job_location | Demo database (never `USER$<login>`) | `ACME_DEMO` |
| `<WAREHOUSE>` | app.yml query_warehouse | Query warehouse name | `ACME_WH` |
| `<LOGO_FILE>` | constants, app.yml, public/ | Logo filename in `public/` | `acme-logo.png` |
| `<BRAND_PRIMARY>` | globals.css, constants | Primary brand hex color | `#C8102E` |
| `<BRAND_NAV_BG>` | globals.css, constants | Header background hex color | `#1B365D` |
| `<BRAND_ACCENT>` | globals.css, constants | Accent highlight hex color | `#B5985A` |
| `<CHAT_STORAGE_KEY>` | chat-sidebar.tsx | localStorage key for chat history | `acme-chat-history` |
| `<AGENT_DB>` | api/agent/route.ts | Database containing the Cortex Agent | `ACME_DEMO` |
| `<AGENT_SCHEMA>` | api/agent/route.ts | Schema containing the agent | `ANALYTICS` |
| `<AGENT_NAME>` | api/agent/route.ts | Agent object name | `ACME_INTELLIGENCE_AGENT` |
| `<DB>` | api/dashboard/route.ts | Database for data queries | `ACME_DEMO` |
| `<SCHEMA>` | api/dashboard/route.ts | Schema (usually GOLD) | `GOLD` |
| `<TABLE>` | api/dashboard/route.ts | Example fact table | `FACT_SALES` |

## File-by-File Map

### Config (no placeholders — copy as-is)

| File | Purpose |
|---|---|
| `package.json` | Dependencies: Next.js 16, React 19, Tailwind v4, shadcn/ui, Recharts 3, Vega-Lite 6, react-query 5, react-markdown, snowflake-sdk |
| `tsconfig.json` | TypeScript config with `@/` path alias |
| `postcss.config.mjs` | **REQUIRED.** Activates `@tailwindcss/postcss`. Without it, Tailwind classes are never compiled and the app looks completely broken. |
| `next.config.mjs` | `output: "standalone"` for SPCS, `turbopack.root` pinned to `__dirname` to prevent Next.js 16 re-rooting |
| `components.json` | shadcn/ui config (slate base, CSS variables) |

### App Shell (fill placeholders)

| File | Placeholders | What it does |
|---|---|---|
| `app.yml` | `<CUSTOMER_UPPER>`, `<DATABASE>`, `<WAREHOUSE>`, `<APP_TITLE>`, `<APP_DESCRIPTION>`, `<LOGO_FILE>` | Snowflake App Runtime deployment manifest |
| `app/layout.tsx` | `<APP_DESCRIPTION>` | Root layout: ThemeProvider → QueryProvider → AppHeader → children |
| `app/page.tsx` | (edit TABS array) | SPA tab container + chat FAB. Add tabs by importing a component and adding to TABS. |
| `app/globals.css` | `<BRAND_PRIMARY>`, `<BRAND_NAV_BG>`, `<BRAND_ACCENT>` | CSS variables for both light and dark modes. The `@theme inline` block wires CSS vars to Tailwind tokens. |
| `lib/constants.ts` | `<APP_TITLE>`, `<APP_SUBTITLE>`, `<LOGO_FILE>`, `<BRAND_PRIMARY>`, `<BRAND_NAV_BG>`, `<BRAND_ACCENT>` | Central config. First 3 `CHART_COLORS` entries use brand colors; the remaining 7 extend with Material palette. |
| `components/app-header.tsx` | (reads from constants) | Sticky header with logo, subtitle divider, theme toggle |

### Shared Components (no placeholders — copy as-is)

| File | Purpose |
|---|---|
| `components/query-provider.tsx` | Wraps app in `@tanstack/react-query` QueryClientProvider |
| `components/theme-provider.tsx` | Light/dark/system theme with localStorage persistence and OS preference sync |
| `components/theme-toggle.tsx` | Sun/Moon toggle button using the ThemeProvider |
| `components/chart-utils.tsx` | Chart formatting helpers |
| `components/query-card.tsx` | Query display card used in the chat sidebar |
| `components/session-card.tsx` | Session display card |
| `components/time-card.tsx` | Time display card |
| `components/ui/*` | shadcn/ui primitives: alert, badge, button, card, separator, skeleton, table. Do not modify these. |
| `lib/snowflake.ts` | Snowflake SDK connection helper (1100 lines). Handles SPCS OAuth (mounted secret file), local dev fallback, `querySnowflake()`, `getServiceToken()`, `getSnowflakeBaseUrl()`. No customer refs. |
| `lib/utils.ts` | `cn()` — Tailwind class merger utility |

### Chat Sidebar (one placeholder)

| File | Placeholders | Notes |
|---|---|---|
| `components/chat-sidebar.tsx` | `<CHAT_STORAGE_KEY>` | **933 lines — NEVER rewrite from scratch.** Copy and customize only branding. |

### Filters and Tabs (customize per customer)

| File | Placeholders | Notes |
|---|---|---|
| `components/filter-bar.tsx` | — | Generic filter component. Reads filter options from `/api/filters`. Customize the `show` prop per tab. |
| `components/tabs/dashboard.tsx` | — | Example tab. Replace KPI queries and chart data with customer-specific SQL. |

### API Routes (fill placeholders)

| File | Placeholders | Notes |
|---|---|---|
| `app/api/agent/route.ts` | `<AGENT_DB>`, `<AGENT_SCHEMA>`, `<AGENT_NAME>` | SSE proxy to Cortex Agent REST API. Only the `AGENT_PATH` constant changes per customer. |
| `app/api/dashboard/route.ts` | `<DB>`, `<SCHEMA>`, `<TABLE>` | Example data route. Replace with real queries against GOLD tables. |
| `app/api/filters/route.ts` | — | Returns filter options. Customize to query your dimension tables. |

## How to Add a New Tab

1. Create `components/tabs/<name>.tsx`:
   ```tsx
   "use client"
   import { useQuery, keepPreviousData } from "@tanstack/react-query"
   // ... your tab component that fetches from /api/<name>
   export function MyNewTab() { ... }
   ```

2. Create `app/api/<name>/route.ts`:
   ```ts
   import { querySnowflake } from "@/lib/snowflake"
   export const dynamic = "force-dynamic"
   export async function GET(request: Request) {
     const rows = await querySnowflake(`SELECT ... FROM <DB>.GOLD.<TABLE>`)
     return Response.json(rows)
   }
   ```

3. Add to the `TABS` array in `app/page.tsx`:
   ```tsx
   import { TrendingUp } from "lucide-react"
   import { MyNewTab } from "@/components/tabs/my-new-tab"
   // In TABS:
   { id: "my-tab", label: "My Tab", icon: TrendingUp },
   // In the render:
   {activeTab === "my-tab" && <MyNewTab />}
   ```

## How to Add a New API Route

Create `app/api/<name>/route.ts`. Every route follows this pattern:

```ts
import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  try {
    // Parse query params if needed
    const url = new URL(request.url)
    const filter = url.searchParams.get("filter") || ""

    const rows = await querySnowflake(`
      SELECT col1, col2
      FROM <DB>.GOLD.<TABLE>
      WHERE 1=1 ${filter ? `AND col = '${filter}'` : ""}
    `)
    return Response.json(rows)
  } catch (e) {
    console.error("[<name>]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
```

## Chat Sidebar Internals

### SSE Event Format (Cortex Agent)

The Cortex Agent REST API streams Server-Sent Events. Each event has an `event:` type and `data:` JSON payload:

| Event type | Payload | Renders as |
|---|---|---|
| `status` | `{ status: "planning" \| "executing_tool" \| "reasoning_agent_stop" \| "proceeding_to_answer", message?: string }` | Activity dropdown with step-by-step status |
| `text` | `{ text: "..." }` | Markdown content with typewriter effect |
| `thinking` | `{ text: "..." }` | Collapsible "Agent reasoning" panel |
| `tool_status` | `{ toolName: "...", toolType: "...", message: "..." }` | "Using <tool>" in activity dropdown |
| `tool_results` | `{ resultSet: { resultSetMetaData, data } }` | Scrollable data table with expand-to-modal |
| `chart` | `{ chartSpec: "<vega-lite-json>" }` | Vega-Lite chart rendered inline |

### SSE Parser

`parseSSEStream()` reads from a `ReadableStreamDefaultReader`, buffers partial lines, and fires `onEvent(eventType, data)` for each complete event. The parser handles:
- Multi-line `data:` fields (concatenated with newlines)
- Partial chunks (buffered until a newline arrives)
- Stream completion (flushes any pending event)

### Content Blocks

Each assistant message accumulates `ContentBlock[]` as events arrive. The `AssistantMessage` component renders them in order:
1. `status` and `tool_status` blocks → `AgentActivityDropdown`
2. `thinking` blocks → collapsible `ThinkingBlock`
3. `table` blocks → `DataTable` with expand-to-modal
4. `chart` blocks → `ChartBlock` (Vega-Lite via dynamic import of `vega-embed`)
5. `text` blocks → `ReactMarkdown` with GFM

### Chat History

- Stored in `localStorage` under the `<CHAT_STORAGE_KEY>` key
- Capped at 50 chats
- Auto-saves as messages arrive
- Each chat: `{ id, title, messages, createdAt, updatedAt }`
- Title = first 60 chars of the first user message

### Page Context Awareness

The chat sidebar accepts a `pageContext` prop. When provided, the last user message is prepended with context like `[Page context: viewing "Dashboard" tab, region filter: US]`. This lets the Cortex Agent answer questions about what the user is currently viewing.

To enable: pass `pageContext` from `page.tsx` to `ChatSidebar`:
```tsx
<ChatSidebar
  open={chatOpen}
  onClose={() => setChatOpen(false)}
  pageContext={{ view: activeTab, viewLabel: TABS.find(t => t.id === activeTab)?.label || "", filters: {} }}
/>
```

### Resizable Panel

The chat sidebar supports drag-to-resize between 380px and 900px. It also has a wide/narrow toggle (460px ↔ 720px). The panel is a **flex sibling** of main content (not a fixed overlay), so opening it pushes the dashboard aside for side-by-side viewing.

## Deploy to Snowflake App Runtime

### Prerequisites
- Snow CLI v3.27.0+ (`snow --version`)
- Node.js 20+ (`node --version`)
- Active Snowflake connection with CREATE APPLICATION SERVICE privilege

### Steps

```bash
cd <project-folder>

# 1. Install dependencies
npm ci --include=dev

# 2. Build
npm run build

# 3. Deploy
snow app deploy --connection <connection_name>
```

The app deploys to `https://<hash>-<account>.snowflakecomputing.app`.

### Pre-build Checklist

1. `postcss.config.mjs` exists at project root — **mandatory**
2. `globals.css` starts with `@import "tailwindcss"`
3. `@theme inline` block maps CSS vars to Tailwind color tokens
4. `package.json` has `@tailwindcss/postcss`, `postcss`, and `tailwindcss`
5. All placeholder values replaced with real values
6. Logo file exists in `public/`
7. `app.yml` has correct database (the demo DB, not `USER$`), code_stage, artifact_repo, build_job_location, warehouse, and name

### Common Issues

| Symptom | Fix |
|---|---|
| No styling / broken layout | Missing `postcss.config.mjs` |
| 404 on root page | `turbopack.root` re-rooted — check `next.config.mjs` has `root: __dirname` |
| Logo not showing | Remove `brightness-0 invert` CSS class if present; use `className="shrink-0"` |
| Chat not streaming | Check `AGENT_PATH` in `/api/agent/route.ts` matches the actual agent FQN |
| Empty dashboard data | Check database/schema/table references in API routes |
| Deploy fails | Check `snow --version` (need v3.27.0+), check role has CREATE APPLICATION SERVICE |
