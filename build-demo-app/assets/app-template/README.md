# App Template (placeholder)

This directory holds the customer-neutral Next.js starter that `build-demo-app` copies for each new demo.

**Status: not yet populated.** The original template came from a prior customer demo app and has not been sanitized and committed here yet.

## Required contents

Populate with a sanitized copy of a working demo app. Strip all customer names, logos, data, and table references.

| Path | Purpose |
|---|---|
| `components/chat-sidebar.tsx` | SSE chatbot (streaming, thought process, Vega-Lite charts, tables, chat history). Must be copied, never rewritten. |
| `app/api/agent/route.ts` | SSE proxy to the Cortex Agent REST API |
| `app/api/dashboard/route.ts` | Example data route using `lib/snowflake.ts` |
| `app/layout.tsx`, `app/page.tsx`, `app/globals.css` | Shell, tab container, brand CSS variables |
| `components/app-header.tsx` | Logo, subtitle, theme toggle |
| `lib/constants.ts`, `lib/snowflake.ts`, `lib/utils.ts` | App title, logo path, chart colors, DB helper |
| `postcss.config.mjs` | Required for Tailwind v4 |
| `app.yml`, `package.json` | App Runtime manifest and dependencies |

Replace customer-specific values with `<CUSTOMER>`, `<DB>`, `<AGENT_NAME>` placeholders.

## Until populated

`build-demo-app` falls back to scaffolding from `build-demo-app/references/react-app-patterns.md`. The chatbot SSE parser is the highest-risk piece to recreate, so populate this directory before relying on that fallback.
