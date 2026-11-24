# Architecture Diagram — Flow Layout (Sources → Snowflake → Consume)

## Purpose

Produce one self-contained HTML file (`demo-architecture.html`) that explains the demo the way an SE would draw it on a whiteboard: where the data comes from, how it lands and is refined in Snowflake, how it is governed, and who consumes it. Every object shown inside the Snowflake column is discovered by introspection (SHOW commands), not taken from the plan, so the diagram cannot drift from what was built. The Sources column is the only part taken from the spec, and it is labelled as simulated when the data is synthetic.

## Layout

Four columns, left to right, plus a top build bar and a footer strap. Readable at 1200px and up; at the 1600px design width the columns are roughly 18% | 12% | 52% | 18%.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [</>] Cortex Code — Built every layer, end to end                            │
│        • DDL • Synthetic data • DQ rules • Dynamic tables • Policies         │
│        • Semantic view • Cortex Agent • App            (chips = phases run)  │
└──────────────────────────────────────────────────────────────────────────────┘
 SOURCES        INGEST         ┌──────────── ❄ SNOWFLAKE ─────────────┐  CONSUME, GOVERNED
┌──────────┐   ┌──────────┐    │ ┌────────┐ Dynamic ┌────────┐ Modeled ┌───────┐ │ ┌──────────────┐
│ System A │──►│ method 1 │──► │ │ BRONZE │──────►  │ SILVER │──────►  │ GOLD  │ │►│ Cortex Agent │
│ System B │   │ method 2 │    │ │ n tbls │         │ DTs    │         │ tbls  │ │ │ CoWork       │
│ System C │   └──────────┘    │ └────────┘         └────────┘         │ ●SV   │ │ │ React app    │
│ …        │                   │      ┊                  ┊              └───────┘ │ │ Roles        │
└──────────┘                   │ ┌ Data quality ┐ ┌ Governance, Horizon ───────┐│ └──────────────┘
                               │ │ DQ gates on  │ │ ● Row access ● Masking     ││
                               │ │ Bronze/Silver│ │ ● Tags ● Access roles      ││
                               │ └──────────────┘ └────────────────────────────┘│
                               │ ── tooling row: Dynamic Tables · Cortex Search · Snowpark … ──│
                               └────────────────────────────────────────────────┘
        Fully managed | Cross-cloud | Interoperable | Secure | Governed
```

### 1. Cortex Code build bar (top, full width)

- White rounded card, thin `--sf-blue` border, icon tile on the left (a `</>` glyph in white on `--sf-purple`).
- Title **Cortex Code**, subtitle **Built every layer, end to end**.
- Chips to the right, one per phase that actually ran (read the spec's `### Phase N` statuses; omit skipped phases): `DDL`, `Synthetic data` (or `BYO data` in BYO mode), `Data tests`, `DQ rules` (only if DMFs are attached), `Dynamic tables`, `Policies`, `Semantic view`, `Cortex Search`, `Cortex Agent`, `App`. Chip = pill, `--sf-panel` fill, small `--sf-mid-blue` dot, bold 11px text.

### 2. SOURCES column

- Column header `SOURCES`, letter-spaced ALL CAPS, `--sf-mid-blue`.
- One card per source system, 4–7 cards. Each card: small icon tile (inline SVG or a Unicode glyph in a `--sf-panel` square), bold system name, one-line gray description of what it feeds (e.g. "Vehicle passages", "Accounts, CDC").
- Source of truth:
  - **From scratch:** spec `Key source systems` from research. Add a muted caption under the column: `Simulated — synthetic data shaped to these systems`.
  - **BYO:** spec `Source databases`, one card per database, description = schema count or main schemas. No "simulated" caption.
- Merge extra systems into a final `+ N more` card instead of exceeding 7.

### 3. INGEST column

Shows how data actually got into Snowflake, from introspection, not aspiration:

| Condition | Card |
|---|---|
| Synthetic build (no pipes, no streaming) | `Synthetic generator` — "SQL GENERATOR / INSERT … SELECT" |
| `SHOW PIPES` returns rows | `Snowpipe` with pipe names |
| Stages with files + COPY history | `COPY INTO` |
| Streaming/Kafka objects found | `Snowpipe Streaming` |
| BYO mode | `Existing databases` — "read in place, zero copy" |

If only one method applies, the column holds one card centred vertically. Skip the column entirely only in BYO mode when it would duplicate the Sources cards; then draw Sources straight into Bronze/Gold.

### 4. SNOWFLAKE PLATFORM column (the big panel)

