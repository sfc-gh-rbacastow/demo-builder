# Architecture Diagram — Flow Layout (Sources → Snowflake → Consume)

## Purpose

Produce one self-contained HTML file (`demo-architecture.html`) that explains the demo the way an SE would draw it on a whiteboard: where the data comes from, how it lands and is refined in Snowflake, how it is governed, and who consumes it. Every object shown inside the Snowflake column is discovered by introspection (SHOW commands), not taken from the plan, so the diagram cannot drift from what was built. The Sources column is the only part taken from the spec, and it is labelled as simulated when the data is synthetic.

## Model

Start from `../assets/demo-architecture-model.html`. It is the approved design with every demo-specific value as a `{{TOKEN}}`; its header comment lists the layout rules. The sections below say what each part means and where its values come from. Where they disagree with the model on geometry, the model wins.

## Layout

Three columns plus an Ingest card, then a footer strap. No build bar. Canvas `viewBox="0 124 1800 876"`: Sources x 20-300, Ingest centred at x 415, Snowflake panel x 530-1300 (y 164-904), Consume x 1530-1780. The ~230px gaps on both sides of the panel are equal.

```
 SOURCES        INGEST         ┌──────────── [snowflake logo] ────────────┐        CONSUME, GOVERNED
┌──────────┐                  │ ┌────────┐      ┌────────┐      ┌───────┐ │      ┌──────────────┐
│ System A │──┐               │ │ BRONZE │────► │ SILVER │────► │ GOLD  │ │  ┌──►│ Cortex Agent │
│ System B │──┤  ┌──────────┐  │ └────────┘      └────────┘      └───────┘ │  ├──►│ CoWork       │
│ System C │──┼─►│ method   │─►│ ┌ Data quality ┐ ┌ Governance, Horizon ────┐│●─┼──►│ App          │
│ …        │──┘  └──────────┘  │ └──────────────┘ └───────────────────────┘│  └──►│ Roles / SV   │
└──────────┘                  │ ── tooling row: Dynamic Tables · Cortex Analyst … ──   │      └──────────────┘
                              └─────────────────────────────────────────────┘
                  Fully managed | Cross-cloud | Interoperable | Secure | Governed
```

**Spacing rules:**
- Sources and Consume cards are 100px tall and spread evenly over the panel height: first card top = 164, last card bottom = 904, equal gaps. `top[i] = 164 + i * (100 + (740 - n*100) / (n - 1))`.
- The Ingest card is centred horizontally in the Sources-to-panel gap and vertically on the panel's middle (y 534). Every source line ends at its left edge; one arrow runs from its right edge into Bronze.
- Every Consume arrow starts at one hub point, the panel's right-edge midpoint (1300, 534), and fans out to each card's vertical centre.
- Medallion cards are 190 wide with 70px gaps and plain arrows between them: no `Dynamic` / `Modeled` labels, no dashed connectors from the layers to the panels below.
- Long names (semantic view, agents) go on their own monospace line, never inside a chip.

**Icons:** use the Snowflake 2026 icon deck, unlabeled set (`~/Desktop/Resources/templates/icons/2026_icons_deck/all_unlabeled_icons/svg/`; the labeled set bakes in an unreadable caption). Inline each icon once as a `<symbol>` (map near-miss shades such as `#105780` / `#2AB5E8` to the palette) and place it with `<use>` on a light `--sf-panel` tile. The model already carries the common set: `data-applications`, `document`, `users-multiple`, `financial`, `user-2`, `sql`, `database`, `dynamic-tables`, `snowflake-tables`, `check`, `snowflake-horizon`, `snowflake-cortex`, `ai`, `snowpark-containers`, `gen2-warehouse`, `snowflake-cowork`, `web-app`, `role`, `view`. Swap a source icon for a closer match from the deck when one exists (e.g. `iot`, `spreadsheet-1`, `kafka-connectors`).

**Logo:** the panel header is the real Snowflake logo (`snowflake-logo-blue.png`, embedded as a `data:image/png;base64` URI, ~143×34), never the ❄ character.

### 2. SOURCES column

