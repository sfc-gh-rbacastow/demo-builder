---
name: build-architecture
description: "Child of demo-builder (Phase 6). Generate a single demo-architecture.html showing every Snowflake object the demo built, discovered by introspection (SHOW commands). Runs after Phase 5 and before the app deploys (Phase 7 Step 7.5), so the app ships the diagram as its Architecture tab. Runs standalone given a demo spec .md path. Triggers: demo architecture diagram, demo architecture html, what did the demo build."
parent_skill: demo-builder
---

Requires: spec `## Intake` (components ticked), `## Environment`, `## App`; all prior phases that ran must have written their `### Phase N` outputs. Runs after Phase 5 (every data, governance and AI object exists) and before Phase 7 Step 7.5, so the app is the one consumer not yet deployed.
Produces: `{workdir}/demo-architecture.html`. Writes `### Phase 6: Architecture diagram`.
Standalone: point me at a demo spec .md.

# Build Architecture (demo-builder Phase 6)

Runs after Phase 5 and before the app deploys. The diagram is built from real objects via SHOW commands, not from the plan; the app card is the one exception (see Step 6.1). The same file becomes the app's Architecture tab (`build-demo-app` Step 7.5 copies it to `app/public/architecture.html`).

**Load** `references/architecture-html.md` for the layout spec, introspection queries, HTML rules, and object display conventions, and **start from** `assets/demo-architecture-model.html`: the approved model with every demo-specific value as a `{{TOKEN}}` and a comment block of layout rules. Kirkland sample of the finished look: `~/Desktop/Resources/templates/html/kirkland-demo-architecture-sample.html` (local reference only).

## Workflow

### Step 6.1: Introspect the database

Run the SHOW commands from `references/architecture-html.md` § Introspection queries against the demo database. Collect:
- Every schema that exists
- Every object in each schema (tables, Dynamic Tables with target lag, views, semantic views, search services, agents, pipes, stages, tags, masking/row access/aggregation/projection policies, DMF references, database roles)
- From the spec: `Key source systems` (or `Source databases` in BYO mode) and which `### Phase N` sections ran (for the build bar chips)
- Account-level objects: warehouse, functional roles (`SHOW ROLES LIKE '<DB>_%'`)
- **App card (React app ON):** the service isn't deployed yet, so take the name from `## App` `Service` (or `app.yml` `name`), write "React app on SPCS" without a compute mode, and link the card title to `/` (inside the app, that's the app itself). After Step 7.5 deploys, update only the standalone `{workdir}/demo-architecture.html`: real URL from `SHOW APPLICATION SERVICES`, plus compute (serverless or managed pool). Standalone re-run after deploy: introspect the service as usual.

### Step 6.2: Generate the HTML

Copy `assets/demo-architecture-model.html` to `{workdir}/demo-architecture.html` and fill every `{{TOKEN}}` from introspection, following `references/architecture-html.md`, as a left-to-right flow:
- **Sources** column (spec `Key source systems`, marked simulated for synthetic data; source databases in BYO mode) → **Ingest** card centred between Sources and the panel (how data really landed: generator, Snowpipe, COPY, streaming, or in place)
- **Snowflake** panel with the real logo: Bronze → Silver → Gold cards (RAW / SILVER / GOLD, plain arrows, no labels; only layers that exist), then **Data quality** and **Governance, Horizon** panels with one chip per real policy/tag/role type, then a tooling row of features used
- **Consume, governed** column: agents (CoWork links), CoWork, the app (serverless SPCS or fallback pool, or local mode), role-scoped views, semantic view; all arrows fan from the panel's right-edge midpoint
- Sources and Consume cards spread evenly over the panel height; add or remove whole card blocks and recompute y per the model's comment block
- Footer strap and copyright
- One `viewBox` SVG inside `<div class="sf-arch">` with all CSS scoped under `.sf-arch`, so the same markup can be embedded in the app
- Only objects that actually exist appear; long lists show 4 names then `+ N more`
- Snowflake 2024 palette only, Arial, no external requests, no JS

### Step 6.3: Verify

Run `../shared/verification.md` § 1 (file exists, non-empty, contains `<html` or `<!DOCTYPE`). Additionally:
- Each of RAW / SILVER / GOLD that exists appears as a layer card, and none that don't exist
- Every agent, semantic view, search service and policy name appears in the HTML (grep)
- No hex color outside the palette (grep `#[0-9A-Fa-f]{6}`), no `<script`, no `http` other than the app and CoWork links
- All CSS selectors start with `.sf-arch`
- No `{{` left in the file (every model token filled)

## Outputs (write to `### Phase 6: Architecture diagram`)

- Status: done / skipped / failed
- Files: `{workdir}/demo-architecture.html`
- Notes: schemas and object counts discovered
