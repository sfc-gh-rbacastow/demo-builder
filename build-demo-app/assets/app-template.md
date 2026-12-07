# App Template (packed)

Next.js 16 + React 19 + Tailwind v4 demo app scaffold, packed into one
markdown file because the Snowflake skill catalog allows at most 50 files per
skill and no binary files. Do not edit by hand; unpack it, edit the real
files, and pack it again:

    python3 unpack_template.py app-template.md /tmp/tpl
    python3 pack_template.py /tmp/tpl app-template.md

Each file below is a `### FILE: <path>` heading followed by a fenced block
holding the exact file contents.

### FILE: README.md

````markdown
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
````

### FILE: app/api/agent/route.ts

````ts
import { getServiceToken, getSnowflakeBaseUrl } from "@/lib/snowflake"

export const dynamic = "force-dynamic"
export const maxDuration = 120

const AGENT_PATH = "/api/v2/databases/<AGENT_DB>/schemas/<AGENT_SCHEMA>/agents/<AGENT_NAME>:run"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const messages: { role: string; content: string }[] = body.messages || []

    const agentMessages = messages.map((m) => ({
      role: m.role,
      content: [{ type: "text" as const, text: m.content }],
    }))

    const baseUrl = getSnowflakeBaseUrl()
    if (!baseUrl) {
      return Response.json({ error: "Snowflake account URL not configured" }, { status: 500 })
    }

    const token = getServiceToken()
    if (!token) {
      return Response.json({ error: "No service token available" }, { status: 500 })
    }

    const agentUrl = `${baseUrl}${AGENT_PATH}`

    const upstream = await fetch(agentUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Snowflake-Authorization-Token-Type": "OAUTH",
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        messages: agentMessages,
        stream: true,
      }),
    })

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => "Unknown error")
      console.error("[agent] upstream error:", upstream.status, errText)
      return Response.json(
        { error: `Agent API returned ${upstream.status}: ${errText.slice(0, 500)}` },
        { status: upstream.status },
      )
    }

    if (!upstream.body) {
      return Response.json({ error: "No response body from agent" }, { status: 502 })
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    })
  } catch (e) {
    console.error("[agent] error:", e)
    return Response.json(
      { error: e instanceof Error ? e.message : "Agent request failed" },
      { status: 500 },
    )
  }
}
````

### FILE: app/api/dashboard/route.ts

