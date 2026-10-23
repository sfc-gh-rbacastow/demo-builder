# Architecture Diagram — Introspection-Based Layout

## Purpose

Produce a single self-contained HTML file (`demo-architecture.html`) that shows every Snowflake object the demo created. Nothing client-specific: no current state, no future state, no pain points, no source systems, no marketing cards. The diagram is built from real objects via SHOW commands, not from the plan, so it cannot drift.

## Layout

```
┌──────────────────── Account-level objects ────────────────────┐
│  Warehouse: <WH>                                              │
│  SYSADMIN ─┬─ <DB>_ANALYST   (gets <S>_R)                     │
│            ├─ <DB>_ENGINEER  (gets <S>_RW)                    │
│            └─ owner role     (gets <S>_DDL, owns objects)     │
│  Snowflake App Runtime - Application Service, serverless      │
│    (Snowpark Container Services): <SERVICE>, URL,             │
│    queries as <DB>_ANALYST                                    │
│    (local mode: "Local dev server (not deployed)")            │
│                                                               │
│  ┌──────────── DATABASE: <DB> ────────────────────────────┐   │
│  │                                                        │   │
│  │  ┌─── RAW ───┐  ┌─ SILVER ─┐  ┌──── GOLD ────┐       │   │
│  │  │ tables    │─►│ DTs      │─►│ DTs / tables │       │   │
│  │  │ db roles  │  │ db roles │  │ db roles     │       │   │
│  │  └───────────┘  └──────────┘  └──────────────┘       │   │
│  │                                                        │   │
│  │  ┌ ANALYTICS ┐  ┌─ ML ─────┐  ┌ GOVERNANCE ──┐       │   │
│  │  │ SV, agent │  │ models   │  │ tags, masks  │       │   │
│  │  │ search svc│  │ procs    │  │ RAP, mapping │       │   │
│  │  │ db roles  │  │ db roles │  │ db roles     │       │   │
│  │  └───────────┘  └──────────┘  └──────────────┘       │   │
│  │                                                        │   │
│  │  ┌─ PUBLIC ──┐                                         │   │
│  │  │ ARTIFACTS │                                         │   │
│  │  └───────────┘                                         │   │
│  └────────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────┘
```

Only draw schemas and objects that exist. Omit any schema box that wasn't created.

## Relationship lines

Draw lines (CSS borders or SVG) for these connections:

| From | To | Label / style |
|---|---|---|
| RAW tables | SILVER DTs | "DT flow" (only if pipeline) |
| SILVER DTs | GOLD DTs | "DT flow" (only if pipeline) |
| Semantic view | GOLD tables/DTs | "queries" |
| Agent(s) | Semantic view | "cortex_analyst" |
| Agent(s) | Search service | "cortex_search" (if search ON) |
| React app | Agent(s) | "SSE /api/agent" |
| Masking policies | Tagged schemas | "tag-based masking" (if governance) |
| Row access policy | Tables with filter | "row filter" (if governance) |
| Functional roles | Database roles | hierarchy arrows |

## Introspection queries

Run these SHOW commands to discover real objects (do not rely on the spec alone):

```sql
SHOW SCHEMAS IN DATABASE <DB>;
SHOW TABLES IN SCHEMA <DB>.<SCHEMA>;           -- for each schema
SHOW DYNAMIC TABLES IN SCHEMA <DB>.<SCHEMA>;   -- for each schema
SHOW VIEWS IN SCHEMA <DB>.<SCHEMA>;            -- for each schema
SHOW SEMANTIC VIEWS IN SCHEMA <DB>.<SCHEMA>;   -- ANALYTICS
SHOW CORTEX SEARCH SERVICES IN SCHEMA <DB>.<SCHEMA>;  -- ANALYTICS
SHOW AGENTS IN SCHEMA <DB>.<SCHEMA>;           -- ANALYTICS
SHOW STAGES IN SCHEMA <DB>.PUBLIC;
SHOW TAGS IN SCHEMA <DB>.GOVERNANCE;           -- if GOVERNANCE exists
SHOW MASKING POLICIES IN SCHEMA <DB>.GOVERNANCE;
SHOW ROW ACCESS POLICIES IN SCHEMA <DB>.GOVERNANCE;
SHOW DATABASE ROLES IN DATABASE <DB>;
SHOW ROLES LIKE '<DB>_%';                      -- the two functional roles
SHOW GRANTS OF ROLE <DB>_ANALYST;              -- confirm grantee is SYSADMIN (not ENGINEER)
SHOW WAREHOUSES LIKE '<WH>';
SHOW APPLICATION SERVICES LIKE '<SERVICE>' IN SCHEMA <APP_DB>.<APP_SCHEMA>;  -- if hosted: name, compute_pool, url (app.yml database/schema)
```

