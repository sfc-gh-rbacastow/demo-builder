# React App Patterns

## Design Philosophy

**Each demo app should have a unique look and feel.** Do NOT clone the Sara Lee app layout. The Sara Lee app (`/Users/khatzopoulos/Sara Lee Frozen Bakery/slfb-demand-app`) is a TECHNICAL REFERENCE for patterns that work (SSE chatbot, tab switching without white flash, snowflake-sdk usage). But every customer demo should feel custom-built with its own design language.

Use cutting-edge libraries and approaches. Push the boundaries of what looks modern, sleek, and production-grade in React. Different layouts, different component libraries, different animation approaches — make it unique.

## Non-Negotiable Requirements

1. **Customer logo**: Must use the ACTUAL customer's logo — NEVER reuse another customer's logo
   - 1x large transparent PNG for the header (e.g., `atria-logo.png`)
   - 1x small logo for favicon (e.g., `icon.svg` or `favicon.ico`)
   - Web search for `<customer name> logo transparent PNG` to find assets
2. **Customer branding**: Colors, fonts, and tone should match the customer
3. **No white flash**: Tab switches and filter changes must NOT show a blank/white loading state. Use skeleton loaders, transitions, or cached data.
4. **Chatbot**: Every app must have an AI chatbot powered by the Cortex Agent (SSE streaming)
5. **Light mode first**: Default to light/white theme. Dark mode available via toggle. This is the standard for ALL demo-builder apps.
6. **Production quality**: No placeholder text, no broken states, no lorem ipsum

## Tech Stack (Recommended, Not Locked In)

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 + React 19 |
| Styling | Tailwind CSS v4 + shadcn/ui (or try other modern UI libs like Radix, Ark, Park UI) |
| Charts (tabs) | Recharts 3 (or explore: Nivo, Tremor, Observable Plot, visx) |
| Charts (chatbot) | Vega-Lite 6 + Vega-Embed 7 |
| Data fetching | @tanstack/react-query 5 |
| Animations | framer-motion (or CSS transitions — make tabs/filters feel alive) |
| Markdown | react-markdown + remark-gfm |
| Icons | lucide-react |
| DB | snowflake-sdk |
| Runtime | Snowflake App Runtime (SPCS) |

The tech stack is a starting point. Feel free to swap in newer/better libraries if they produce a more impressive result. The only hard constraints are Next.js (for App Runtime), snowflake-sdk (for DB), and the SSE chatbot pattern.

## Architecture

Single-page app with tab-based navigation + floating chat sidebar:

```
app/
├── layout.tsx        → ThemeProvider → QueryProvider → AppHeader → {children}
├── page.tsx          → Tab container + chat button (single route)
├── globals.css       → Brand CSS variables + Tailwind v4 theme
└── api/
    ├── agent/route.ts    → SSE streaming to Cortex Agent
    ├── dashboard/route.ts
    ├── forecast/route.ts
    ├── performance/route.ts
    ├── filters/route.ts
    ├── query/route.ts
    └── whatif/route.ts

components/
├── app-header.tsx        → Logo + subtitle + theme toggle
├── chat-sidebar.tsx      → Full chatbot (933 lines — DO NOT rewrite, only customize)
├── filter-bar.tsx        → Global filter dropdowns
├── tabs/
│   ├── dashboard.tsx     → KPI cards + Recharts
│   ├── forecast.tsx
│   ├── whatif.tsx
│   └── performance.tsx
└── ui/                   → shadcn primitives (don't modify)

lib/
├── constants.ts          → APP_TITLE, LOGO_SRC, CHART_COLORS
├── snowflake.ts          → DB connection helper
└── utils.ts              → cn() utility

public/
├── <customer>-logo.png   → Customer logo (transparent PNG)
├── icon.svg
└── favicon.ico
```

## Branding Customization

### Step 1: Find customer brand assets

Web search for:
- `<customer name> brand guidelines` or `<customer name> logo transparent PNG`
- Visit their website, inspect CSS for primary colors
- Download their logo (transparent background preferred)

### Step 2: Update CSS variables in `app/globals.css`

```css
@theme inline {
  --brand-primary: #<PRIMARY_COLOR>;     /* Buttons, active tabs, links */
  --brand-nav-bg: #<DARK_COLOR>;         /* Header background */
  --brand-nav-fg: #ffffff;               /* Header text */
  --brand-gold: #<ACCENT_COLOR>;         /* Accent highlights */
}
```