````ts
import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const kpis = await querySnowflake(`
      -- Replace with your GOLD table queries
      SELECT 'Total Revenue' AS label, '$0' AS value
      FROM <DB>.<SCHEMA>.<TABLE>
      LIMIT 1
    `)

    return Response.json({ kpis, chartData: [] })
  } catch (e) {
    console.error("[dashboard]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
````

### FILE: app/api/filters/route.ts

````ts
import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    // Return filter options matching the FilterOption[] shape from filter-bar.tsx
    // Customize: query distinct values from your GOLD dimension tables
    return Response.json([
      // { key: "region", label: "Regions", options: [{ value: "US", label: "United States" }] },
    ])
  } catch (e) {
    console.error("[filters]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
````

### FILE: app/globals.css

````css
@import "tailwindcss";

/*
 * THEMING
 * -------
 * Brand colors are defined as CSS variables below.
 * To change the color scheme, edit the values in :root.
 * Light/dark mode is handled automatically via the variable overrides below.
 */

@layer base {
  :root {
    /* Brand tokens — filled by build-demo-app */
    --brand-primary: <BRAND_PRIMARY>;
    --brand-primary-foreground: #ffffff;
    --brand-nav-bg: <BRAND_NAV_BG>;
    --brand-nav-fg: #ffffff;
    --brand-accent: <BRAND_ACCENT>;

    /* shadcn/ui semantic tokens — slate-based light mode */
    --background: #ffffff;
    --foreground: #0f172a;        /* slate-900 */
    --card: #ffffff;
    --card-foreground: #0f172a;
    --popover: #ffffff;
    --popover-foreground: #0f172a;

    /* Primary wired to brand color */
    --primary: var(--brand-primary);
    --primary-foreground: var(--brand-primary-foreground);

    --secondary: #f1f5f9;         /* slate-100 */
    --secondary-foreground: #0f172a;
    --muted: #f1f5f9;             /* slate-100 */
    --muted-foreground: #64748b;  /* slate-500 */
    --accent: #f1f5f9;            /* slate-100 */
    --accent-foreground: #0f172a;
    --destructive: oklch(0.577 0.245 27.325);
    --destructive-foreground: #ffffff;
    --border: #e2e8f0;            /* slate-200 */
    --input: #e2e8f0;             /* slate-200 */
    --ring: var(--brand-primary);
    --radius: 0.625rem;
  }
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
}

@layer base {
  .dark {
    --background: #0f172a;       /* slate-900 */
    --foreground: #f8fafc;       /* slate-50 */
    --card: #1e293b;             /* slate-800 */
    --card-foreground: #f8fafc;
    --popover: #1e293b;
    --popover-foreground: #f8fafc;
    --secondary: #1e293b;        /* slate-800 */
    --secondary-foreground: #f8fafc;
    --muted: #1e293b;            /* slate-800 */
    --muted-foreground: #94a3b8; /* slate-400 */
    --accent: #1e293b;
    --accent-foreground: #f8fafc;
    --border: #334155;           /* slate-700 */
    --input: #334155;
  }
}

@layer base {
  * {
    @apply border-border;
  }
  body {
    @apply bg-background text-foreground;
    -webkit-font-smoothing: antialiased;
  }
  button:not(:disabled), [role="button"]:not(:disabled) {
    cursor: pointer;
  }
}
````

### FILE: app/layout.tsx

````tsx
import type { Metadata } from "next"
import type React from "react"
import { AppHeader } from "@/components/app-header"
import { ThemeProvider } from "@/components/theme-provider"
import { QueryProvider } from "@/components/query-provider"
import { APP_TITLE, LOGO_SRC } from "@/lib/constants"
import "./globals.css"

export const metadata: Metadata = {
  title: APP_TITLE,
  description: "<APP_DESCRIPTION>",
  icons: { icon: "/favicon.ico" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          <QueryProvider>
            <AppHeader />
            {children}
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
````

### FILE: app/page.tsx

````tsx
"use client"
import { useState } from "react"
import { BarChart3, Network, MessageCircle, X } from "lucide-react"
import { DashboardTab } from "@/components/tabs/dashboard"
import { ArchitectureTab } from "@/components/tabs/architecture"
import { ChatSidebar } from "@/components/chat-sidebar"

export const dynamic = "force-dynamic"

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  // Add more tabs here: { id: "forecast", label: "Forecast", icon: TrendingUp },
  // Architecture stays last; it renders public/architecture.html from Phase 6.
  { id: "architecture", label: "Architecture", icon: Network },
] as const

type TabId = (typeof TABS)[number]["id"]

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard")
  const [chatOpen, setChatOpen] = useState(false)

  return (
    <div className="flex h-[calc(100vh-56px)]">
      <main className="flex-1 flex flex-col overflow-hidden">
        <nav className="flex border-b border-border bg-card px-4 gap-1 shrink-0">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-[var(--brand-primary)] text-[var(--brand-primary)]"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
              }`}
            >
              <tab.icon size={16} />
              {tab.label}
            </button>
          ))}
        </nav>
        <div className="flex-1 overflow-auto p-6 bg-[var(--background)]">
          {activeTab === "dashboard" && <DashboardTab />}
          {activeTab === "architecture" && <ArchitectureTab />}
        </div>
      </main>

      <button
        onClick={() => setChatOpen(!chatOpen)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-105"
        style={{ backgroundColor: "var(--brand-primary)", color: "white" }}
      >
        {chatOpen ? <X size={22} /> : <MessageCircle size={22} />}
      </button>

      <ChatSidebar open={chatOpen} onClose={() => setChatOpen(false)} />
    </div>
  )
}
````

### FILE: app.yml

````yaml
version: 2

name: <CUSTOMER_UPPER>_APP
database: <DATABASE>
schema: PUBLIC
# Keep every app object in the demo DB, owned by the deploying role (never USER$<login>).
# The CLI creates the code stage for upload (dropped after build), the repo and the build job.
code_stage: <DATABASE>.PUBLIC.<CUSTOMER_UPPER>_APP_CODE
artifact_repo: <DATABASE>.PUBLIC.<CUSTOMER_UPPER>_APP_REPO
build_job_location: <DATABASE>.PUBLIC
query_warehouse: <WAREHOUSE>
# Serverless by default so a forgotten demo deploy stays cheap. Write-once on first deploy:
# build-demo-app Step 7.5 switches this to MANAGED_COMPUTE_POOL before the first deploy if the
# CLI or account can't do serverless. Changing it later means drop and recreate the service.
compute_resource: SERVERLESS

label: "<APP_TITLE>"
description: "<APP_DESCRIPTION>"
icon: "public/<LOGO_FILE>"

install:
  commands:
    - ["npm", "ci", "--include=dev"]

build:
  commands:
    - ["npm", "run", "build"]
    - ["cp", "-r", ".next/static", ".next/standalone/.next/static"]
    - ["cp", "-r", "public", ".next/standalone/public"]
    - ["rm", "-rf", "node_modules"]

run:
  command: ["node", ".next/standalone/server.js"]

ignore:
  - node_modules
  - .env*
  - __pycache__
  - "*.pyc"
  - .next
  - .git
  - snowflake.log
  - app.yml.build
````

### FILE: components/app-header.tsx

````tsx
import { APP_TITLE, LOGO_SRC, APP_SUBTITLE } from "@/lib/constants"
import { ThemeToggle } from "@/components/theme-toggle"

export function AppHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border text-white" style={{ backgroundColor: "var(--brand-nav-bg)" }}>
      <div className="w-full px-4 h-14 flex items-center gap-3">
        <img
          src={LOGO_SRC}
          alt={APP_TITLE}
          className="h-9 shrink-0"
        />
        <div className="h-5 w-px bg-white/20" />
        <span className="text-xs font-medium text-white/60 tracking-wider uppercase">
          {APP_SUBTITLE}
        </span>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
````

### FILE: components/chart-utils.tsx

````tsx
"use client";

/**
 * Shared chart utilities — library-agnostic.
 *
 * Import these into any chart component (Recharts, Nivo, etc.) to avoid
 * the two most common usability issues in generated apps:
 *   1. Y-axis labels clipped for large numbers  → getYAxisWidth
 *   2. Tooltip text illegible on dark backgrounds → ChartTooltip
 *
 * Add the chart library of your choice to package.json separately.
 */

/**
 * Compute the pixel width needed for a chart's Y-axis so tick labels never
 * overflow the SVG boundary. Measures the widest formatted label using the
 * Canvas 2D API; falls back to a character-width estimate for SSR.
 *
 * Recharts:  <YAxis width={getYAxisWidth(data, "revenue")} tickFormatter={formatTick} />
 * Nivo:      margin={{ left: getYAxisWidth(data, "revenue") }}
 */
export function getYAxisWidth(
  data: Record<string, unknown>[],
  key: string,
  fontSize = 12,
): number {
  const maxVal = Math.max(...data.map((d) => Math.abs(Number(d[key]) || 0)));
  const label = formatTick(maxVal);

  if (typeof document !== "undefined") {
    try {
      const ctx = document.createElement("canvas").getContext("2d");
      if (ctx) {
        ctx.font = `${fontSize}px sans-serif`;
        return Math.ceil(ctx.measureText(label).width) + 20;
      }
    } catch {
      // SSR or canvas unavailable — fall through to estimate
    }
  }

  return Math.max(40, label.length * 8 + 20); // ~8 px/char fallback
}

/**
 * Format a numeric tick value with K/M abbreviation.
 * Pass this to the YAxis `tickFormatter` prop alongside `getYAxisWidth`.
 */
export function formatTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

interface TooltipPayloadEntry {
  name: string;
  value: number;
  color: string;
  dataKey: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}

/**
 * Chart tooltip with explicit popover styles.
 *
 * Default chart tooltips inherit colors from the DOM, which produces
 * near-invisible text when both the tooltip and chart canvas are dark.
 * This component uses CSS variables from globals.css and is readable on
 * any background theme.
 *
 * Recharts:  <Tooltip content={<ChartTooltip />} />
 * Nivo:      tooltip={({ ... }) => <ChartTooltip active ... />}
 */
export function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div
      style={{
        background: "var(--popover)",
        color: "var(--popover-foreground)",
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "8px 12px",
        fontSize: 12,
        boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
        minWidth: 120,
      }}
    >
      {label && (
        <p style={{ marginBottom: 4, fontWeight: 600, marginTop: 0 }}>{label}</p>
      )}
      {payload.map((entry) => (
        <p key={entry.dataKey} style={{ color: entry.color, margin: 0 }}>
          {entry.name}: {Number(entry.value).toLocaleString()}
        </p>
      ))}
    </div>
  );
}
````

### FILE: components/chat-sidebar.tsx

````tsx
"use client"
import { useState, useRef, useEffect, useCallback } from "react"
import { Send, Sparkles, X, Plus, ChevronDown, ChevronRight, Table2, BarChart3, Maximize2, Minimize2, PanelLeftOpen, PanelLeftClose, Clock, Trash2, ArrowLeft } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

/* ── Types ─────────────────────────────────────────────────────── */

interface ResultSet {
  resultSetMetaData: {
    rowType: { name: string; type: string }[]
    numRows?: number
  }
  data: string[][]
}

interface ContentBlock {
  type: "text" | "thinking" | "status" | "table" | "chart" | "tool_status"
  text?: string
  status?: string
  message?: string
  toolName?: string
  toolType?: string
  resultSet?: ResultSet
  title?: string
  chartSpec?: string
}

interface Message {
  role: "user" | "assistant"
  content: string
  blocks?: ContentBlock[]
}

interface SavedChat {
  id: string
  title: string
  messages: Message[]
  createdAt: number
  updatedAt: number
}

/* ── localStorage helpers ──────────────────────────────────────── */

const STORAGE_KEY = "<CHAT_STORAGE_KEY>"

function loadChats(): SavedChat[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function saveChats(chats: SavedChat[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, 50)))
  } catch { /* storage full */ }
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

function chatTitle(messages: Message[]): string {
  const first = messages.find(m => m.role === "user")
  if (!first) return "New chat"
  const text = first.content.slice(0, 60)
  return text.length < first.content.length ? text + "..." : text
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "Just now"
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

/* ── SSE Parser ────────────────────────────────────────────────── */

function parseSSEStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onEvent: (eventType: string, data: string) => void,
  onDone: () => void,
) {
  const decoder = new TextDecoder()
  let buffer = ""
  let currentEvent = ""
  let currentData = ""

  function processLine(line: string) {
    if (line.startsWith("event: ")) {
      currentEvent = line.slice(7).trim()
    } else if (line.startsWith("data: ")) {
      currentData += (currentData ? "\n" : "") + line.slice(6)
    } else if (line === "") {
      if (currentEvent && currentData) {
        onEvent(currentEvent, currentData)
      }
      currentEvent = ""
      currentData = ""
    }
  }

  function pump() {
    reader.read().then(({ done, value }) => {
      if (done) {
        if (currentEvent && currentData) {
          onEvent(currentEvent, currentData)
        }
        onDone()
        return
      }
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() || ""
      for (const line of lines) {
        processLine(line)
      }
      pump()
    }).catch(() => onDone())
  }

  pump()
}

/* ── Expand Modal ──────────────────────────────────────────────── */

function ExpandModal({ children, title, onClose }: { children: React.ReactNode; title?: string; onClose: () => void }) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    document.addEventListener("keydown", handleEsc)
    return () => document.removeEventListener("keydown", handleEsc)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-card border border-border rounded-xl shadow-2xl w-[90vw] max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <span className="text-sm font-medium">{title || "Expanded View"}</span>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted transition-colors">
            <Minimize2 size={16} className="text-muted-foreground" />
          </button>
        </div>
        <div className="flex-1 overflow-auto p-4">
          {children}
        </div>
      </div>
    </div>
  )
}

/* ── Sub-components ────────────────────────────────────────────── */

function ThinkingBlock({ text, collapsed, onToggle }: { text: string; collapsed: boolean; onToggle: () => void }) {
  return (
    <div className="my-1.5">
      <button onClick={onToggle} className="flex items-center gap-1.5 text-xs text-muted-foreground/70 hover:text-muted-foreground transition-colors">
        {collapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
        <span className="italic">Agent reasoning</span>
      </button>
      {!collapsed && (
        <div className="mt-1 pl-4 border-l-2 border-muted text-[11px] text-muted-foreground/60 italic leading-relaxed max-h-32 overflow-y-auto">
          {text}
        </div>
      )}
    </div>
  )
}

function AgentActivityDropdown({ steps, isStreaming }: { steps: string[]; isStreaming?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const lastStep = steps[steps.length - 1] || "Working..."

  return (
    <div className="my-1.5">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-xs text-muted-foreground/70 hover:text-muted-foreground transition-colors w-full"
      >
        {isStreaming && <div className="w-1.5 h-1.5 rounded-full bg-[var(--brand-primary)] animate-pulse shrink-0" />}
        {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        <span className="truncate italic">{lastStep}</span>
        {steps.length > 1 && <span className="text-[10px] text-muted-foreground/40 ml-auto shrink-0">{steps.length} steps</span>}
      </button>
      {expanded && (
        <div className="mt-1 pl-5 space-y-0.5 max-h-28 overflow-y-auto">
          {steps.map((step, i) => (
            <div key={i} className="text-[11px] text-muted-foreground/50 flex items-center gap-1.5">
              <div className="w-1 h-1 rounded-full bg-muted-foreground/30 shrink-0" />
              <span className="truncate">{step}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DataTable({ resultSet, title, compact }: { resultSet: ResultSet; title?: string; compact?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const cols = resultSet.resultSetMetaData.rowType
  const rows = resultSet.data || []
  if (cols.length === 0) return null

  const maxRows = compact ? 50 : 200

  const tableContent = (fullWidth?: boolean) => (
    <div className={`rounded-lg border border-border overflow-hidden ${fullWidth ? "" : "my-2"}`}>
      {title && (
        <div className="px-3 py-1.5 bg-muted/50 border-b border-border flex items-center gap-1.5">
          <Table2 size={12} className="text-muted-foreground" />
          <span className="text-xs font-medium flex-1">{title}</span>
          {!fullWidth && (
            <button onClick={() => setExpanded(true)} className="p-0.5 rounded hover:bg-muted transition-colors" title="Expand table">
              <Maximize2 size={11} className="text-muted-foreground" />
            </button>
          )}
        </div>
      )}
      <div className={`overflow-x-auto ${fullWidth ? "max-h-[70vh]" : "max-h-52"}`}>
        <table className={`w-full ${fullWidth ? "text-sm" : "text-xs"}`}>
          <thead className="bg-muted/30 sticky top-0">
            <tr>
              {cols.map((c, i) => (
                <th key={i} className={`${fullWidth ? "px-3 py-2" : "px-2 py-1.5"} text-left font-medium text-muted-foreground whitespace-nowrap`}>
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, maxRows).map((row, ri) => (
              <tr key={ri} className="border-t border-border/50 hover:bg-muted/20">
                {row.map((cell, ci) => (
                  <td key={ci} className={`${fullWidth ? "px-3 py-1.5" : "px-2 py-1"} whitespace-nowrap`}>{cell ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > maxRows && (
        <div className="px-3 py-1 text-xs text-muted-foreground border-t border-border">
          Showing {maxRows} of {rows.length} rows
        </div>
      )}
    </div>
  )

  return (
    <>
      {tableContent()}
      {expanded && (
        <ExpandModal title={title || "Table"} onClose={() => setExpanded(false)}>
          {tableContent(true)}
        </ExpandModal>
      )}
    </>
  )
}

function ChartBlock({ chartSpec }: { chartSpec: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const expandedContainerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!containerRef.current || loaded) return
    let cancelled = false
    async function render() {
      try {
        const vegaEmbed = (await import("vega-embed")).default
        if (cancelled || !containerRef.current) return
        const spec = JSON.parse(chartSpec)
        spec.width = "container"
        spec.height = 200
        spec.background = "transparent"
        spec.config = {
          ...spec.config,
          axis: { labelColor: "#94a3b8", titleColor: "#94a3b8", gridColor: "#334155" },
          legend: { labelColor: "#94a3b8", titleColor: "#94a3b8" },
        }
        await vegaEmbed(containerRef.current, spec, { actions: false, renderer: "svg", theme: "dark" })
        if (!cancelled) setLoaded(true)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Chart render failed")
      }
    }
    render()
    return () => { cancelled = true }
  }, [chartSpec, loaded])

  useEffect(() => {
    if (!expanded || !expandedContainerRef.current) return
    let cancelled = false
    async function render() {
      try {
        const vegaEmbed = (await import("vega-embed")).default
        if (cancelled || !expandedContainerRef.current) return
        const spec = JSON.parse(chartSpec)
        spec.width = "container"
        spec.height = 450
        spec.background = "transparent"
        spec.config = {
          ...spec.config,
          axis: { labelColor: "#94a3b8", titleColor: "#94a3b8", gridColor: "#334155", labelFontSize: 12, titleFontSize: 13 },
          legend: { labelColor: "#94a3b8", titleColor: "#94a3b8", labelFontSize: 12 },
        }
        await vegaEmbed(expandedContainerRef.current, spec, { actions: false, renderer: "svg", theme: "dark" })
      } catch { /* expanded render failed */ }
    }
    render()
    return () => { cancelled = true }
  }, [expanded, chartSpec])

  if (error) {
    return (
      <div className="my-2 p-3 rounded-lg border border-border bg-muted/30 text-xs text-muted-foreground flex items-center gap-2">
        <BarChart3 size={14} />
        <span>Chart could not be rendered: {error}</span>
      </div>
    )
  }

  return (
    <>
      <div className="my-2 rounded-lg border border-border overflow-hidden bg-card/50 p-2 relative group">
        <button
          onClick={() => setExpanded(true)}
          className="absolute top-2 right-2 p-1 rounded bg-card/80 border border-border opacity-0 group-hover:opacity-100 transition-opacity z-10"
          title="Expand chart"
        >
          <Maximize2 size={11} className="text-muted-foreground" />
        </button>
        <div ref={containerRef} className="w-full" />
      </div>
      {expanded && (
        <ExpandModal title="Chart" onClose={() => setExpanded(false)}>
          <div ref={expandedContainerRef} className="w-full" />
        </ExpandModal>
      )}
    </>
  )
}

function AssistantMessage({ blocks, isStreaming }: { blocks: ContentBlock[]; isStreaming?: boolean }) {
  const [thinkingCollapsed, setThinkingCollapsed] = useState(true)

  const activitySteps: string[] = []
  const renderBlocks: { block: ContentBlock; idx: number }[] = []

  blocks.forEach((block, idx) => {
    if (block.type === "status") {
      const labels: Record<string, string> = {
        planning: "Planning next steps",
        executing_tool: block.message || "Executing tool",
        reasoning_agent_stop: "Reviewing results",
        proceeding_to_answer: "Forming answer",
      }
      activitySteps.push(labels[block.status || ""] || block.message || block.status || "Working...")
    } else if (block.type === "tool_status") {
      activitySteps.push(block.message || `Using ${block.toolName || "tool"}`)
    } else {
      renderBlocks.push({ block, idx })
    }
  })

  return (
    <div className="space-y-0.5">
      {activitySteps.length > 0 && (
        <AgentActivityDropdown steps={activitySteps} isStreaming={isStreaming} />
      )}
      {renderBlocks.map(({ block, idx }) => {
        switch (block.type) {
          case "thinking":
            return block.text ? (
              <ThinkingBlock key={idx} text={block.text} collapsed={thinkingCollapsed} onToggle={() => setThinkingCollapsed(!thinkingCollapsed)} />
            ) : null
          case "table":
            return block.resultSet ? <DataTable key={idx} resultSet={block.resultSet} title={block.title} compact /> : null
          case "chart":
            return block.chartSpec ? <ChartBlock key={idx} chartSpec={block.chartSpec} /> : null
          case "text":
            return block.text ? (
              <div key={idx} className="prose prose-sm prose-invert max-w-none text-[13px] leading-[1.65]
                [&>p]:my-2 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0
                [&>ul]:my-2 [&>ol]:my-2 [&>li]:my-0.5
                [&_strong]:text-foreground [&_strong]:font-semibold
                [&_h1]:text-sm [&_h2]:text-sm [&_h3]:text-sm [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-medium
                [&_h1]:mt-3 [&_h1]:mb-1 [&_h2]:mt-3 [&_h2]:mb-1 [&_h3]:mt-2 [&_h3]:mb-1
                [&_code]:text-xs [&_code]:bg-muted [&_code]:px-1 [&_code]:rounded
                [&_pre]:bg-muted [&_pre]:rounded-lg [&_pre]:text-xs [&_pre]:my-2
                [&_a]:text-[var(--brand-primary)] [&_a]:no-underline hover:[&_a]:underline">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{block.text}</ReactMarkdown>
              </div>
            ) : null
          default:
            return null
        }
      })}
    </div>
  )
}

/* ── Chat History Panel ────────────────────────────────────────── */

function ChatHistoryPanel({ chats, onSelect, onDelete, onBack }: {
  chats: SavedChat[]
  onSelect: (chat: SavedChat) => void
  onDelete: (id: string) => void
  onBack: () => void
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
        <button onClick={onBack} className="p-1 rounded hover:bg-muted transition-colors">
          <ArrowLeft size={14} className="text-muted-foreground" />
        </button>
        <Clock size={14} className="text-muted-foreground" />
        <span className="text-sm font-medium flex-1">Chat History</span>
        <span className="text-[10px] text-muted-foreground">{chats.length} chats</span>
      </div>
      <div className="flex-1 overflow-auto">
        {chats.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            No previous chats yet.
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className="px-4 py-3 hover:bg-muted/50 cursor-pointer transition-colors group flex items-start gap-2"
                onClick={() => onSelect(chat)}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{chat.title}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {formatRelativeTime(chat.updatedAt)} &middot; {chat.messages.filter(m => m.role === "user").length} messages
                  </p>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(chat.id) }}
                  className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive transition-all shrink-0"
                  title="Delete chat"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Suggested Questions ───────────────────────────────────────── */

const SUGGESTED_QUESTIONS = [
  "What is total revenue by brand this year?",
  "Show me the demand forecast accuracy by product category",
  "What are the market trends for frozen desserts?",
  "Which customers have the highest revenue?",
]

/* ── Width constants ───────────────────────────────────────────── */

const WIDTH_NARROW = 460
const WIDTH_WIDE = 720
const WIDTH_MIN = 380
const WIDTH_MAX = 900

/* ── Main Component ────────────────────────────────────────────── */

export function ChatSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [streaming, setStreaming] = useState(false)
  const [streamBlocks, setStreamBlocks] = useState<ContentBlock[]>([])
  const [panelWidth, setPanelWidth] = useState(WIDTH_NARROW)
  const [isWide, setIsWide] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [chatHistory, setChatHistory] = useState<SavedChat[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)

  // Load chat history on mount
  useEffect(() => {
    setChatHistory(loadChats())
  }, [])

  // Auto-save current conversation
  useEffect(() => {
    if (messages.length === 0) return
    const serializable = messages.map(m => ({
      role: m.role,
      content: m.content,
      // Strip blocks with non-serializable refs (chartSpec is fine, resultSet is fine)
      blocks: m.blocks?.map(b => ({ ...b })),
    }))

    setChatHistory(prev => {
      const id = activeChatId || generateId()
      if (!activeChatId) setActiveChatId(id)
      const existing = prev.findIndex(c => c.id === id)
      const chat: SavedChat = {
        id,
        title: chatTitle(messages),
        messages: serializable,
        createdAt: existing >= 0 ? prev[existing].createdAt : Date.now(),
        updatedAt: Date.now(),
      }
      const updated = existing >= 0
        ? prev.map(c => c.id === id ? chat : c)
        : [chat, ...prev]
      saveChats(updated)
      return updated
    })
  }, [messages, activeChatId])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
    }
  }, [messages, streamBlocks])

  useEffect(() => {
    if (open && inputRef.current && !showHistory) {
      setTimeout(() => inputRef.current?.focus(), 300)
    }
  }, [open, showHistory])

  // Drag-to-resize
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragRef.current = { startX: e.clientX, startWidth: panelWidth }

    const handleMove = (ev: MouseEvent) => {
      if (!dragRef.current) return
      const delta = dragRef.current.startX - ev.clientX
      const newWidth = Math.min(WIDTH_MAX, Math.max(WIDTH_MIN, dragRef.current.startWidth + delta))
      setPanelWidth(newWidth)
      setIsWide(newWidth > (WIDTH_NARROW + WIDTH_WIDE) / 2)
    }

    const handleUp = () => {
      dragRef.current = null
      document.removeEventListener("mousemove", handleMove)
      document.removeEventListener("mouseup", handleUp)
      document.body.style.cursor = ""
      document.body.style.userSelect = ""
    }

    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
    document.addEventListener("mousemove", handleMove)
    document.addEventListener("mouseup", handleUp)
  }, [panelWidth])

  const toggleWidth = useCallback(() => {
    if (isWide) {
      setPanelWidth(WIDTH_NARROW)
      setIsWide(false)
    } else {
      setPanelWidth(WIDTH_WIDE)
      setIsWide(true)
    }
  }, [isWide])

  const handleNewChat = useCallback(() => {
    if (streaming) abortRef.current?.abort()
    setMessages([])
    setStreamBlocks([])
    setInput("")
    setActiveChatId(null)
    setShowHistory(false)
  }, [streaming])

  const handleSelectChat = useCallback((chat: SavedChat) => {
    if (streaming) abortRef.current?.abort()
    setMessages(chat.messages)
    setStreamBlocks([])
    setActiveChatId(chat.id)
    setShowHistory(false)
    setInput("")
  }, [streaming])

  const handleDeleteChat = useCallback((id: string) => {
    setChatHistory(prev => {
      const updated = prev.filter(c => c.id !== id)
      saveChats(updated)
      return updated
    })
    if (activeChatId === id) {
      setMessages([])
      setActiveChatId(null)
    }
  }, [activeChatId])

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || streaming) return
    const userMsg: Message = { role: "user", content: text.trim() }
    const conversation = [...messages, userMsg]
    setMessages(conversation)
    setInput("")
    setStreaming(true)
    setStreamBlocks([])

    const blocks: ContentBlock[] = []
    let textAccum = ""
    let thinkingAccum = ""

    function updateBlocks() {
      const result: ContentBlock[] = [...blocks]
      if (thinkingAccum) {
        const existing = result.findIndex(b => b.type === "thinking")
        if (existing >= 0) result[existing] = { type: "thinking", text: thinkingAccum }
        else result.push({ type: "thinking", text: thinkingAccum })
      }
      if (textAccum) {
        const existing = result.findIndex(b => b.type === "text" && !b.title)
        if (existing >= 0) result[existing] = { type: "text", text: textAccum }
        else result.push({ type: "text", text: textAccum })
      }
      setStreamBlocks([...result])
    }

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.map(m => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
        throw new Error(errData.error || `HTTP ${res.status}`)
      }

      if (!res.body) throw new Error("No response body")

      const reader = res.body.getReader()

      await new Promise<void>((resolve) => {
        parseSSEStream(
          reader,
          (eventType, data) => {
            try {
              const parsed = JSON.parse(data)

              switch (eventType) {
                case "response.text.delta":
                  textAccum += parsed.text || ""
                  updateBlocks()
                  break
                case "response.thinking.delta":
                  thinkingAccum += parsed.text || ""
                  updateBlocks()
                  break
                case "response.status":
                  blocks.push({ type: "status", status: parsed.status, message: parsed.message })
                  updateBlocks()
                  break
                case "response.tool_result.status":
                  blocks.push({ type: "tool_status", toolName: parsed.tool_name, toolType: parsed.tool_type, message: parsed.message, status: parsed.status })
                  updateBlocks()
                  break
                case "response.table":
                  if (parsed.result_set) {
                    blocks.push({ type: "table", resultSet: parsed.result_set, title: parsed.title })
                    updateBlocks()
                  }
                  break
                case "response.chart":
                  if (parsed.chart_spec) {
                    blocks.push({ type: "chart", chartSpec: parsed.chart_spec })
                    updateBlocks()
                  }
                  break
                case "response.tool_result.analyst.delta":
                  if (parsed.delta?.result_set) {
                    blocks.push({ type: "table", resultSet: parsed.delta.result_set, title: "Query Results" })
                    updateBlocks()
                  }
                  if (parsed.delta?.text) {
                    textAccum += parsed.delta.text
                    updateBlocks()
                  }
                  break
                case "response":
                  break
                case "error":
                  textAccum += `\n\n**Error:** ${parsed.message || "Unknown error"}`
                  updateBlocks()
                  break
              }
            } catch { /* ignore non-JSON */ }
          },
          () => resolve(),
        )
      })

      const finalBlocks: ContentBlock[] = []
      if (thinkingAccum) finalBlocks.push({ type: "thinking", text: thinkingAccum })
      for (const b of blocks) {
        if (b.type === "table" || b.type === "chart") finalBlocks.push(b)
      }
      if (textAccum) finalBlocks.push({ type: "text", text: textAccum })

      if (finalBlocks.length === 0) {
        finalBlocks.push({ type: "text", text: "I wasn't able to generate a response. Please try again." })
      }

      setMessages(prev => [...prev, { role: "assistant", content: textAccum, blocks: finalBlocks }])
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        setMessages(prev => [...prev, {
          role: "assistant", content: "Request cancelled.",
          blocks: [{ type: "text", text: "*Request cancelled.*" }],
        }])
      } else {
        setMessages(prev => [...prev, {
          role: "assistant", content: (e as Error).message,
          blocks: [{ type: "text", text: `**Error:** ${(e as Error).message}` }],
        }])
      }
    } finally {
      setStreaming(false)
      setStreamBlocks([])
      abortRef.current = null
    }
  }, [messages, streaming])

  const handleStop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  return (
    <div
      className={`fixed top-14 right-0 h-[calc(100vh-3.5rem)] z-50 transition-all duration-300 ease-in-out ${open ? "translate-x-0" : "translate-x-full"}`}
      style={{ width: panelWidth }}
    >
      {/* Drag handle on left edge */}
      <div
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 hover:bg-[var(--brand-primary)]/30 active:bg-[var(--brand-primary)]/50 transition-colors"
        onMouseDown={handleDragStart}
      />

      <div className="h-full flex flex-col bg-card border-l border-border shadow-2xl ml-1.5">
        {/* Header */}
        <div className="px-3 py-2.5 border-b border-border flex items-center gap-1.5 shrink-0" style={{ backgroundColor: "var(--brand-nav-bg)" }}>
          <Sparkles size={15} className="text-white shrink-0" />
          <span className="text-sm font-semibold text-white flex-1 truncate">Demand Intelligence Agent</span>
          <span className="text-[10px] text-white/40 font-mono shrink-0">opus-4.8</span>

          {/* Widen/narrow toggle */}
          <button
            onClick={toggleWidth}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            title={isWide ? "Narrow panel" : "Widen panel"}
          >
            {isWide ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
          </button>

          {/* History */}
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`p-1 rounded hover:bg-white/10 transition-colors ${showHistory ? "text-white bg-white/10" : "text-white/60 hover:text-white"}`}
            title="Chat history"
          >
            <Clock size={14} />
          </button>

          {/* New chat */}
          <button
            onClick={handleNewChat}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            title="New chat"
          >
            <Plus size={14} />
          </button>

          {/* Close */}
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        {/* History panel or chat */}
        {showHistory ? (
          <ChatHistoryPanel
            chats={chatHistory}
            onSelect={handleSelectChat}
            onDelete={handleDeleteChat}
            onBack={() => setShowHistory(false)}
          />
        ) : (
          <>
            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-4">
              {messages.length === 0 && !streaming && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Ask me anything about your data.
                  </p>
                  <p className="text-xs text-muted-foreground/60">
                    Powered by Cortex Agent with claude-opus-4-8
                  </p>
                  <div className="space-y-2 pt-1">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        onClick={() => sendMessage(q)}
                        className="w-full text-left text-sm p-3 rounded-lg border border-border hover:bg-muted hover:border-muted-foreground/20 transition-all"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  {msg.role === "user" ? (
                    <div
                      className="max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2 text-sm text-white"
                      style={{ backgroundColor: "var(--brand-primary)" }}
                    >
                      {msg.content}
                    </div>
                  ) : (
                    <div className="max-w-[95%] rounded-2xl rounded-bl-sm bg-muted/50 px-3.5 py-2.5">
                      {msg.blocks ? (
                        <AssistantMessage blocks={msg.blocks} />
                      ) : (
                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {streaming && streamBlocks.length > 0 && (
                <div className="flex justify-start">
                  <div className="max-w-[95%] rounded-2xl rounded-bl-sm bg-muted/50 px-3.5 py-2.5">
                    <AssistantMessage blocks={streamBlocks} isStreaming />
                    <span className="inline-block w-1.5 h-4 bg-foreground/70 animate-pulse ml-0.5 -mb-0.5 rounded-sm" />
                  </div>
                </div>
              )}

              {streaming && streamBlocks.length === 0 && (
                <div className="flex justify-start">
                  <div className="bg-muted/50 rounded-2xl rounded-bl-sm px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <div className="flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "0ms" }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "150ms" }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                      <span className="text-xs">Connecting to agent...</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Input */}
            <div className="p-3 border-t border-border shrink-0">
              {streaming && (
                <button
                  onClick={handleStop}
                  className="w-full mb-2 py-1.5 text-xs text-muted-foreground border border-border rounded-lg hover:bg-muted transition-colors"
                >
                  Stop generating
                </button>
              )}
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault()
                      sendMessage(input)
                    }
                  }}
                  placeholder="Ask a question..."
                  className="flex-1 px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/50 focus:border-[var(--brand-primary)] transition-all"
                  disabled={streaming}
                />
                <button
                  onClick={() => sendMessage(input)}
                  disabled={streaming || !input.trim()}
                  className="p-2.5 rounded-xl text-white disabled:opacity-40 transition-all hover:opacity-90"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
````

### FILE: components/filter-bar.tsx

````tsx
"use client"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Filter } from "lucide-react"

export interface FilterState {
  [key: string]: string
}

interface FilterOption {
  key: string
  label: string
  options: { value: string; label: string }[]
}

interface FilterBarProps {
  value: FilterState
  onChange: (f: FilterState) => void
  show?: string[]
}

export function useFilters(keys: string[] = []) {
  const [filters, setFilters] = useState<FilterState>(
    Object.fromEntries(keys.map(k => [k, ""]))
  )
  const hasFilter = Object.values(filters).some(Boolean)
  return { filters, setFilters, hasFilter }
}

export function FilterBar({ value, onChange, show }: FilterBarProps) {
  const { data } = useQuery<FilterOption[]>({
    queryKey: ["filter-options"],
    queryFn: () => fetch("/api/filters").then(r => r.json()),
    staleTime: 60000,
  })

  if (!data) return null
  const visible = show ? data.filter(f => show.includes(f.key)) : data

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Filter size={14} className="text-muted-foreground shrink-0" />
      {visible.map(f => (
        <select
          key={f.key}
          value={value[f.key] || ""}
          onChange={e => onChange({ ...value, [f.key]: e.target.value })}
          className="px-2.5 py-1.5 border rounded-md bg-card text-sm"
        >
          <option value="">All {f.label}</option>
          {f.options.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      ))}
      {Object.values(value).some(Boolean) && (
        <button
          onClick={() => onChange(Object.fromEntries(Object.keys(value).map(k => [k, ""])))}
          className="text-xs text-muted-foreground hover:text-foreground underline"
        >
          Clear
        </button>
      )}
    </div>
  )
}
````

### FILE: components/query-card.tsx

````tsx
"use client"

import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"

type SingleResult = {
  mode: string
  result: { USER: string; ROLE: string } | null
  error?: string
}

type QueryResponse = {
  service: SingleResult
  caller: SingleResult
}

async function fetchQuery(): Promise<QueryResponse> {
  const res = await fetch("/api/query")
  if (!res.ok) throw new Error(`HTTP error ${res.status}`)
  const json = await res.json()
  if (json.error) throw new Error(json.error)
  return json
}

export function QueryCard() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["query"],
    queryFn: fetchQuery,
  })

  const svc = data?.service
  const cal = data?.caller

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Service context vs user context</CardTitle>
          <CardDescription>
            Compares{" "}
            <Badge variant="secondary" className="font-mono text-xs">CURRENT_USER()</Badge>
            {" "}and{" "}
            <Badge variant="secondary" className="font-mono text-xs">CURRENT_ROLE()</Badge>
            {" "}between the service token and the caller&apos;s (user) token.
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label="Refresh"
          className="shrink-0 ml-2"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </CardHeader>
      <CardContent>
        {error && <p className="text-sm text-destructive">{error.message}</p>}
        {!data && !error && (
          <div className="space-y-3">
            <div className="flex gap-4">
              <Skeleton className="h-4 w-[60px]" />
              <Skeleton className="h-4 w-[100px]" />
              <Skeleton className="h-4 w-[100px]" />
            </div>
            <div className="flex gap-4">
              <Skeleton className="h-4 w-[60px]" />
              <Skeleton className="h-4 w-[80px]" />
              <Skeleton className="h-4 w-[80px]" />
            </div>
            <div className="flex gap-4">
              <Skeleton className="h-4 w-[60px]" />
              <Skeleton className="h-4 w-[80px]" />
              <Skeleton className="h-4 w-[80px]" />
            </div>
          </div>
        )}
        {data && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead />
                <TableHead>Service</TableHead>
                <TableHead>Caller</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableHead className="w-20">USER</TableHead>
                <TableCell>
                  {svc?.error ? (
                    <span className="text-destructive">{svc.error}</span>
                  ) : (
                    svc?.result?.USER ?? "—"
                  )}
                </TableCell>
                <TableCell>
                  {cal?.error ? (
                    <span className="text-destructive">{cal.error}</span>
                  ) : (
                    cal?.result?.USER ?? "—"
                  )}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHead className="w-20">ROLE</TableHead>
                <TableCell>
                  {svc?.error ? (
                    <span className="text-destructive">{svc.error}</span>
                  ) : (
                    svc?.result?.ROLE ?? "—"
                  )}
                </TableCell>
                <TableCell>
                  {cal?.error ? (
                    <span className="text-destructive">{cal.error}</span>
                  ) : (
                    cal?.result?.ROLE ?? "—"
                  )}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
````

### FILE: components/query-provider.tsx

````tsx
"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState } from "react"

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient())
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
````

### FILE: components/session-card.tsx

````tsx
// Server Component — queries Snowflake at request time and renders session info.
// Change QUERY to fetch from your own tables.

import { querySnowflake } from "@/lib/snowflake"
import { Table, TableBody, TableCell, TableHead, TableRow } from "@/components/ui/table"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"

const QUERY = `
  SELECT
    CURRENT_ACCOUNT()    AS ACCOUNT,
    CURRENT_REGION()     AS REGION,
    CURRENT_USER()       AS "USER",
    CURRENT_ROLE()       AS ROLE,
    CURRENT_WAREHOUSE()  AS WAREHOUSE,
    CURRENT_DATABASE()   AS "DATABASE",
    CURRENT_SCHEMA()     AS "SCHEMA",
    CURRENT_TIMESTAMP()  AS TIMESTAMP
`

export function SessionCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Server Side Rendering</CardTitle>
        <CardDescription>
          Calls an API route that returns the current information about the Snowflake session.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="h-4 w-[120px]" />
              <Skeleton className="h-4 w-[180px]" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export async function SessionCard() {
  let session: Record<string, any> | null = null
  let error: string | null = null

  try {
    const rows = await querySnowflake(QUERY)
    session = rows[0] ?? null
  } catch (e) {
    error = e instanceof Error ? e.message : "Unknown error"
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Server Side Rendering</CardTitle>
        <CardDescription>
          Calls an API route that returns the current information about the Snowflake session.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Query failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : session ? (
          <Table>
            <TableBody>
              {Object.entries(session).map(([key, value]) => (
                <TableRow key={key}>
                  <TableHead className="w-40">{key}</TableHead>
                  <TableCell>{String(value ?? "—")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </CardContent>
    </Card>
  )
}
````

### FILE: components/tabs/architecture.tsx

````tsx
"use client"
import { useEffect, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

// Architecture tab: renders the Phase 6 diagram (public/architecture.html) inline.
// The diagram keeps all its CSS under .sf-arch and has no scripts, so we take only
// its <style> and <div class="sf-arch"> and drop everything else.
type State = { status: "loading" } | { status: "missing" } | { status: "ready"; css: string; markup: string }

function extract(html: string): { css: string; markup: string } | null {
  const doc = new DOMParser().parseFromString(html, "text/html")
  const root = doc.querySelector(".sf-arch")
  if (!root) return null
  root.querySelectorAll("script, foreignObject, iframe").forEach((el) => el.remove())
  root.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.startsWith("on")) el.removeAttribute(attr.name)
    }
    if (el.tagName.toLowerCase() === "a") {
      el.setAttribute("target", "_blank")
      el.setAttribute("rel", "noopener noreferrer")
    }
  })
  const css = Array.from(doc.querySelectorAll("style"))
    .map((s) => s.textContent ?? "")
    .join("\n")
  return { css, markup: root.outerHTML }
}

export function ArchitectureTab() {
  const [state, setState] = useState<State>({ status: "loading" })

  useEffect(() => {
    fetch("/architecture.html", { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      .then((html) => {
        const parts = extract(html)
        setState(parts ? { status: "ready", ...parts } : { status: "missing" })
      })
      .catch(() => setState({ status: "missing" }))
  }, [])

  if (state.status === "loading") return <Skeleton className="h-[600px] w-full max-w-[1600px] mx-auto rounded-xl" />

  if (state.status === "missing")
    return (
      <Card className="max-w-2xl mx-auto mt-12">
        <CardContent className="py-10 text-center text-muted-foreground">
          The architecture diagram has not been generated for this demo yet.
        </CardContent>
      </Card>
    )

  return (
    <div className="max-w-[1800px] mx-auto rounded-xl bg-white p-2 shadow-sm">
      <style>{state.css}</style>
      <div dangerouslySetInnerHTML={{ __html: state.markup }} />
    </div>
  )
}
````

### FILE: components/tabs/dashboard.tsx

````tsx
"use client"
import { useQuery, keepPreviousData } from "@tanstack/react-query"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"
import { CHART_COLORS } from "@/lib/constants"
import { Skeleton } from "@/components/ui/skeleton"

export function DashboardTab() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => fetch("/api/dashboard").then(r => r.json()),
    placeholderData: keepPreviousData,
  })

  if (isLoading && !data) return <LoadingSkeleton />
  if (!data || data.error) return <div className="text-destructive p-8">Failed to load: {data?.error}</div>

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {/* KPI Row — customize per customer */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {data.kpis?.map((kpi: { label: string; value: string }, i: number) => (
          <Card key={i}>
            <CardContent className="pt-4 pb-3 px-4">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{kpi.label}</p>
              <p className="text-xl font-bold mt-1 tracking-tight">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Example chart — customize per customer */}
      {data.chartData && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Overview</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data.chartData}>
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="grid grid-cols-4 gap-3">{[1, 2, 3, 4].map(i => <div key={i} className="h-20 bg-muted rounded-lg" />)}</div>
      <div className="h-72 bg-muted rounded-lg" />
    </div>
  )
}
````

### FILE: components/theme-provider.tsx

````tsx
"use client"

import { createContext, useContext, useEffect, useState } from "react"

type Theme = "light" | "dark" | "system"

interface ThemeContextValue {
  theme: Theme
  resolvedTheme: "light" | "dark"
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
})

export function useTheme() {
  return useContext(ThemeContext)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system")
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light")

  // Load stored preference on mount
  useEffect(() => {
    const stored = localStorage.getItem("theme") as Theme | null
    if (stored === "light" || stored === "dark" || stored === "system") {
      setThemeState(stored)
    }
  }, [])

  // Apply theme class whenever theme changes
  useEffect(() => {
    const root = document.documentElement
    const resolved =
      theme === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : theme

    setResolvedTheme(resolved)
    root.classList.toggle("dark", resolved === "dark")
  }, [theme])

  // Keep in sync with OS preference changes when using system theme
  useEffect(() => {
    if (theme !== "system") return
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const handler = (e: MediaQueryListEvent) => {
      const next = e.matches ? "dark" : "light"
      setResolvedTheme(next)
      document.documentElement.classList.toggle("dark", e.matches)
    }
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [theme])

  function setTheme(next: Theme) {
    setThemeState(next)
    localStorage.setItem("theme", next)
  }

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
````

### FILE: components/theme-toggle.tsx

````tsx
"use client"

import { useTheme } from "@/components/theme-provider"
import { Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
    </Button>
  )
}
````

### FILE: components/time-card.tsx

````tsx
"use client"

import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"

async function fetchTime(): Promise<{ time: string }> {
  const res = await fetch("/api/time")
  if (!res.ok) throw new Error(`HTTP error ${res.status}`)
  const data = await res.json()
  if (data.error) throw new Error(data.error)
  return data
}

export function TimeCard() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["time"],
    queryFn: fetchTime,
  })

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Calling an API endpoint</CardTitle>
          <CardDescription>
            Calls an API route that returns the current Snowflake timestamp.
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label="Refresh"
          className="shrink-0 ml-2"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </CardHeader>
      <Separator />
      <CardContent className="flex-1 flex flex-col items-center justify-center text-center py-8 bg-muted rounded-b-lg">
        {error && <p className="text-sm text-destructive">{error.message}</p>}
        {!data && !error && (
          <div className="space-y-2 flex flex-col items-center">
            <Skeleton className="h-3 w-[120px]" />
            <Skeleton className="h-7 w-[220px]" />
          </div>
        )}
        {data && (
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Snowflake Timestamp</p>
            <p className="text-2xl font-semibold tabular-nums">{data.time}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
````

### FILE: components/ui/alert.tsx

````tsx
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative w-full rounded-lg border p-4 [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:text-foreground",
  {
    variants: {
      variant: {
        default: "bg-background text-foreground",
        destructive:
          "border-destructive/50 text-destructive dark:border-destructive [&>svg]:text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
))
Alert.displayName = "Alert"

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("mb-1 font-medium leading-none tracking-tight", className)}
    {...props}
  />
))
AlertTitle.displayName = "AlertTitle"

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm [&_p]:leading-relaxed", className)}
    {...props}
  />
))
AlertDescription.displayName = "AlertDescription"

export { Alert, AlertTitle, AlertDescription }
````

### FILE: components/ui/badge.tsx

````tsx
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        outline: "text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
````

### FILE: components/ui/button.tsx

````tsx
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
````

### FILE: components/ui/card.tsx

````tsx
import * as React from "react"

import { cn } from "@/lib/utils"

const Card = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "rounded-lg border bg-card text-card-foreground shadow-sm",
      className
    )}
    {...props}
  />
))
Card.displayName = "Card"

const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1.5 p-6", className)}
    {...props}
  />
))
CardHeader.displayName = "CardHeader"

const CardTitle = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "text-2xl font-semibold leading-none tracking-tight",
      className
    )}
    {...props}
  />
))
CardTitle.displayName = "CardTitle"

const CardDescription = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
CardDescription.displayName = "CardDescription"

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-6 pt-0", className)} {...props} />
))
CardContent.displayName = "CardContent"

const CardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center p-6 pt-0", className)}
    {...props}
  />
))
CardFooter.displayName = "CardFooter"

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent }
````

### FILE: components/ui/separator.tsx

````tsx
"use client"

import * as React from "react"
import * as SeparatorPrimitive from "@radix-ui/react-separator"

import { cn } from "@/lib/utils"

const Separator = React.forwardRef<
  React.ElementRef<typeof SeparatorPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>
>(
  (
    { className, orientation = "horizontal", decorative = true, ...props },
    ref
  ) => (
    <SeparatorPrimitive.Root
      ref={ref}
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border",
        orientation === "horizontal" ? "h-[1px] w-full" : "h-full w-[1px]",
        className
      )}
      {...props}
    />
  )
)
Separator.displayName = SeparatorPrimitive.Root.displayName

export { Separator }
````

### FILE: components/ui/skeleton.tsx

````tsx
import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-primary/20 dark:bg-primary/15", className)}
      {...props}
    />
  )
}

export { Skeleton }
````

### FILE: components/ui/table.tsx

````tsx
import * as React from "react"

import { cn } from "@/lib/utils"

const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement>
>(({ className, ...props }, ref) => (
  <div className="relative w-full overflow-auto">
    <table
      ref={ref}
      className={cn("w-full caption-bottom text-sm", className)}
      {...props}
    />
  </div>
))
Table.displayName = "Table"

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn("[&_tr]:border-b", className)} {...props} />
))
TableHeader.displayName = "TableHeader"

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn("[&_tr:last-child]:border-0", className)}
    {...props}
  />
))
TableBody.displayName = "TableBody"

const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn(
      "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
      className
    )}
    {...props}
  />
))
TableRow.displayName = "TableRow"

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      "h-10 px-4 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
      className
    )}
    {...props}
  />
))
TableHead.displayName = "TableHead"

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn(
      "p-4 align-middle [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
      className
    )}
    {...props}
  />
))
TableCell.displayName = "TableCell"

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell }
````

### FILE: components.json

````json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "default",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "app/globals.css",
    "baseColor": "slate",
    "cssVariables": true
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils"
  }
}
````

### FILE: lib/constants.ts

````ts
export const APP_TITLE = "<APP_TITLE>"
export const APP_SUBTITLE = "<APP_SUBTITLE>"
export const LOGO_SRC = "/<LOGO_FILE>"

export const BRAND_COLORS = {
  primary: "<BRAND_PRIMARY>",
  navBg: "<BRAND_NAV_BG>",
  accent: "<BRAND_ACCENT>",
} as const

export const CHART_COLORS = [
  "<BRAND_PRIMARY>", "<BRAND_NAV_BG>", "<BRAND_ACCENT>", "#2196F3", "#4CAF50",
  "#FF9800", "#9C27B0", "#00BCD4", "#E91E63", "#607D8B",
] as const
````

### FILE: lib/snowflake.ts

````ts
/**
 * Snowflake query helper. Call from any server component or route handler:
 *   const rows = await querySnowflake("SELECT ...")
 *   const rows = await querySnowflake("SELECT ...", { callersRights: true })
 *   const rows = await querySnowflake("SELECT ...", { warehouse: "MY_WH" })
 *
 * Variable binding (recommended for any user-supplied values — prevents SQL injection):
 *   const rows = await querySnowflake(
 *     "SELECT * FROM t WHERE id = ? AND status = ?",
 *     { binds: [id, status] },
 *   )
 *   Use `?` placeholders in the SQL and pass values via the `binds` option. Binds are
 *   supported on both helpers and on queryWithToken(...). See the Snowflake SDK docs for
 *   supported bind value types.
 *
 * Which helper to use:
 *   - querySnowflake — default for simple, fast queries (small lookups, tight filters,
 *     typically well under ~10 seconds end-to-end).
 *   - querySnowflakeLongRunning — use when the work may exceed ~10 seconds or is
 *     warehouse-heavy (large scans, big aggregations, COPY/EXPORT, long-running
 *     procedures, resuming warehouse, etc.). Submits async, polls by query id, then
 *     fetches rows:
 *       const rows = await querySnowflakeLongRunning("CALL MY_LONG_JOB(...)")
 *   Same auth options (callersRights, pools) apply to both.
 *
 * Logging: by default prints concise lines (auth path, timing, truncated SQL, queryId on
 * success). Set SNOWFLAKE_SDK_QUIET=1 to disable. SDK internal logs stay at ERROR unless
 * you change snowflake.configure below.
 *
 * Auth is auto-detected (in priority order):
 *   1. SPCS token file (/snowflake/session/token) — read fresh on every call
 *   2. SNOWFLAKE_USER + SNOWFLAKE_PASSWORD env vars — password auth (local dev)
 *   3. ~/.snowflake/config.toml default connection — zero-config local dev
 *
 * Caller's rights applies only to a real (production) deployment. In local dev and in
 * a Workspaces preview the app runs in dev mode (NODE_ENV=development), where there is
 * no caller identity — so callersRights is ignored and queries fall back to the
 * owner's-rights service token.
 *
 * Connection pooling:
 *   Owner's rights: single pool per process, recreated when the service token rotates.
 *   Caller's rights: one pool per user+role (keyed by combined token), all drained
 *     when the service token rotates.
 *   Local dev pools (password / toml) are shared and never rotated.
 *
 * SPCS caller's rights helpers:
 *   queryWithToken(query, token) — runs a query with an explicit OAuth token.
 *   getServiceToken() — reads the SPCS service token from /snowflake/session/token.
 *   buildCallerRightsToken(callerUserToken) — combines service + caller tokens.
 *
 * Secrets:
 *   getSecret(name, type) — reads a Snowflake SECRET value at runtime. Use this instead of
 *     reading SNOWFLAKE_SECRET_* env vars or querying the SECRET object directly (see the
 *     getSecret docstring below). The secret must be declared under `secrets:` in app.yml to
 *     be available in SPCS.
 *
 * Cleanup:
 *   closePool() — drains and destroys all active pools on shutdown.
 */

import { headers } from "next/headers"
import fs from "fs"
import path from "path"
import os from "os"
import snowflake from "snowflake-sdk"

snowflake.configure({
  logLevel: "ERROR",
  ...(process.env.SNOWFLAKE_SDK_DISABLE_OCSP === "true" && { disableOCSPChecks: true, ocspFailOpen: true }),
})

const SPCS_TOKEN_PATH = "/snowflake/session/token"

const LOG_PREFIX = "[snowflake]"

/**
 * True when the app is NOT running as a real (production) deployment — i.e. local dev
 * (`next dev`) or a Workspaces preview, both of which run in dev mode with
 * NODE_ENV=development. Caller's rights only applies to a real deployment, so in these
 * modes there is no caller identity and queries fall back to the owner's-rights token.
 */
function isDevOrPreview(): boolean {
  return process.env.NODE_ENV === "development"
}

/**
 * Whether a query should run with caller's rights. Caller's rights applies only to a real
 * deployment; in local dev and in a Workspaces preview the app runs in dev mode
 * (NODE_ENV=development) with no caller identity, so caller's rights is not used. (SNOW-4012737)
 */
function shouldUseCallersRights(callersRights: boolean): boolean {
  return callersRights && !isDevOrPreview()
}

/**
 * Note — for the preview log pane — that a requested caller's-rights query ran with the
 * owner's-rights service token instead. Call this only inside the SPCS-token branch after
 * caller's rights was declined: there a declined-but-requested query is by construction a
 * Workspaces preview (service token present + dev mode). Local dev (no service token) never
 * reaches it and keeps its own "no effect outside SPCS" warning. (SNOW-4012737)
 */
function noteCallersRightsIgnoredInPreview(callersRights: boolean): void {
  if (callersRights) {
    sfLog("caller's rights ignored in preview — using the owner's-rights service token")
  }
}

/** Single-line SQL preview for logs (keeps log volume small). */
function previewSql(sql: string, maxLen = 200): string {
  const s = sql.replace(/\s+/g, " ").trim()
  if (s.length <= maxLen) return s
  return `${s.slice(0, maxLen)}…`
}

function sfLogQuiet(): boolean {
  const v = process.env.SNOWFLAKE_SDK_QUIET
  return v === "1" || v === "true"
}

function sfLog(message: string): void {
  if (sfLogQuiet()) return
  console.log(`${LOG_PREFIX} ${message}`)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Build the `parameters` fragment for `conn.execute` when a per-query warehouse
 * override is requested. Sets the QUERY_WAREHOUSE_NAME statement parameter so the
 * query runs on the given warehouse without a separate `USE WAREHOUSE` round-trip.
 */
function warehouseParams(warehouse?: string): { parameters?: Record<string, unknown> } {
  return warehouse ? { parameters: { QUERY_WAREHOUSE_NAME: warehouse } } : {}
}

/** SDK bind values for `?` placeholders. Kept as its own type since @types may lag. */
type Binds = snowflake.Binds

/** Build the `binds` fragment for `conn.execute` when bind values are provided. */
function bindParams(binds?: Binds): { binds?: Binds } {
  return binds && binds.length > 0 ? { binds } : {}
}

/** The SDK supports these; @types/snowflake-sdk may lag — keep cast at boundary. */
type PollingConnection = snowflake.Connection & {
  getQueryStatus: (queryId: string) => Promise<string>
  getResultsFromQueryId: (opts: { queryId: string }) => Promise<{ streamRows: () => NodeJS.ReadableStream }>
  isStillRunning: (status: string) => boolean
  isAnError: (status: string) => boolean
  getQueryStatusThrowIfError: (queryId: string) => Promise<string>
}

type ExecuteOptions = Parameters<snowflake.Connection["execute"]>[0] & { asyncExec?: boolean }

function streamRowsToArray(statement: { streamRows: () => NodeJS.ReadableStream }): Promise<Record<string, any>[]> {
  return new Promise((resolve, reject) => {
    const rows: Record<string, any>[] = []
    statement
      .streamRows()
      .on("error", (err: Error) => reject(err))
      .on("data", (row: Record<string, any>) => rows.push(row))
      .on("end", () => resolve(rows))
  })
}

/**
 * Submit `asyncExec`, poll `getQueryStatus` until the warehouse finishes, then fetch rows.
 * Keeps status logs sparse (default: at most once per minute while running).
 */
async function runLongRunningOnConnection(
  conn: PollingConnection,
  query: string,
  options: {
    pollIntervalMs: number
    statusLogIntervalMs: number
    maxWaitMs?: number
  },
  warehouse?: string,
  binds?: Binds,
): Promise<Record<string, any>[]> {
  const queryId = await new Promise<string>((resolve, reject) => {
    conn.execute({
      sqlText: query,
      asyncExec: true,
      ...warehouseParams(warehouse),
      ...bindParams(binds),
      complete: (err, stmt) => {
        if (err) reject(new Error(`Async submit failed: ${err.message}`))
        else resolve(stmt!.getQueryId())
      },
    } as ExecuteOptions)
  })

  const t0 = Date.now()
  sfLog(`long-running submitted queryId=${queryId} sql=${JSON.stringify(previewSql(query))}`)

  let lastStatusLog = t0
  while (true) {
    if (options.maxWaitMs !== undefined && Date.now() - t0 > options.maxWaitMs) {
      throw new Error(
        `Long-running query timed out after ${options.maxWaitMs}ms (queryId=${queryId})`,
      )
    }

    const status = await conn.getQueryStatus(queryId)
    if (conn.isAnError(status)) {
      try {
        await conn.getQueryStatusThrowIfError(queryId)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        throw new Error(`Query failed (queryId=${queryId}): ${msg}`)
      }
      throw new Error(`Query failed (queryId=${queryId}): ${status}`)
    }
    if (!conn.isStillRunning(status)) break

    const now = Date.now()
    if (now - lastStatusLog >= options.statusLogIntervalMs) {
      sfLog(
        `long-running poll queryId=${queryId} status=${status} elapsedMs=${now - t0}`,
      )
      lastStatusLog = now
    }
    await sleep(options.pollIntervalMs)
  }

  const statement = await conn.getResultsFromQueryId({ queryId })
  const rows = await streamRowsToArray(statement)
  sfLog(
    `long-running complete queryId=${queryId} rows=${rows.length} totalMs=${Date.now() - t0}`,
  )
  return rows
}

// --- Connection pool configuration ---

const POOL_CONFIG = {
  min: 0, // Start with no connections (lazy init)
  max: 10, // Scale up to 10 concurrent connections
}

// Owner's rights: single pool, recreated when the service token rotates.
let ownersPool: ReturnType<typeof snowflake.createPool> | null = null
let ownersPoolToken = ""

// Caller's rights: one pool per combined token (user+role), keyed by combined token.
// All pools are drained when the service token rotates.
const callersPool = new Map<string, ReturnType<typeof snowflake.createPool>>()
let callersServiceToken = ""

// Local dev pools.
let passwordPool: ReturnType<typeof snowflake.createPool> | null = null
let tomlPool: ReturnType<typeof snowflake.createPool> | null = null

function baseConfig(): snowflake.ConnectionOptions {
  const application = "SnowflakeAppRuntime"
  const base: snowflake.ConnectionOptions = { application }
  if (process.env.SNOWFLAKE_ACCOUNT) base.account = process.env.SNOWFLAKE_ACCOUNT
  if (process.env.SNOWFLAKE_WAREHOUSE) base.warehouse = process.env.SNOWFLAKE_WAREHOUSE
  if (process.env.SNOWFLAKE_ACCOUNT_URL) base.accessUrl = process.env.SNOWFLAKE_ACCOUNT_URL
  // SNOWFLAKE_HOST is commonly injected by eval/CI frameworks
  if (!base.accessUrl && process.env.SNOWFLAKE_HOST) {
    base.accessUrl = `https://${process.env.SNOWFLAKE_HOST}`
  }
  if (process.env.SNOWFLAKE_ROLE) base.role = process.env.SNOWFLAKE_ROLE
  if (process.env.SNOWFLAKE_DATABASE) base.database = process.env.SNOWFLAKE_DATABASE
  if (process.env.SNOWFLAKE_SCHEMA) base.schema = process.env.SNOWFLAKE_SCHEMA
  return base
}

// --- ~/.snowflake/connections.toml + config.toml reader ---

interface TomlConnection {
  account?: string
  user?: string
  password?: string
  host?: string
  port?: string | number
  warehouse?: string
  database?: string
  schema?: string
  region?: string
  role?: string
  authenticator?: string
  protocol?: string
  token_file_path?: string
  [key: string]: unknown
}

let _tomlConfigCache: { defaultName: string; connections: Record<string, TomlConnection> } | null | undefined

function normalizeConnectionsToml(doc: Record<string, any>): Record<string, TomlConnection> {
  const result: Record<string, TomlConnection> = {}
  for (const [key, val] of Object.entries(doc)) {
    if (key === "default_connection_name" || key === "connections") continue
    if (typeof val === "object" && val !== null && !Array.isArray(val)) {
      result[key] = val as TomlConnection
    }
  }
  if (typeof doc.connections === "object" && doc.connections !== null && !Array.isArray(doc.connections)) {
    Object.assign(result, doc.connections as Record<string, TomlConnection>)
  }
  return result
}

/**
 * Resolve a Snowflake connection from local TOML config files.
 *
 * Tries two file layouts (in order):
 *   1. ~/.snowflake/connections.toml — supports both nested ([connections.name])
 *      and legacy (top-level [name]) formats; nested wins on conflict.
 *   2. ~/.snowflake/config.toml — connections nested under [connections.*] sections.
 *
 * Both files may contain a `default_connection_name` key. The env var
 * SNOWFLAKE_CONNECTION_NAME takes priority, then SNOWFLAKE_DEFAULT_CONNECTION_NAME
 * (set by Cortex Code for SnowCLI compatibility), then the file-level default.
 *
 * Result is cached for the lifetime of the process.
 */
export function readTomlDefaultConnection(): TomlConnection | null {
  if (_tomlConfigCache === undefined) {
    _tomlConfigCache = null // mark as attempted
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { parse } = require("smol-toml") as { parse: (s: string) => Record<string, any> }
      const snowDir = process.env.SNOWFLAKE_HOME ?? path.join(os.homedir(), ".snowflake")

      let defaultName = ""
      let connections: Record<string, TomlConnection> = {}

      // connections.toml: top-level sections are connections
      const connPath = path.join(snowDir, "connections.toml")
      if (fs.existsSync(connPath)) {
        const doc = parse(fs.readFileSync(connPath, "utf8"))
        if (typeof doc.default_connection_name === "string") defaultName = doc.default_connection_name
        connections = normalizeConnectionsToml(doc)
      }

      // config.toml: connections nested under [connections.*], also has default_connection_name
      const configPath = path.join(snowDir, "config.toml")
      if (fs.existsSync(configPath)) {
        const doc = parse(fs.readFileSync(configPath, "utf8"))
        if (!defaultName && typeof doc.default_connection_name === "string") {
          defaultName = doc.default_connection_name
        }
        // Only use config.toml connections if connections.toml had none
        if (Object.keys(connections).length === 0) {
          connections = (doc.connections ?? {}) as Record<string, TomlConnection>
        }
      }

      // General SNOWFLAKE_<KEY> env vars overlay on every toml connection (spec §3.B)
      const envOverlay: Partial<TomlConnection> = {}
      const CONN_KEYS = new Set(["account","user","password","database","schema","role","warehouse","protocol","host","port","region","authenticator"])
      for (const [k, v] of Object.entries(process.env)) {
        if (!k.startsWith("SNOWFLAKE_") || k === "SNOWFLAKE_CONNECTION_NAME" || k === "SNOWFLAKE_DEFAULT_CONNECTION_NAME" || k === "SNOWFLAKE_HOME") continue
        const field = k.slice("SNOWFLAKE_".length).toLowerCase()
        if (CONN_KEYS.has(field)) (envOverlay as Record<string, string>)[field] = v!
      }
      if (Object.keys(envOverlay).length > 0) {
        for (const name of Object.keys(connections)) {
          connections[name] = { ...connections[name], ...envOverlay }
        }
      }

      // SNOWFLAKE_CONNECTION_NAME overrides file-level default
      if (process.env.SNOWFLAKE_CONNECTION_NAME) {
        defaultName = process.env.SNOWFLAKE_CONNECTION_NAME
      } else if (process.env.SNOWFLAKE_DEFAULT_CONNECTION_NAME) {
        defaultName = process.env.SNOWFLAKE_DEFAULT_CONNECTION_NAME
      }

      _tomlConfigCache = { defaultName, connections }
    } catch {
      // parse error or smol-toml not installed — silently skip
      return null
    }
  }

  if (!_tomlConfigCache) return null

  const { defaultName, connections } = _tomlConfigCache
  const names = Object.keys(connections)
  if (names.length === 0) return null

  const conn = (defaultName && connections[defaultName]) || connections[names[0]]
  return conn ?? null
}

/** Reset the connection config cache. Exported for testing only. */
export function resetTomlConfigCache() {
  _tomlConfigCache = undefined
}

function tomlConnectionConfig(conn: TomlConnection): snowflake.ConnectionOptions {
  // Use SDK's normalizeConnectionOptions for snake_case -> camelCase + key aliases
  // Type assertion needed until @types/snowflake-sdk includes normalizeConnectionOptions
  const normalize = (snowflake as unknown as { normalizeConnectionOptions: (o: Record<string, unknown>) => snowflake.ConnectionOptions }).normalizeConnectionOptions
  const normalized = normalize(conn as Record<string, unknown>)
  // SDK doesn't handle host/port/protocol -> accessUrl, so we do it here
  if (conn.host && !normalized.accessUrl) {
    const protocol = conn.protocol ?? "https"
    const port = conn.port ? `:${conn.port}` : ""
    normalized.accessUrl = `${protocol}://${conn.host}${port}`
  }
  // The SDK only reads token_file_path when it loads the TOML itself
  // (createConnection with no options). Because we build the options object and
  // pass it to createConnection/createPool, the SDK ignores token_file_path and
  // sends an empty OAuth token, which the server rejects with error 390303.
  // So read the token file ourselves for plain "oauth" auth.
  if (
    !normalized.token &&
    typeof normalized.authenticator === "string" &&
    normalized.authenticator.toUpperCase() === "OAUTH" &&
    conn.token_file_path
  ) {
    normalized.token = fs.readFileSync(conn.token_file_path, "utf8").trim()
  }
  return normalized
}

// --- Pool helpers ---

function getOwnersPool(serviceToken: string): ReturnType<typeof snowflake.createPool> {
  if (ownersPool && ownersPoolToken !== serviceToken) {
    sfLog("pool: draining owner's-rights pool (SPCS service token rotated)")
    ownersPool.drain()
    ownersPool = null
  }
  if (!ownersPool) {
    sfLog("pool: creating owner's-rights OAuth pool (SPCS)")
    ownersPool = snowflake.createPool(
      { ...baseConfig(), authenticator: "OAUTH", token: serviceToken },
      POOL_CONFIG,
    )
    ownersPoolToken = serviceToken
  }
  return ownersPool
}

function getCallersPool(combinedToken: string, serviceToken: string): ReturnType<typeof snowflake.createPool> {
  // Service token rotated — all combined tokens are stale, drain everything.
  if (callersServiceToken !== serviceToken) {
    if (callersPool.size > 0) {
      sfLog(`pool: draining ${callersPool.size} caller's-rights pool(s) (SPCS service token rotated)`)
    }
    for (const pool of callersPool.values()) pool.drain()
    callersPool.clear()
    callersServiceToken = serviceToken
  }
  if (!callersPool.has(combinedToken)) {
    sfLog("pool: creating caller's-rights OAuth pool (SPCS)")
    callersPool.set(
      combinedToken,
      snowflake.createPool(
        { ...baseConfig(), authenticator: "OAUTH", token: combinedToken },
        POOL_CONFIG,
      ),
    )
  }
  return callersPool.get(combinedToken)!
}

function getPasswordPool(): ReturnType<typeof snowflake.createPool> {
  if (!passwordPool) {
    sfLog("pool: creating password-auth pool (SNOWFLAKE_USER)")
    passwordPool = snowflake.createPool(
      {
        ...baseConfig(),
        username: process.env.SNOWFLAKE_USER,
        password: process.env.SNOWFLAKE_PASSWORD,
      },
      POOL_CONFIG,
    )
  }
  return passwordPool
}

function getTomlPool(conn: TomlConnection): ReturnType<typeof snowflake.createPool> {
  if (!tomlPool) {
    sfLog("pool: creating TOML default-connection pool (~/.snowflake)")
    tomlPool = snowflake.createPool({ ...tomlConnectionConfig(conn), ...baseConfig() }, POOL_CONFIG)
  }
  return tomlPool
}

function queryWithPool(
  pool: ReturnType<typeof snowflake.createPool>,
  query: string,
  authTag: string,
  warehouse?: string,
  binds?: Binds,
): Promise<Record<string, any>[]> {
  return pool.use(async (conn) => {
    const t0 = Date.now()
    sfLog(`query start mode=${authTag} sql=${JSON.stringify(previewSql(query))}`)
    return new Promise<Record<string, any>[]>((res, rej) => {
      conn.execute({
        sqlText: query,
        ...warehouseParams(warehouse),
        ...bindParams(binds),
        complete: (err, stmt, rows) => {
          const ms = Date.now() - t0
          const qid =
            stmt && typeof stmt.getQueryId === "function" ? ` queryId=${stmt.getQueryId()}` : ""
          if (err) {
            sfLog(`query error mode=${authTag} afterMs=${ms}${qid}: ${err.message}`)
            rej(new Error(`Query failed: ${err.message}`))
          } else {
            const out = (rows ?? []) as Record<string, any>[]
            sfLog(`query ok mode=${authTag} rows=${out.length} afterMs=${ms}${qid}`)
            res(out)
          }
        },
      })
    })
  })
}

function queryWithPoolLongRunning(
  pool: ReturnType<typeof snowflake.createPool>,
  query: string,
  authTag: string,
  longOpts: { pollIntervalMs: number; statusLogIntervalMs: number; maxWaitMs?: number },
  warehouse?: string,
  binds?: Binds,
): Promise<Record<string, any>[]> {
  return pool.use(async (conn) => {
    sfLog(`long-running start mode=${authTag} sql=${JSON.stringify(previewSql(query))}`)
    return runLongRunningOnConnection(conn as unknown as PollingConnection, query, longOpts, warehouse, binds)
  })
}

// --- One-shot connection helper (used for per-request tokens) ---

function connectAndQuery(
  config: snowflake.ConnectionOptions,
  query: string,
  authTag: string,
  warehouse?: string,
  binds?: Binds,
): Promise<Record<string, any>[]> {
  const conn = snowflake.createConnection(config)
  const t0 = Date.now()
  sfLog(`query start mode=${authTag} (one-shot) sql=${JSON.stringify(previewSql(query))}`)
  return new Promise((resolve, reject) => {
    conn.connect((err) => {
      if (err) {
        sfLog(`connect failed mode=${authTag}: ${err.message}`)
        return reject(new Error(`Snowflake connection failed: ${err.message}`))
      }
      conn.execute({
        sqlText: query,
        ...warehouseParams(warehouse),
        ...bindParams(binds),
        complete: (err, stmt, rows) => {
          conn.destroy(() => {})
          const ms = Date.now() - t0
          const qid =
            stmt && typeof stmt.getQueryId === "function" ? ` queryId=${stmt.getQueryId()}` : ""
          if (err) {
            sfLog(`query error mode=${authTag} afterMs=${ms}${qid}: ${err.message}`)
            reject(new Error(`Query failed: ${err.message}`))
          } else {
            const out = (rows ?? []) as Record<string, any>[]
            sfLog(`query ok mode=${authTag} rows=${out.length} afterMs=${ms}${qid}`)
            resolve(out)
          }
        },
      })
    })
  })
}

function connectAndQueryLongRunning(
  config: snowflake.ConnectionOptions,
  query: string,
  authTag: string,
  longOpts: { pollIntervalMs: number; statusLogIntervalMs: number; maxWaitMs?: number },
  warehouse?: string,
  binds?: Binds,
): Promise<Record<string, any>[]> {
  const conn = snowflake.createConnection(config)
  const t0 = Date.now()
  sfLog(`long-running start mode=${authTag} (one-shot) sql=${JSON.stringify(previewSql(query))}`)
  return new Promise((resolve, reject) => {
    conn.connect((err) => {
      if (err) {
        sfLog(`connect failed mode=${authTag}: ${err.message}`)
        return reject(new Error(`Snowflake connection failed: ${err.message}`))
      }
      runLongRunningOnConnection(conn as unknown as PollingConnection, query, longOpts, warehouse, binds)
        .then((rows) => {
          conn.destroy(() => {})
          sfLog(`long-running one-shot done mode=${authTag} totalMs=${Date.now() - t0}`)
          resolve(rows)
        })
        .catch((e) => {
          conn.destroy(() => {})
          reject(e)
        })
    })
  })
}

interface QueryOptions {
  callersRights?: boolean
  /**
   * Run this query on a specific warehouse. Sets the QUERY_WAREHOUSE_NAME
   * statement parameter for the execution. When omitted, the connection's
   * default warehouse is used.
   */
  warehouse?: string
  /**
   * Bind values for `?` placeholders in the SQL. Use this for any user-supplied
   * values to avoid SQL injection, e.g.
   *   querySnowflake("SELECT * FROM t WHERE id = ?", { binds: [id] })
   */
  binds?: Binds
}

/** Extra options for `querySnowflakeLongRunning` / `queryWithTokenLongRunning`. */
export interface LongRunningQueryOptions extends QueryOptions {
  /**
   * How often to call GS while the query is running (default 5000).
   * Kept conservative to limit log volume and API chatter.
   */
  pollIntervalMs?: number
  /**
   * While running, emit at most one `[snowflake] long-running poll …` line per this many ms (default 60000).
   */
  statusLogIntervalMs?: number
  /** Fail if the query is still not finished after this many ms (optional). */
  maxWaitMs?: number
}

function resolveLongRunningOpts(
  o: LongRunningQueryOptions,
): { pollIntervalMs: number; statusLogIntervalMs: number; maxWaitMs?: number } {
  return {
    pollIntervalMs: o.pollIntervalMs ?? 5000,
    statusLogIntervalMs: o.statusLogIntervalMs ?? 60_000,
    maxWaitMs: o.maxWaitMs,
  }
}

export async function querySnowflake(query: string, options: QueryOptions = {}): Promise<Record<string, any>[]> {
  const { callersRights = false, warehouse, binds } = options
  const serviceToken = getServiceToken()

  const useCallersRights = shouldUseCallersRights(callersRights)

  if (serviceToken) {
    // Case 1 — real deployment with caller's rights: run the query as the calling user.
    if (useCallersRights) {
      const callerToken = (await headers()).get("sf-context-current-user-token") ?? ""
      if (!callerToken) {
        throw new Error(
          "No sf-context-current-user-token header. Ensure the app is running in SPCS with caller's rights enabled.",
        )
      }
      const combinedToken = serviceToken + "." + callerToken
      return queryWithPool(getCallersPool(combinedToken, serviceToken), query, "spcs-caller", warehouse, binds)
    }
    // Case 2 — preview (or owner's rights): run with the owner's-rights service token.
    noteCallersRightsIgnoredInPreview(callersRights)
    // Retry once on terminated connection (service token rotated mid-flight).
    try {
      return await queryWithPool(getOwnersPool(serviceToken), query, "spcs-owner", warehouse, binds)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes("terminated connection")) {
        sfLog("query retry: terminated connection — clearing owner pool and retrying once")
        ownersPool?.drain()
        ownersPool = null
        return queryWithPool(getOwnersPool(serviceToken), query, "spcs-owner", warehouse, binds)
      }
      throw err
    }
  }

  // Case 3 — local dev: no SPCS token, so caller's rights is not possible; use local credentials.
  if (callersRights) {
    console.warn("[snowflake] useCallersRights=true has no effect outside SPCS — using local dev credentials")
  }

  // Explicit env vars: password auth via pooled connections
  if (process.env.SNOWFLAKE_USER && process.env.SNOWFLAKE_PASSWORD) {
    return queryWithPool(getPasswordPool(), query, "password", warehouse, binds)
  }

  // ~/.snowflake/connections.toml or config.toml: use the default connection (local dev)
  const tomlConn = readTomlDefaultConnection()
  if (tomlConn) {
    return queryWithPool(getTomlPool(tomlConn), query, "toml", warehouse, binds)
  }

  throw new Error(
    "No Snowflake credentials found. Provide one of:\n" +
    "  1. SPCS token file at /snowflake/session/token\n" +
    "  2. SNOWFLAKE_USER + SNOWFLAKE_PASSWORD env vars\n" +
      "  3. ~/.snowflake/config.toml with a default connection"
  )
}