For long lists, group them: e.g. "GOLD: 12 tables (DIM_CUSTOMER, DIM_PRODUCT, …)" with names listed smaller.

## HTML rules

- **Self-contained:** all CSS inline in a `<style>` block. No external stylesheets, no web fonts, no CDN links, no images, no JavaScript.
- **Layout:** CSS Grid or Flexbox. Readable at 1200px and up.
- **Schema boxes:** rounded-corner cards inside the database container. Each lists its object types with counts and names.
- **Account-level objects:** positioned outside (above or around) the database box.
- **Relationship lines:** use CSS borders, pseudo-elements, or inline SVG. Keep them readable — avoid a spaghetti of crossing lines.

### Snowflake Corporate 2024 style (mandatory)

The diagram uses the official Snowflake brand palette — **never customer brand colors.** Only these hex values may appear in the HTML:

```css
:root {
  /* Primary palette — use these for almost everything */
  --sf-blue: #29B5E8;       /* primary: header band, accent bars, DB box border */
  --sf-midnight: #000000;   /* titles */
  --sf-mid-blue: #11567F;   /* section headers, schema box headers */
  --sf-gray: #5B5B5B;       /* subheads, body copy, object lists */
  --sf-bg: #FFFFFF;          /* background */
  --sf-panel: #F4F5F7;      /* light neutral panel fill */

  /* Secondary — very sparingly, for meaning only */
  --sf-star-blue: #75CDD7;  /* e.g. search service badge */
  --sf-orange: #FF9F36;     /* e.g. ML objects */
  --sf-pink: #D45B90;       /* e.g. governance objects */
  --sf-purple: #7D44CF;     /* e.g. app objects */
}
```

No other colors. No `rgba()` except for shadows (use `rgba(0,0,0,0.06)` or similar). The verification gate checks this.

### Typography

**Font:** `font-family: Arial, Helvetica, sans-serif;` only. No web fonts.

| Element | Style |
|---|---|
| Diagram title | Arial Bold, ALL CAPS, large (~28-32px for screen), white text on a `--sf-blue` band |
| Subtitle | Arial Bold, ~14-16px, white, on the same blue band |
| Section headers (account-level) | Arial Bold, ALL CAPS, `--sf-mid-blue` |
| Schema box headers | Arial Bold, ALL CAPS, white text on `--sf-mid-blue` background |
| Box titles (DB name) | Arial Bold, ~18-20px, `--sf-midnight`, with a thin `--sf-blue` left border |
| Body / object lists | Arial, `--sf-gray`, ~12-13px |
| Counts / badges | Arial Bold, ~10-11px |
| Footer | `© 2026 Snowflake Inc. All Rights Reserved` — Arial, small (~11px), `--sf-gray` |

### Header and footer

- **Header:** a full-width `--sf-blue` band with `<DB> DEMO ARCHITECTURE` in white bold ALL CAPS, and a subtitle line with the generation date.
- **Footer:** `© 2026 Snowflake Inc. All Rights Reserved` in small `--sf-gray` text, centered. A text label is fine — no logo asset needed for offline use.

## Object display

For each schema box, list objects grouped by type:

| Object type | Display |
|---|---|
| Tables | count + names (small text) |
| Dynamic Tables | count + names, with "DT" badge |
| Views | count + names |
| Semantic views | name |
| Cortex Search services | name |
| Cortex Agents | name(s) |
| Stages | name (e.g. `ARTIFACTS`) |
| Tags | names (PII_TYPE, SENSITIVITY, ROW_FILTER_KEY) |
| Masking policies | names |
| Row access policies | names |
| Mapping tables | name (ROW_ACCESS_MAPPING) |
| Database roles | per schema, drawn as the hierarchy `<S>_R → <S>_RW → <S>_DDL` |

For account-level objects outside the DB box:

| Object type | Display |
|---|---|
| Warehouse | name + size |
| Functional roles | two side-by-side roles, each with its own arrow to SYSADMIN (no arrow between them): `<DB>_ANALYST` → `_R` roles, `<DB>_ENGINEER` → `_RW` roles; owner role → `_DDL` roles |
| React app (hosted) | box in the account-level area, outside the database layer. Serverless (default): labelled **Snowflake App Runtime - Application Service, serverless (Snowpark Container Services)**. Fallback: labelled **Snowflake App Runtime - Application Service (Snowpark Container Services)** plus the compute pool from `SHOW APPLICATION SERVICES` (`compute_pool`; if empty, "Snowflake-managed compute pool"). Both show the service name (e.g. `<CUSTOMER_UPPER>_APP`), the `url`, and "queries as `<DB>_ANALYST`" |
| React app (local mode) | box labelled **Local dev server (not deployed)** with `http://localhost:3000`, outside the Snowflake account area |
