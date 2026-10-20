# Architecture HTML Diagram Patterns

## Overview

Create two self-contained HTML files per demo:
1. `current-state-architecture.html` — Customer's fragmented current landscape
2. `future-state-architecture.html` — Snowflake-powered future state

Both are standalone HTML files (no external resources) with inline CSS and customer branding.

## Template Reference

Build from the layouts below. If the user has prior demo diagrams in their project folder, read them first to match the established visual style.

## Design Structure

### Current State Layout
```
┌─────────────────────────────────────┐
│  Header: Current State Architecture │
│  Subtitle: <Customer Name>          │
├─────────────────────────────────────┤
│  Source Systems → Integration →     │
│  Fragmented Data Platform →         │
│  Consumption                        │
├─────────────────────────────────────┤
│  Pain Points (numbered list)        │
├─────────────────────────────────────┤
│  Stats Bar (key metrics)            │
└─────────────────────────────────────┘
```

### Future State Layout
```
┌─────────────────────────────────────┐
│  Header: Future State Architecture  │
│  Subtitle: Powered by Snowflake     │
├─────────────────────────────────────┤
│  Source Systems (with "Stays" badges)│
│  → Integration (Boomi stays +       │
│    Snowflake connectors) →          │
│  Snowflake Platform (unified) →     │
│  Consumption                        │
├─────────────────────────────────────┤
│  "What Changes" summary             │
├─────────────────────────────────────┤
│  AI Use Cases (cards, all "Built")  │
├─────────────────────────────────────┤
│  Stats Bar                          │
└─────────────────────────────────────┘
```

Data layers inside the Snowflake Platform box must match what was built:
- Default path: GOLD (+ ANALYTICS for the semantic view, search docs and agents). Do not draw RAW, SILVER or Dynamic Tables.
- RAW→GOLD transforms ticked: RAW → (SILVER, if ticked) → GOLD via Dynamic Tables, then ANALYTICS.
- Add ML only if the ML pipeline was built.

## Branding

Use customer's brand colors:
```css
:root {
  --brand-primary: #<PRIMARY>;    /* e.g., brand red #C8102E */
  --brand-dark: #<DARK>;          /* e.g., brand navy #1B365D */
  --brand-accent: #<ACCENT>;      /* e.g., brand gold #B5985A */
}
```

Font: Lato (import from Google Fonts is OK for local HTML files, or use system fonts).

## Content Guidelines

### Source Systems
- List EVERY source system in the demo spec (`## Architecture`, or the Phase 1 research brief)
- Use correct system names and descriptions
- For EDI: Use document type codes (850, 855, 870, 876), NOT "EDI Partners"
- Include logos/icons where possible

### Pain Points (Current State)
- 5-7 specific, quantifiable pain points
- Reference actual customer challenges from discovery docs
- Example: "4 fragmented data stores with no single source of truth"
- Example: "Manual demand planning with spreadsheet-based overrides"

### What Changes (Future State)
- Clearly state what Snowflake replaces vs. what stays
- Use "Stays" badges on source systems that don't change
- Highlight what was actually built in the demo

### AI Use Cases (Future State)
- 4-6 cards showing AI capabilities
- Mark all as "Built" if they're in the demo
- Examples: ML Demand Forecasting, NL Analytics, Governed Data Access, Market Intelligence Search

### Stats Bar
Current state: Focus on fragmentation and manual processes
Future state: Focus on unification and AI capabilities

## HTML Rules
- Self-contained: All CSS inline, no external stylesheets (except Google Fonts)
- No JavaScript required (pure CSS layout)
- Use CSS Grid for the main layout
- Responsive: Should look good at 1200px+ width
- Pain point badges with hover tooltips
- Node cards with icons, names, and detail text

## Important: Only Include What You Know
Do NOT fabricate internal data flows or processing steps you haven't confirmed from customer documents. If you only know the 4 source systems, show 4 source system boxes — don't invent a RAW→Processing→Analytics internal grid. Keep it honest. Simple and accurate beats detailed and wrong.

## Product Naming
- "Snowflake CoWork" (NOT "Snowflake Intelligence") for natural language analytics
- "CoCo (Cortex Code)" for AI-powered development IDE — include in both AI/ML platform section and consumption layer
- Cortex Agent, Cortex Search, Cortex Analyst — use full product names