/**
 * Same auth and pooling as {@link querySnowflake}, but submits with `asyncExec`, then polls
 * by `queryId` until the statement finishes (intended for queries that often exceed ~1 minute).
 */
export async function querySnowflakeLongRunning(
  query: string,
  options: LongRunningQueryOptions = {},
): Promise<Record<string, any>[]> {
  const { callersRights = false, warehouse, binds, ...longRest } = options
  const longOpts = resolveLongRunningOpts({ callersRights, ...longRest })
  const serviceToken = getServiceToken()

  const useCallersRights = shouldUseCallersRights(callersRights)

  if (serviceToken) {
    if (useCallersRights) {
      const callerToken = (await headers()).get("sf-context-current-user-token") ?? ""
      if (!callerToken) {
        throw new Error(
          "No sf-context-current-user-token header. Ensure the app is running in SPCS with caller's rights enabled.",
        )
      }
      const combinedToken = serviceToken + "." + callerToken
      return queryWithPoolLongRunning(
        getCallersPool(combinedToken, serviceToken),
        query,
        "spcs-caller",
        longOpts,
        warehouse,
        binds,
      )
    }
    noteCallersRightsIgnoredInPreview(callersRights)
    return queryWithPoolLongRunning(getOwnersPool(serviceToken), query, "spcs-owner", longOpts, warehouse, binds)
  }

  if (callersRights) {
    console.warn("[snowflake] useCallersRights=true has no effect outside SPCS — using local dev credentials")
  }

  if (process.env.SNOWFLAKE_USER && process.env.SNOWFLAKE_PASSWORD) {
    return queryWithPoolLongRunning(getPasswordPool(), query, "password", longOpts, warehouse, binds)
  }

  const tomlConn = readTomlDefaultConnection()
  if (tomlConn) {
    return queryWithPoolLongRunning(getTomlPool(tomlConn), query, "toml", longOpts, warehouse, binds)
  }

  throw new Error(
    "No Snowflake credentials found. Provide one of:\n" +
    "  1. SPCS token file at /snowflake/session/token\n" +
    "  2. SNOWFLAKE_USER + SNOWFLAKE_PASSWORD env vars\n" +
    "  3. ~/.snowflake/config.toml with a default connection"
  )
}