Rounded container, `--sf-panel` fill, thin `--sf-blue` border, a snowflake glyph `❄` plus the word `snowflake` in `--sf-blue` centred at the top.

**Medallion row.** Up to three cards in a row, mapping schemas to layers:

| Layer card | Schema | Subtitle | Body |
|---|---|---|---|
| **Bronze** | RAW | Raw, source-aligned | `n raw tables` + ingest note (e.g. "Synthetic, CDC-shaped") |
| **Silver** | SILVER | Entities, cleansed | `n dynamic tables`, chip `Dynamic tables` |
| **Gold** | GOLD | Business metrics | `n tables / DTs`, chip `Semantic view` (name) when one exists |

- Bronze and Gold cards: white, 2px `--sf-orange` border, orange icon tile (database glyph for Bronze, a 4-square grid glyph for Gold). Silver: white, 2px `--sf-mid-blue` border, layered glyph.
- Card title bold ~26px `--sf-midnight`; subtitle ~13px `--sf-gray`.
- Under each card, a 3-bullet gray list (image 2 style), filled from real facts: e.g. Bronze "Immutable · Full history · Source-aligned"; Silver "Deduped · Conformed · Validated"; Gold "Aggregated · Business-ready · `TARGET_LAG` = …" (use the real target lag from `SHOW DYNAMIC TABLES`).
- Arrows between cards: straight `--sf-blue` line with arrowhead, labelled `Dynamic` (RAW→SILVER, when SILVER objects are DTs) and `Modeled` (SILVER→GOLD). If GOLD is plain tables loaded by the generator, label the arrow `Loaded`.
- **No pipeline** (synthetic data straight into GOLD): draw only the Gold card, wider, with the ingest arrow going straight into it. Do not draw empty Bronze/Silver placeholders.

**Panels row** (below the medallion row, dashed `--sf-blue` connectors from the layer cards they apply to):

- **Data quality** — check-circle icon. Body: "DQ gates on <layers>" plus the DMF / data-test names found (`SHOW DATA METRIC FUNCTIONS`, `INFORMATION_SCHEMA.DATA_METRIC_FUNCTION_REFERENCES`, and the Phase 2 test report). Omit the panel if no DMFs and no tests ran.
- **Governance, Horizon** — shield icon, subtitle "Enforced on every layer". Chips, one per real object type: `Row access by <filter key>` (row access policies), `PII masking` / `<tag> masking` (masking policies), `Aggregation policy`, `Projection policy`, `Tags: <names>`, `Access roles R → RW → DDL`, `Functional roles <DB>_ANALYST / <DB>_ENGINEER`. Only chips for objects that exist.

**Tooling row** (bottom of the panel, image 2 style): small icon tiles with captions for the Snowflake features used — `Dynamic Tables`, `Cortex Search`, `Cortex Analyst`, `Cortex Agents`, `Snowpark Container Services` (if app hosted), `Warehouse <WH> (<size>)`. Only features that were used.

### 5. CONSUME, GOVERNED column

Header `CONSUME, GOVERNED`. One card per consumer, curved `--sf-blue` arrows fanning out from the Gold card (or panel edge) to each:

| Card | When | Body |
|---|---|---|
| **Cortex Agent** (one card per agent, or one card listing ≤3) | agents exist | display name + "Investigations across sources" style one-liner from the agent's description |
| **CoWork** | agents published to CoWork | "Ask in plain English" |
| **<Customer> app** | app hosted | "React app on SPCS, serverless" (or "managed compute pool" on fallback), service name, "queries as `<DB>_ANALYST`" |
| **Local app** | local mode | "Local dev server — http://localhost:3000, not deployed" |
| **Role-scoped view** | row access policy exists | "Same agent, own <filter key> data" |
| **Semantic view / SQL** | always when an SV exists | "Cortex Analyst & BI tools" |

Links: put the app URL and each agent's CoWork URL (`https://ai.snowflake.com/<org>/<account>/#/ai/chat/new?db=<DB>&schema=<SCHEMA>&agent=<AGENT>`) as `<a>` links on the card titles. Links are plain HTML, not JS.

### 6. Footer strap

A centred pill, `--sf-panel` fill: `Fully managed | Cross-cloud | Interoperable | Secure | Governed`. Below it, `© 2026 Snowflake Inc. All Rights Reserved` in 11px gray, and a muted line `Generated <date> from live objects in <DB>`.

## Connectors

Render the whole diagram as one `<svg viewBox="0 0 1600 H" width="100%">` built from `<rect>`, `<text>` and `<path>` (no `<foreignObject>`). Coordinates are then exact, arrows meet card edges, and the diagram scales to any width without JS.