### Step 3: Update constants in `lib/constants.ts`

```ts
export const APP_TITLE = "<Customer> Intelligence";
export const LOGO_SRC = "/<customer>-logo.png";
export const CHART_COLORS = [
  "#<PRIMARY>", "#<DARK>", "#<ACCENT>", "#2196F3", "#4CAF50",
  "#FF9800", "#9C27B0", "#00BCD4", "#E91E63", "#607D8B",
];
```

First 3 colors should be customer brand colors. Remaining 7 extend with Material palette.

### Step 4: Update app-header.tsx

- Logo `src` and `alt` text
- Subtitle text (e.g., "Supply Chain Intelligence", "Revenue Analytics")

### Step 5: Update app.yml

```yaml
version: 2
name: <CUSTOMER>_<APP_NAME>
database: USER$<USERNAME>
schema: PUBLIC
query_warehouse: <CUSTOMER>_WH
label: "<Customer> Intelligence"
description: "<Description>"
icon: "public/<customer>-logo.png"
```

## Chatbot Component

**CRITICAL: NEVER rewrite the chatbot from scratch.** Always copy Sara Lee's `chat-sidebar.tsx` (`/Users/khatzopoulos/Sara Lee Frozen Bakery/slfb-demand-app/components/chat-sidebar.tsx`) and customize only the branding. The SSE event format from Cortex Agent is specific — rewriting the parser from scratch WILL break streaming, tables, charts, and thinking blocks.

`chat-sidebar.tsx` from the Sara Lee app is a TECHNICAL REFERENCE. It provides:
- **SSE streaming** via fetch to `/api/agent`
- **Thought process** — collapsible "Agent reasoning" panel
- **Typewriter effect** — character-by-character text rendering with pulsing cursor
- **Vega-Lite charts** — rendered inline from agent chart events
- **Data tables** — scrollable with sticky headers, expandable to modal
- **Agent activity** — step-by-step status (planning, executing, reasoning)
- **Chat history** — localStorage persistence, save/restore/delete
- **Resizable panel** — drag to resize 380-900px
- **Inline layout (NOT overlay)** — the chat panel must be a flex sibling of the main content so opening it pushes the app content aside rather than covering it. Use `shrink-0` and conditional rendering (`if (!open) return null`) instead of `position: fixed` with `translate-x`. This way the user can see both the dashboard and the chatbot side by side.

### Required Chat History Features (Non-Negotiable)

Every chatbot MUST include full chat history management:
1. **localStorage persistence** — key: `<customer>-chat-history`, capped at 50 chats
2. **New Chat button** — clears current conversation, starts fresh
3. **Chat History panel** — lists past chats with title (first user message), relative timestamp, message count
4. **Restore chat** — click to reload a previous conversation
5. **Delete chat** — remove individual chats with confirmation
6. **Auto-save** — every conversation auto-saves as messages arrive
7. **Data structure**: `{ id, title, messages, createdAt, updatedAt }`

To customize for a new demo:
1. Update the localStorage key (`<customer>-chat-history`)
2. Update any hardcoded references to table/column names in the placeholder text
3. Update the `/api/agent/route.ts` to point to the new agent
4. Add page context awareness (see below)

### Page Context Awareness (Non-Negotiable)

The chatbot MUST be aware of what the user is currently viewing so it can answer questions like "explain this page" or "what does this chart mean." Implementation pattern:

1. **Define a `PageContext` interface** in the chat component:
```ts
export interface PageContext {
  view: string;           // e.g. "dashboard", "communities"
  viewLabel: string;      // e.g. "Executive Dashboard"
  filters: { region: string; brand: string; careLevel: string };
  selectedEntity?: string; // e.g. selected community/account name
}
```

2. **Pass `pageContext` prop from page.tsx** to the chat component:
```tsx
<ChatPanel open={chatOpen} onClose={() => setChatOpen(false)}
  pageContext={{ view, viewLabel: titles[view], filters, selectedCommunity }} />
```