// --- SPCS caller's rights helpers ---

export function getServiceToken(): string {
  try {
    return fs.readFileSync(SPCS_TOKEN_PATH, "utf8").trim()
  } catch {
    return ""
  }
}

export function buildCallerRightsToken(callerUserToken: string): string {
  const serviceToken = getServiceToken()
  if (!serviceToken) {
    throw new Error("No SPCS service token available at " + SPCS_TOKEN_PATH)
  }
  return serviceToken + "." + callerUserToken
}

/**
 * Run a query using an explicit OAuth token (for service-rights or caller's-rights).
 * Creates a fresh connection each time since the token may differ per request.
 * Pass `warehouse` to run the query on a specific warehouse (QUERY_WAREHOUSE_NAME).
 * Pass `binds` for `?` placeholder values (recommended for user-supplied input).
 */
export async function queryWithToken(
  query: string,
  token: string,
  warehouse?: string,
  binds?: Binds,
): Promise<Record<string, any>[]> {
  return connectAndQuery({ ...baseConfig(), authenticator: "OAUTH", token }, query, "oauth-token", warehouse, binds)
}

/**
 * One-shot OAuth connection: async submit + poll + fetch (see {@link querySnowflakeLongRunning}).
 */
export async function queryWithTokenLongRunning(
  query: string,
  token: string,
  options: Omit<LongRunningQueryOptions, "callersRights"> = {},
): Promise<Record<string, any>[]> {
  const { warehouse, binds, ...longRest } = options
  const longOpts = resolveLongRunningOpts({ callersRights: false, ...longRest })
  return connectAndQueryLongRunning(
    { ...baseConfig(), authenticator: "OAUTH", token },
    query,
    "oauth-token",
    longOpts,
    warehouse,
    binds,
  )
}