- Column header `SOURCES`, letter-spaced ALL CAPS, `--sf-mid-blue`.
- One card per source system, 4–7 cards. Each card: small icon tile (inline SVG or a Unicode glyph in a `--sf-panel` square), bold system name, one-line gray description of what it feeds (e.g. "Vehicle passages", "Accounts, CDC").
- Source of truth:
  - **From scratch:** spec `Key source systems` from research. Add a muted caption under the column: `Simulated — synthetic data shaped to these systems`.
  - **BYO:** spec `Source databases`, one card per database, description = schema count or main schemas. No "simulated" caption.
  - **Snowhouse:** one card per BI tool in `## Snowhouse context` (largest share first) plus one card for the main source schema(s) of the mirrored tables; description = what it feeds (e.g. "Workbooks, 61% of queries"). Caption: `Mirrored: your table names, synthetic rows`. Never show the deployment, account id or account locator.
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
- Arrows between cards: straight `--sf-blue` line with arrowhead, no text label.
- **No pipeline** (synthetic data straight into GOLD): draw only the Gold card, wider, with the ingest arrow going straight into it. Do not draw empty Bronze/Silver placeholders.

**Panels row** (below the medallion row, no connectors from the layer cards):

- **Data quality** — check-circle icon. Body: "DQ gates on <layers>" plus the DMF / data-test names found (`SHOW DATA METRIC FUNCTIONS`, `INFORMATION_SCHEMA.DATA_METRIC_FUNCTION_REFERENCES`, and the Phase 2 test report). Omit the panel if no DMFs and no tests ran.
- **Governance, Horizon** — shield icon, subtitle "Enforced on every layer". Chips, one per real object type: `Row access by <filter key>` (row access policies), `PII masking` / `<tag> masking` (masking policies), `Aggregation policy`, `Projection policy`, `Tags: <names>`, `Access roles R → RW → DDL`, `Functional roles <DB>_ANALYST / <DB>_ENGINEER`. Only chips for objects that exist.

**Tooling row** (bottom of the panel, image 2 style): small icon tiles with captions for the Snowflake features used — `Dynamic Tables`, `Cortex Search`, `Cortex Analyst`, `Cortex Agents`, `Snowpark Container Services` (if app hosted), `Warehouse <WH> (<size>)`. Only features that were used.

### 5. CONSUME, GOVERNED column

Header `CONSUME, GOVERNED`. One card per consumer, curved `--sf-blue` arrows fanning out from the panel's right-edge midpoint to each:

| Card | When | Body |
|---|---|---|
| **Cortex Agent** (one card per agent, or one card listing ≤3) | agents exist | display name + "Investigations across sources" style one-liner from the agent's description |
| **CoWork** | agents published to CoWork | "Ask in plain English" |
| **<Customer> app** | React app ON | Before deploy (normal build): "React app on SPCS", service name from `## App`, title links to `/`. After deploy (standalone copy): add "serverless" or "managed compute pool", title links to the app URL |
| **Local app** | local mode | "Local dev server — http://localhost:3000, not deployed" |
| **Role-scoped view** | row access policy exists | "Same agent, own <filter key> data" |
| **Semantic view / SQL** | always when an SV exists | "Cortex Analyst & BI tools" |

Links: put the app URL and each agent's CoWork URL (`https://ai.snowflake.com/<org>/<account>/#/ai/chat/new?db=<DB>&schema=<SCHEMA>&agent=<AGENT>`) as `<a>` links on the card titles. Links are plain HTML, not JS.

### 6. Footer strap

A centred pill, `--sf-panel` fill: `Fully managed | Cross-cloud | Interoperable | Secure | Governed`. Below it, `© 2026 Snowflake Inc. All Rights Reserved` in 11px gray, and a muted line `Generated <date> from live objects in <DB>`.

## Connectors

Render the whole diagram as one `<svg viewBox="0 0 1600 H" width="100%">` built from `<rect>`, `<text>` and `<path>` (no `<foreignObject>`). Coordinates are then exact, arrows meet card edges, and the diagram scales to any width without JS.

- Curved fans (sources → ingest, panel hub → consumers): cubic Bézier `<path>`s.
- Medallion flow: straight lines with a `marker-end` arrowhead.
- Stroke `--sf-blue`, width 1.5–2, no fill. No dashed connectors.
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
SHOW APPLICATION SERVICES LIKE '<SERVICE>' IN SCHEMA <APP_DB>.<APP_SCHEMA>;  -- only after deploy (standalone re-run); in-build the app card comes from the spec and links to /
SELECT CURRENT_ORGANIZATION_NAME(), CURRENT_ACCOUNT_NAME();                 -- CoWork links
```

Group long lists: a card shows the count and at most 4 names, then `+ N more`.

## HTML rules

- **Self-contained:** inline `<style>` and inline SVG only, plus the logo as a `data:` URI. No external CSS, fonts, images, CDNs, or JavaScript.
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
  --sf-purple: #7D44CF;    /* app accent */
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