3. **Inject context into the last user message** before sending to the agent API:
```ts
if (idx === conversation.length - 1 && m.role === "user" && pageContext) {
  const ctx = [`[Page context: viewing "${pageContext.viewLabel}" tab`];
  if (pageContext.filters.region !== "All") ctx.push(`region filter: ${pageContext.filters.region}`);
  if (pageContext.selectedEntity) ctx.push(`selected: ${pageContext.selectedEntity}`);
  return { role: m.role, content: `${ctx.join(", ")}]\n\n${m.content}` };
}
```

This way the Cortex Agent knows exactly which view, filters, and selected entity the user is looking at — without needing to modify the agent itself.

The SSE streaming logic, Vega-Lite rendering, typewriter effect, and thought-process display are battle-tested patterns. When building a new app's chatbot, use these patterns as reference but feel free to redesign the UI/UX (different panel style, different animations, different layout). The core streaming and parsing logic should be preserved.

## API Route Pattern

Each API route follows this pattern:
```ts
import { getConnection } from "@/lib/snowflake";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const conn = await getConnection();
  const stmt = await conn.execute({ sqlText: `SELECT ... FROM <DB>.GOLD.<TABLE> ...` });
  const rows = stmt.getRows();
  return NextResponse.json(rows);
}
```

The agent route (`/api/agent/route.ts`) uses SSE streaming with the Cortex Agent REST API.

## CRITICAL: PostCSS Configuration

**`postcss.config.mjs` is REQUIRED at the project root.** Without it, Next.js does not invoke the `@tailwindcss/postcss` plugin, and Tailwind utility classes (`grid-cols-6`, `bg-card`, `text-foreground`, etc.) are NEVER compiled. The app will look completely broken — no grid layout, no colors, no spacing.

This file MUST exist in every project:

```js
// postcss.config.mjs
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
}
```

**Checklist before first build:**
1. `postcss.config.mjs` exists at project root — MANDATORY
2. `globals.css` starts with `@import "tailwindcss"`
3. `@theme inline` block maps CSS variables to Tailwind color tokens
4. `package.json` has `@tailwindcss/postcss`, `postcss`, and `tailwindcss` in devDependencies

## Deployment

**ALWAYS deploy immediately after a successful build.** Do not wait for the user to ask — once `npm run build` passes, run `snow app deploy` right away. The demo is not done until it's deployed and accessible.

**CRITICAL: Use the correct Snow CLI version and path.**

The Snow CLI at `/opt/miniconda3/bin/snow` (v3.27.0) is the proven version. Do NOT use a different `snow` binary that might be on PATH — other versions cause deploy bugs. Always use the absolute path:

```bash
cd "<project_folder>/<app_folder>" && /opt/miniconda3/bin/snow app deploy --connection <active_connection>
```

**Do NOT try workarounds if deploy fails.** The deploy command (`snow app deploy`) is the only way to get the React app into Snowflake App Runtime. If it fails, debug the actual error — don't try alternative deployment methods, Docker hacks, or manual SPCS service creation. Common fixes are below.

The app deploys to: `https://<hash>-<account>.snowflakecomputing.app`

### Common deploy issues
- **Wrong Snow CLI version**: Always use `/opt/miniconda3/bin/snow` (v3.27.0). Run `/opt/miniconda3/bin/snow --version` to confirm. Other versions on PATH may have bugs.
- `npm ci` fails: Check Node.js version compatibility
- Build fails: Check for TypeScript errors
- App loads but data is empty: Check database/warehouse references in API routes
- Logo not showing: Make sure `brightness-0 invert` CSS class is NOT on the logo Image component (this was a bug in the template — the logo should just use `className="shrink-0"`)

## Tab / View Design

2-4 main views recommended. Don't feel locked into simple tab patterns — explore:
- **Sidebar navigation** instead of top tabs
- **Dashboard grids** with drag/resizable cards
- **Split views** with detail panels
- **Animated page transitions** between views

Each view needs:
1. A view component (e.g., `components/views/<name>.tsx`)
2. An API route in `app/api/<name>/route.ts`
3. Navigation entry in the main layout

Common view patterns (adapt per customer):
- **Executive Dashboard**: KPI cards + trend charts + alerts
- **Deep Dive / Explorer**: Filterable data tables + drill-down charts
- **Predictive / What-If**: Sliders + scenario simulation
- **Operational View**: Real-time metrics, maps, status indicators
- **Comparison**: Side-by-side benchmarking across entities