// --- Secrets ---

/**
 * Snowflake secret types supported by {@link getSecret}. Mirrors the `TYPE` of a
 * Snowflake `SECRET` object. (`GENERIC_STRING`, `PASSWORD`, and `OAUTH2` are supported.)
 */
export enum SecretType {
  /** Single opaque string (e.g. an API key). `getSecret` returns the string. */
  GENERIC_STRING = "GENERIC_STRING",
  /** Username + password pair. `getSecret` returns `{ username, password }`. */
  PASSWORD = "PASSWORD",
  /** OAuth2 access token. `getSecret` returns a `Promise<string>` — see the docstring. */
  OAUTH2 = "OAUTH2",
}

/** Value returned for a {@link SecretType.PASSWORD} secret. */
export interface PasswordSecret {
  username: string
  password: string
}

/** Directory where SPCS mounts declared secrets (one subdirectory per secret). */
const SPCS_SECRETS_DIR = "/secrets"

/** `SNOWFLAKE_SECRET_<NAME>_<FIELD>` — the env var the runtime injects (name upper-cased). */
function secretEnvVarName(name: string, field: string): string {
  return `SNOWFLAKE_SECRET_${name.toUpperCase()}_${field}`
}

/** Read a mounted secret file (SPCS) if present and non-empty; otherwise null. */
function readMountedSecretFile(name: string, file: string): string | null {
  const filePath = path.join(SPCS_SECRETS_DIR, name, file)
  try {
    const contents = fs.readFileSync(filePath, "utf8")
    if (typeof contents === "string" && contents.trim() !== "") {
      return contents.trim()
    }
  } catch {
    // File not mounted (e.g. local dev).
  }
  return null
}