- Curved fans (sources → ingest → Bronze, Gold → consumers): cubic Bézier `<path>`s.
- Medallion flow: straight lines with a `marker-end` arrowhead.
- Stroke `--sf-blue`, width 1.5–2, no fill; dashed (`stroke-dasharray="4 4"`) for layer → panel links.
- Wrap text yourself into `<tspan>` lines (max ~28 characters per line for card subtitles).

## Introspection queries

```sql
SHOW SCHEMAS IN DATABASE <DB>;
SHOW TABLES IN SCHEMA <DB>.<SCHEMA>;                  -- each schema
SHOW DYNAMIC TABLES IN DATABASE <DB>;                 -- target_lag, schema
SHOW VIEWS IN DATABASE <DB>;
SHOW SEMANTIC VIEWS IN DATABASE <DB>;
SHOW CORTEX SEARCH SERVICES IN DATABASE <DB>;
SHOW AGENTS IN DATABASE <DB>;                         -- name, profile display_name
SHOW PIPES IN DATABASE <DB>;                          -- ingest column
SHOW STAGES IN DATABASE <DB>;
SHOW TAGS IN DATABASE <DB>;
SHOW MASKING POLICIES IN DATABASE <DB>;
SHOW ROW ACCESS POLICIES IN DATABASE <DB>;
SHOW AGGREGATION POLICIES IN DATABASE <DB>;
SHOW PROJECTION POLICIES IN DATABASE <DB>;
SELECT * FROM TABLE(<DB>.INFORMATION_SCHEMA.DATA_METRIC_FUNCTION_REFERENCES(REF_ENTITY_NAME => '<DB>.<SCHEMA>.<TABLE>', REF_ENTITY_DOMAIN => 'TABLE'));  -- per Bronze/Silver table, DQ panel
SHOW DATABASE ROLES IN DATABASE <DB>;
SHOW ROLES LIKE '<DB>_%';
SHOW WAREHOUSES LIKE '<WH>';
SHOW APPLICATION SERVICES LIKE '<SERVICE>' IN SCHEMA <APP_DB>.<APP_SCHEMA>;  -- if hosted
SELECT CURRENT_ORGANIZATION_NAME(), CURRENT_ACCOUNT_NAME();                 -- CoWork links
```

Group long lists: a card shows the count and at most 4 names, then `+ N more`.

## HTML rules

- **Self-contained:** inline `<style>` and inline SVG only. No external CSS, fonts, images, CDNs, or JavaScript.
- **Must also render as a fragment.** Put all diagram markup inside one `<div class="sf-arch">` and scope every CSS rule under `.sf-arch`, so the same markup can be dropped into the demo app's Architecture page later without leaking styles.
- **Accessibility:** `<title>` and `aria-label` on the root SVG; real text, not text-as-path.

### Snowflake Corporate 2024 palette (mandatory)

Only these hex values may appear. **Never customer brand colors.**

```css
.sf-arch {
  --sf-blue: #29B5E8;      /* arrows, borders, snowflake mark, links */
  --sf-midnight: #000000;  /* card titles */
  --sf-mid-blue: #11567F;  /* column headers, Silver border, chip dots */
  --sf-gray: #5B5B5B;      /* body text */
  --sf-bg: #FFFFFF;        /* cards, page */
  --sf-panel: #F4F5F7;     /* platform panel, chips, icon tiles */
  --sf-star-blue: #75CDD7; /* Cortex Search / AI accents */
  --sf-orange: #FF9F36;    /* Bronze and Gold borders and icons */
  --sf-pink: #D45B90;      /* governance shield accent */
  --sf-purple: #7D44CF;    /* Cortex Code tile, app accent */
}
```

`rgba()` only for card shadows (`rgba(0,0,0,0.06)`). The verification gate greps for any other hex.

### Typography

`font-family: Arial, Helvetica, sans-serif;` only.

| Element | Style |
|---|---|
| Column headers | Bold 13px, ALL CAPS, `letter-spacing: .18em`, `--sf-mid-blue` |
| Layer card titles | Bold ~26px `--sf-midnight` |
| Source / consumer card titles | Bold 15px `--sf-midnight` |
| Card subtitles | 12–13px `--sf-gray` |
| Chips | Bold 11px `--sf-midnight` on `--sf-panel`, 999px radius |
| Arrow labels | Bold 13px `--sf-mid-blue` |
| Footer | 11px `--sf-gray` |

Cards: 10–12px radius, 1px `#F4F5F7`-ish border via `--sf-panel`, shadow `0 1px 3px rgba(0,0,0,0.06)`.