/**
 * Read one field of a secret.
 *
 * In SPCS the runtime mounts each declared secret as files under
 * `/secrets/<name>/<field>`. We read that file first, and fall back to the
 * `SNOWFLAKE_SECRET_<NAME>_<FIELD>` env var (upper-case) for local development
 * where no files are mounted.
 *
 * @param name  Logical secret name (matches app.yml `secrets[].name`).
 * @param file  Mounted file name (lower-case), e.g. `secret_string`, `username`, `password`.
 * @param env   Env var field suffix (upper-case), e.g. `SECRET_STRING`, `USERNAME`, `PASSWORD`.
 */
function readSecretField(name: string, file: string, env: string): string {
  // 1. Mounted secret file (SPCS): /secrets/<name>/<file>
  const mounted = readMountedSecretFile(name, file)
  if (mounted !== null) return mounted

  // 2. Env var fallback (local dev): SNOWFLAKE_SECRET_<NAME>_<FIELD>
  const envVar = secretEnvVarName(name, env)
  const value = process.env[envVar]
  if (value) return value

  throw new Error(
    `Secret "${name}" field "${file}" is not available. Expected the mounted file ` +
      `${path.join(SPCS_SECRETS_DIR, name, file)} (SPCS) or the env var ${envVar} (local dev). ` +
      `Declare the secret under the top-level "secrets:" block in app.yml (see README → Secrets).`,
  )
}

// --- OAUTH2 tokens ---
//
// In SPCS the runtime mounts an OAUTH2 secret's (auto-rotated) access token at
// /secrets/<name>/access_token, so we read that file fresh on every call. Locally
// there is no mount and the token expires after a few minutes, so the app mints and
// refreshes tokens itself via the OAuth2 client-credentials grant, caching them in
// memory until shortly before they expire.

interface CachedOAuthToken {
  token: string
  /** Epoch ms after which the cached token must be refreshed. */
  expiresAtMs: number
}

/** Refresh a cached token this many ms before it actually expires. */
const OAUTH_REFRESH_MARGIN_MS = 60_000
/** Fallback lifetime (ms) when the token endpoint omits `expires_in`. */
const OAUTH_DEFAULT_TTL_MS = 300_000

const oauthTokenCache = new Map<string, CachedOAuthToken>()
// De-dupe concurrent refreshes for the same secret so we mint one token, not N.
const oauthInflight = new Map<string, Promise<string>>()

/** Mint a fresh access token via the OAuth2 client-credentials grant and cache it. */
async function fetchClientCredentialsToken(name: string, tokenUrl: string): Promise<string> {
  const clientId = process.env[secretEnvVarName(name, "OAUTH_CLIENT_ID")]
  const clientSecret = process.env[secretEnvVarName(name, "OAUTH_CLIENT_SECRET")]
  const scope = process.env[secretEnvVarName(name, "OAUTH_SCOPE")]

  const body = new URLSearchParams({ grant_type: "client_credentials" })
  if (clientId) body.set("client_id", clientId)
  if (clientSecret) body.set("client_secret", clientSecret)
  if (scope) body.set("scope", scope)

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    throw new Error(
      `OAuth2 secret "${name}": token endpoint ${tokenUrl} returned ${res.status} ${res.statusText}. ${detail.slice(0, 300)}`,
    )
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number }
  if (!json.access_token) {
    throw new Error(`OAuth2 secret "${name}": token endpoint response contained no access_token.`)
  }
  const ttlMs = typeof json.expires_in === "number" ? json.expires_in * 1000 : OAUTH_DEFAULT_TTL_MS
  oauthTokenCache.set(name, { token: json.access_token, expiresAtMs: Date.now() + ttlMs })
  return json.access_token
}

/** Local-dev OAuth token: cached client-credentials token (auto-refreshed) or a static env token. */
async function getLocalOAuthToken(name: string): Promise<string> {
  const cached = oauthTokenCache.get(name)
  if (cached && Date.now() < cached.expiresAtMs - OAUTH_REFRESH_MARGIN_MS) {
    return cached.token
  }

  const tokenUrl = process.env[secretEnvVarName(name, "OAUTH_TOKEN_URL")]
  if (tokenUrl) {
    // De-dupe concurrent refreshes so a burst of requests mints a single token.
    let inflight = oauthInflight.get(name)
    if (!inflight) {
      inflight = fetchClientCredentialsToken(name, tokenUrl).finally(() => oauthInflight.delete(name))
      oauthInflight.set(name, inflight)
    }
    return inflight
  }

  // Escape hatch for quick local testing: a static token (NOT auto-refreshed — it will expire).
  const staticToken = process.env[secretEnvVarName(name, "ACCESS_TOKEN")]
  if (staticToken) return staticToken

  throw new Error(
    `OAuth2 secret "${name}" is not available locally. Set ` +
      `${secretEnvVarName(name, "OAUTH_TOKEN_URL")} + ${secretEnvVarName(name, "OAUTH_CLIENT_ID")} + ` +
      `${secretEnvVarName(name, "OAUTH_CLIENT_SECRET")} for the client-credentials refresh flow ` +
      `(recommended — auto-refreshes), or ${secretEnvVarName(name, "ACCESS_TOKEN")} for a short-lived ` +
      `static token (see README → Secrets).`,
  )
}

/** Resolve an OAuth2 access token: SPCS mounted file (auto-rotated) first, else app-level flow. */
async function readOAuth2Token(name: string): Promise<string> {
  const mounted = readMountedSecretFile(name, "access_token")
  if (mounted !== null) return mounted
  return getLocalOAuthToken(name)
}

/**
 * Read a Snowflake SECRET value at runtime.
 *
 * Use this helper rather than reading `SNOWFLAKE_SECRET_*` env vars yourself or
 * querying the SECRET object directly (e.g. `SYSTEM$GET_SECRET`) — a direct
 * runtime query is insecure and is not supported.
 *
 * The secret must be declared under a `secrets:` block in `app.yml` so the runtime
 * mounts it. `secrets:` is a TOP-LEVEL key (a sibling of `install:`/`run:`/
 * `profile:`) — do NOT nest it under `run:`, or it is ignored:
 *
 *   secrets:                  # top-level, NOT under run:
 *     - name: API_KEY
 *       secret: db.schema.api_key_secret
 *
 * Resolution (mounted file first, then local-dev fallback):
 *   - GENERIC_STRING → /secrets/<name>/secret_string   | SNOWFLAKE_SECRET_<NAME>_SECRET_STRING
 *   - PASSWORD       → /secrets/<name>/username         | SNOWFLAKE_SECRET_<NAME>_USERNAME
 *                      /secrets/<name>/password         | SNOWFLAKE_SECRET_<NAME>_PASSWORD
 *   - OAUTH2 (async) → /secrets/<name>/access_token in SPCS (mounted, auto-rotated). Locally the
 *                      app mints + refreshes tokens via the OAuth2 client-credentials grant using
 *                      SNOWFLAKE_SECRET_<NAME>_OAUTH_TOKEN_URL / _OAUTH_CLIENT_ID / _OAUTH_CLIENT_SECRET
 *                      (+ optional _OAUTH_SCOPE), caching until just before expiry. `getSecret`
 *                      returns a `Promise<string>` for OAUTH2 — `await` it.
 *
 * @example
 *   const apiKey = getSecret("API_KEY", SecretType.GENERIC_STRING)
 *   const { username, password } = getSecret("DB_CREDS", SecretType.PASSWORD)
 *   const token = await getSecret("MY_OAUTH", SecretType.OAUTH2)
 */
export function getSecret(name: string, type: SecretType.GENERIC_STRING): string
export function getSecret(name: string, type: SecretType.PASSWORD): PasswordSecret
export function getSecret(name: string, type: SecretType.OAUTH2): Promise<string>
export function getSecret(name: string, type: SecretType): string | PasswordSecret | Promise<string>
export function getSecret(
  name: string,
  type: SecretType,
): string | PasswordSecret | Promise<string> {
  switch (type) {
    case SecretType.GENERIC_STRING:
      return readSecretField(name, "secret_string", "SECRET_STRING")
    case SecretType.PASSWORD:
      return {
        username: readSecretField(name, "username", "USERNAME"),
        password: readSecretField(name, "password", "PASSWORD"),
      }
    case SecretType.OAUTH2:
      return readOAuth2Token(name)
    default:
      throw new Error(`Unsupported secret type: ${String(type)}`)
  }
}

// --- Pool lifecycle ---

/**
 * Gracefully drain and destroy all active connection pools.
 * Call during server shutdown for clean resource cleanup.
 */
export async function closePool(): Promise<void> {
  const drainPromises: Promise<void>[] = []

  if (ownersPool) {
    const p = ownersPool
    ownersPool = null
    ownersPoolToken = ""
    drainPromises.push(p.drain())
  }

  for (const pool of callersPool.values()) {
    drainPromises.push(pool.drain())
  }
  callersPool.clear()

  if (passwordPool) {
    const p = passwordPool
    passwordPool = null
    drainPromises.push(p.drain())
  }

  if (tomlPool) {
    const p = tomlPool
    tomlPool = null
    drainPromises.push(p.drain())
  }

  await Promise.all(drainPromises)
}

/** Returns the Snowflake account base URL for REST API calls (Cortex Analyst, etc.). */
export function getSnowflakeBaseUrl(): string | null {
  if (process.env.SNOWFLAKE_ACCOUNT_URL) return process.env.SNOWFLAKE_ACCOUNT_URL
  if (process.env.SNOWFLAKE_HOST) return `https://${process.env.SNOWFLAKE_HOST}`
  const conn = readTomlDefaultConnection()
  if (!conn) return null
  if (conn.host) {
    const protocol = (conn.protocol as string | undefined) ?? "https"
    const port = conn.port ? `:${conn.port}` : ""
    return `${protocol}://${conn.host}${port}`
  }
  if (conn.account) {
    // "SFCOGSOPS-SNOWHOUSE_AWS_US_WEST_2" → "sfcogsops-snowhouse-aws-us-west-2.snowflakecomputing.com"
    return `https://${(conn.account as string).toLowerCase().replace(/_/g, "-")}.snowflakecomputing.com`
  }
  return null
}

/**
 * Returns the Authorization header value for Snowflake REST API calls.
 * Both SPCS service tokens and external OAuth tokens use "Bearer ..." format.
 * Callers must also send `X-Snowflake-Authorization-Token-Type: OAUTH`.
 * (The "Snowflake Token=..." form is rejected with 401/390104 by the Cortex
 * inference endpoint when using an SPCS service token.)
 */
export function getRestApiAuthHeader(): string {
  const spcsToken = getServiceToken()
  if (spcsToken) return `Bearer ${spcsToken}`
  const conn = readTomlDefaultConnection()
  if (conn) {
    const auth = (typeof conn.authenticator === "string" ? conn.authenticator : "").toUpperCase()
    if (auth === "OAUTH" && conn.token_file_path) {
      try {
        return `Bearer ${fs.readFileSync(conn.token_file_path as string, "utf8").trim()}`
      } catch { /* token file missing or unreadable */ }
    }
  }
  return `Bearer ` // will 401 — no valid local auth available
}
````

### FILE: lib/utils.ts

````ts
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
````

### FILE: next-env.d.ts

````ts
/// <reference types="next" />
/// <reference types="next/image-types/global" />
````

### FILE: next.config.mjs

````js
// `output: "standalone"` is required for Docker/SPCS deployment.
// `images.unoptimized` avoids needing the sharp package.
//
// `turbopack.root` and `outputFileTracingRoot` are pinned to this app's
// own directory because Next.js 16 + Turbopack walks upward looking for
// a lockfile and silently re-roots the project if it finds one in a
// parent directory. Symptoms when this re-roots are nasty: `/` returns
// 404, chunk URLs contain the wrong path prefix, and
// `outputFileTracingRoot` is wrong at deploy time. Keeping these
// pinned to `__dirname` is the only reliable fix; do NOT remove them
// when adding new config.

import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
````

### FILE: package.json

````json
{
  "name": "snowflake-nextjs-app",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "@radix-ui/react-separator": "^1.1.15",
    "@radix-ui/react-slot": "^1.2.4",
    "@tailwindcss/postcss": "^4.3.3",
    "@tanstack/react-query": "^5.101.4",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "date-fns": "^4.4.0",
    "lucide-react": "^1.31.0",
    "next": "^16.3.0",
    "postcss": "^8.5.15",
    "react": "^19.2.8",
    "react-dom": "^19.2.8",
    "react-markdown": "^10.1.0",
    "recharts": "^3.10.1",
    "remark-gfm": "^4.0.1",
    "snowflake-sdk": "^3.1.0",
    "tailwind-merge": "^3.6.0",
    "tailwindcss": "^4.3.3",
    "vega": "^6.4.0",
    "vega-embed": "^7.2.0",
    "vega-lite": "^6.4.3"
  },
  "devDependencies": {
    "@types/node": "^26.2.0",
    "@types/react": "^19.2.18",
    "@types/react-dom": "^19.2.4",
    "@types/snowflake-sdk": "^1.6.24",
    "smol-toml": "^1.7.1",
    "typescript": "^7.0.2"
  },
  "overrides": {
    "axios": "^1.16.1",
    "postcss": "^8.5.15"
  }
}
````

### FILE: postcss.config.mjs

````js
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
}
````

### FILE: public/.gitkeep

````
````

### FILE: tsconfig.json

````json
{
  "compilerOptions": {
    "lib": [
      "dom",
      "dom.iterable",
      "esnext"
    ],
    "allowJs": true,
    "target": "ES6",
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [
      {
        "name": "next"
      }
    ],
    "types": [
      "node"
    ],
    "paths": {
      "@/*": [
        "./*"
      ]
    }
  },
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts"
  ],
  "exclude": [
    "node_modules"
  ]
}
````
